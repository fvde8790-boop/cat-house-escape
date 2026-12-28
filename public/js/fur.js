// Shell-Textured Fur — 다층 셸 퍼 GLSL 셰이더 (Three.js r170 onBeforeCompile 주입)
// 10~14겹 껍질을 노멀 방향으로 밀어 올리고, 노이즈 텍스처로 털 다발을 알파 컷(discard),
// 바깥 셸일수록 가늘고 밝은 tip 색 + rim, 미세한 바람 흔들림/중력 처짐을 줍니다.
import * as THREE from '/vendor/three/build/three.module.js';

export const furTime = { value: 0 };

let _noise = null;
export function getFurNoise() {
  if (_noise) return _noise;
  const S = 256;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const img = g.createImageData(S, S);
  const d = img.data;
  // 세로로 살짝 이어진 가는 털 다발 노이즈 (위 픽셀과 상관)
  let prev = new Float32Array(S);
  for (let y = 0; y < S; y++) {
    const cur = new Float32Array(S);
    for (let x = 0; x < S; x++) {
      const r1 = Math.random();
      // 옆 픽셀·윗 픽셀과 살짝 섞어 다발(가닥) 느낌
      const r2 = cur[x - 1] || r1;
      const r3 = prev[x];
      let v = r1 * 0.62 + r2 * 0.2 + r3 * 0.18;
      // 좁은 분포를 0~1 전체로 팽창 (바깥 셸까지 풍성하게 남도록)
      v = Math.max(0, Math.min(1, (v - 0.26) * 2.1));
      cur[x] = v;
      const i = (y * S + x) * 4;
      const b = Math.max(0, Math.min(255, Math.round(v * 255)));
      d[i] = b; d[i + 1] = b; d[i + 2] = b; d[i + 3] = 255;
    }
    prev = cur;
  }
  g.putImageData(img, 0, 0);
  _noise = new THREE.CanvasTexture(c);
  _noise.wrapS = _noise.wrapT = THREE.RepeatWrapping;
  _noise.magFilter = THREE.LinearFilter;
  _noise.minFilter = THREE.LinearMipmapLinearFilter;
  _noise.generateMipmaps = true;
  _noise.needsUpdate = true;
  return _noise;
}

/**
 * makeFur(geometry, opts) → THREE.Group (안쪽 피부 셸 + 바깥 털 셸 layers 개)
 * opts: color, tipColor, stripeColor, stripeMix, stripeFreq, stripeAxis('x'|'y'|'z'), stripeOffset,
 *       layers, furLength, density:[u,v], roughness, sway, gravity, opacity, emissive
 */
export function makeFur(geometry, o = {}) {
  const {
    color = 0xf08a3a, tipColor = 0xffd09a, stripeColor = 0xc2601a,
    stripeMix = 0, stripeFreq = 5.0, stripeAxis = 'y', stripeOffset = 0,
    layers = 10, furLength = 0.012, density = [10, 8], roughness = 0.96,
    sway = 0.0011, gravity = 0.0, tipLight = 0.55
  } = o;

  const group = new THREE.Group();
  group.userData.isFur = true;
  const baseCol = new THREE.Color(color);
  const tipCol = new THREE.Color(tipColor);
  const stripeCol = new THREE.Color(stripeColor);
  const axisIdx = stripeAxis === 'x' ? 0 : stripeAxis === 'y' ? 1 : 2;
  const noise = getFurNoise();

  for (let i = 0; i < layers; i++) {
    const t = layers <= 1 ? 0 : i / (layers - 1);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness, metalness: 0.0 });
    mat.userData.isFur = true;
    const uniforms = {
      uLayer: { value: t },
      uFurLen: { value: furLength },
      uTime: furTime,
      uNoise: { value: noise },
      uBaseColor: { value: baseCol },
      uTipColor: { value: tipCol },
      uStripeColor: { value: stripeCol },
      uStripeMix: { value: stripeMix },
      uStripeFreq: { value: stripeFreq },
      uStripeOffset: { value: stripeOffset },
      uStripeAxis: { value: axisIdx },
      uDensity: { value: new THREE.Vector2(density[0], density[1]) },
      uSway: { value: sway },
      uGravity: { value: gravity },
      uTipLight: { value: tipLight }
    };
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          uniform float uLayer; uniform float uFurLen; uniform float uTime; uniform float uSway; uniform float uGravity;
          uniform vec2 uDensity; varying vec2 vFurUv; varying vec3 vFurPos;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vFurUv = uv * uDensity;
          vFurPos = position;
          float shellK = uLayer;
          transformed += objectNormal * (uFurLen * shellK);
          float wob = sin(uTime * 2.6 + position.x * 37.0 + position.y * 29.0 + position.z * 23.0);
          transformed.x += wob * uSway * shellK * shellK;
          transformed.z += cos(uTime * 2.1 + position.y * 33.0 + position.x * 17.0) * uSway * 0.7 * shellK * shellK;
          transformed.y -= uGravity * shellK * shellK;
        `);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D uNoise; uniform float uLayer;
          uniform vec3 uBaseColor; uniform vec3 uTipColor; uniform vec3 uStripeColor;
          uniform float uStripeMix; uniform float uStripeFreq; uniform float uStripeOffset; uniform float uStripeAxis; uniform float uTipLight;
          varying vec2 vFurUv; varying vec3 vFurPos;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float axisPos = (uStripeAxis < 0.5) ? vFurPos.x : ((uStripeAxis < 1.5) ? vFurPos.y : vFurPos.z);
          float band = abs(fract((axisPos + uStripeOffset) * uStripeFreq) - 0.5) * 2.0;
          float stripe = smoothstep(0.3, 0.78, 1.0 - band);
          vec3 furCol = mix(uBaseColor, uStripeColor, stripe * uStripeMix);
          furCol = mix(furCol, uTipColor, uLayer * uTipLight);
          furCol *= mix(0.62, 1.02, uLayer);
          diffuseColor.rgb *= furCol;
        `)
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec4 furN = texture2D(uNoise, vFurUv);
          float furThr = mix(0.02, 0.80, pow(uLayer, 1.28));
          if (uLayer > 0.001 && furN.r < furThr) discard;
        `);
    };
    mat.customProgramCacheKey = () => 'catfur_v1';
    const m = new THREE.Mesh(geometry, mat);
    m.frustumCulled = false;
    m.castShadow = false;
    m.receiveShadow = false;
    m.renderOrder = i;
    group.add(m);
  }
  return group;
}

// 지오메트리를 살짝 키워 털 여유 확보 (프러스텀 컬링은 어차피 끔)
export function scaleGeo(geo, sx, sy = sx, sz = sx) {
  geo.scale(sx, sy, sz);
  geo.computeBoundingSphere();
  return geo;
}
