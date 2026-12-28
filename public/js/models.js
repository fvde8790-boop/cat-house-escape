// 3D 고퀄 모델 빌더 — Shell Fur 고양이(앞발·몸), NPC 5명, 집사, 곡선 소품들
import * as THREE from '/vendor/three/build/three.module.js';
import { RoundedBoxGeometry } from '/vendor/three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { makeFur, scaleGeo } from './fur.js';

export const lam = (color, opts = {}) => new THREE.MeshLambertMaterial({ color, ...opts });
export const phong = (color, opts = {}) => new THREE.MeshPhongMaterial({ color, ...opts });
export const std = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.0, ...opts });
export const basic = (color, opts = {}) => new THREE.MeshBasicMaterial({ color, ...opts });

export function box(w, h, d, m, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  return mesh;
}
export function rbox(w, h, d, r, m, x = 0, y = 0, z = 0, seg = 3) {
  const rr = Math.min(r, Math.min(w, h, d) * 0.48);
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, seg, rr), m);
  mesh.position.set(x, y, z);
  return mesh;
}
export function sph(r, m, x = 0, y = 0, z = 0, ws = 18, hs = 12) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs), m);
  mesh.position.set(x, y, z);
  return mesh;
}
export function cyl(rt, rb, h, m, x = 0, y = 0, z = 0, seg = 20) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
  mesh.position.set(x, y, z);
  return mesh;
}
export function cone(r, h, m, x = 0, y = 0, z = 0, seg = 16) {
  const mesh = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), m);
  mesh.position.set(x, y, z);
  return mesh;
}
export function lathe(points, m, seg = 32) {
  const pts = points.map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.Mesh(new THREE.LatheGeometry(pts, seg), m);
}
export function shadowOn(obj, cast = true, recv = true) {
  obj.traverse(o => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = recv; } });
  return obj;
}
// 퍼 그룹은 안쪽 셸 1~2겹만 그림자를 던지게 (실루엣 그림자)
export function enableFurShadow(obj, onlyFirst = true) {
  obj.traverse(o => {
    if (!o.isMesh) return;
    if (onlyFirst && o.parent && o.parent.userData && o.parent.userData.isFur) {
      o.castShadow = o.renderOrder <= 1;
    } else {
      o.castShadow = true;
    }
    o.receiveShadow = false;
  });
  return obj;
}

export function makeIconSprite(sym, bg = '#ff5a3c', fg = '#fff') {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.beginPath(); g.arc(64, 58, 44, 0, 7); g.fill();
  g.beginPath(); g.moveTo(48, 92); g.lineTo(64, 122); g.lineTo(80, 92); g.fill();
  g.fillStyle = fg; g.font = 'bold 78px "Noto Sans CJK KR", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(sym, 64, 62);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
  sp.scale.set(0.34, 0.34, 1);
  sp.renderOrder = 20;
  return sp;
}

// ═══════════════════════════════════════════════════════════════
// 퍼 프리셋
// ═══════════════════════════════════════════════════════════════
export const FUR_ORANGE = {
  color: 0xe2731a, tipColor: 0xf7a24a, stripeColor: 0x93400a,
  stripeMix: 0.9, stripeFreq: 15, stripeAxis: 'y', stripeOffset: 0.03,
  furLength: 0.011, density: [20, 11], layers: 12, sway: 0.0009, gravity: 0.0014, tipLight: 0.36, roughness: 0.92
};
export const FUR_CREAM = {
  color: 0xf8e7cd, tipColor: 0xfffaf0, stripeMix: 0,
  furLength: 0.009, density: [22, 13], layers: 14, sway: 0.0006, gravity: 0.001, tipLight: 0.4, roughness: 0.95
};

// ═══════════════════════════════════════════════════════════════
// 1) 1인칭 고양이 앞발 (Shell Fur 뷰모델) — 팔뚝→발등→4개 발가락→핑크 젤리
// ═══════════════════════════════════════════════════════════════
export function buildPaws(T) {
  // 계층형 다관절 뷰모델: (화면 밖)어깨 피벗 → 윗팔 → 팔꿈치 관절 → 아래팔 → 손목 관절 → 발등 → 발가락 4개
  const root = new THREE.Group();
  const padMat = std(0xf58fa2, { roughness: 0.32, metalness: 0, emissive: new THREE.Color(0x3a141c), emissiveIntensity: 0.5 });
  const padMat2 = std(0xffa8b6, { roughness: 0.28, metalness: 0, emissive: new THREE.Color(0x3a141c), emissiveIntensity: 0.4 });

  // 공유 고폴리 지오메트리
  const upperGeo = new THREE.CapsuleGeometry(0.036, 0.20, 12, 24);   // 윗팔
  const elbowGeo = new THREE.SphereGeometry(0.047, 24, 18);          // 팔꿈치 관절 구
  const foreGeo = new THREE.CapsuleGeometry(0.034, 0.14, 12, 24);    // 아래팔
  const wristGeo = new THREE.SphereGeometry(0.045, 22, 16);          // 손목 관절 구
  const pawGeo = scaleGeo(new THREE.SphereGeometry(0.052, 30, 24), 1.06, 0.8, 1.14);
  const toeGeo = scaleGeo(new THREE.SphereGeometry(0.0225, 18, 14), 1.0, 0.92, 1.4);
  const cuffGeo = scaleGeo(new THREE.SphereGeometry(0.042, 18, 14), 1.05, 0.9, 0.8);

  function makePaw(side) {
    const shoulder = new THREE.Group(); // 화면 밖 어깨 피벗 (near-plane 밖)
    shoulder.position.set(side * 0.21, -0.365, 0.03);

    // 윗팔 (주황 태비)
    const upper = makeFur(upperGeo, { ...FUR_ORANGE, layers: 10, stripeFreq: 9.5, stripeOffset: 0.03, furLength: 0.014, density: [14, 9], tipLight: 0.3, gravity: 0.0015 });
    upper.rotation.x = Math.PI / 2; upper.position.set(0, 0.004, -0.12);
    shoulder.add(upper);

    // 팔꿈치 관절
    const elbow = new THREE.Group(); elbow.position.set(0, 0.002, -0.26); shoulder.add(elbow);
    const elbowBall = makeFur(elbowGeo, { ...FUR_ORANGE, layers: 10, stripeMix: 0.22, stripeFreq: 22, stripeOffset: 0.01, furLength: 0.013, density: [14, 11], tipLight: 0.34, gravity: 0.0015 });
    elbow.add(elbowBall);

    // 아래팔
    const fore = makeFur(foreGeo, { ...FUR_ORANGE, layers: 10, stripeFreq: 12, stripeOffset: 0.04, furLength: 0.013, density: [14, 9], tipLight: 0.3, gravity: 0.0015 });
    fore.rotation.x = Math.PI / 2; fore.position.set(0, 0.002, -0.105);
    elbow.add(fore);

    // 손목 관절 (주황 태비 관절 구 — 흰 양말은 발등부터)
    const wrist = new THREE.Group(); wrist.position.set(0, 0.004, -0.20); elbow.add(wrist);
    wrist.add(makeFur(wristGeo, { ...FUR_ORANGE, layers: 8, stripeMix: 0.15, stripeFreq: 20, furLength: 0.0115, density: [16, 12], tipLight: 0.3 }));
    // 발목 솜털 커프스 (오렌지→크림 자연스러운 경계)
    const cuff = makeFur(cuffGeo, { ...FUR_ORANGE, color: 0xf0a25c, tipColor: 0xffe7c4, stripeMix: 0.12, furLength: 0.014, density: [14, 8], gravity: 0.002 });
    cuff.position.set(0, 0.004, 0.012); cuff.scale.setScalar(0.88); wrist.add(cuff);

    // 발등 (흰 양말 14겹)
    const paw = makeFur(pawGeo, { ...FUR_CREAM, layers: 14, furLength: 0.0125, density: [22, 13] });
    paw.position.set(0, 0.0, -0.062); wrist.add(paw);

    // 통통한 발가락 4개 + 젤리 콩
    const toeX = [-0.043, -0.0145, 0.0145, 0.043];
    const toeZ = [-0.120, -0.135, -0.135, -0.120];
    for (let i = 0; i < 4; i++) {
      const tx = toeX[i], tz = toeZ[i];
      const toe = makeFur(toeGeo, { ...FUR_CREAM, layers: 6, furLength: 0.01, density: [14, 9], sway: 0.0005, gravity: 0.0006 });
      toe.position.set(tx, 0.006, tz);
      toe.rotation.y = -tx * 2.4; toe.rotation.x = -0.08;
      wrist.add(toe);
      const bean = sph(0.0118, padMat2, tx, -0.018, tz - 0.0105, 12, 8);
      bean.scale.set(1.0, 0.7, 1.15); bean.castShadow = false; wrist.add(bean);
    }
    const pad = sph(0.0245, padMat, 0, -0.032, -0.066, 16, 10);
    pad.scale.set(1.08, 0.42, 0.95); pad.castShadow = false; wrist.add(pad);

    return { side, shoulder, elbow, wrist };
  }
  const rigs = [makePaw(-1), makePaw(1)];
  rigs.forEach(r => root.add(r.shoulder));

  const TAU = Math.PI * 2;
  const BASE_PITCH = 0.35, BASE_YAW = 0.09, BASE_ROLL = 0.05;
  let phase = 0, walkBlend = 0, airBlend = 0, hideBlend = 0;
  let punchTime = -1, punchActive = false;
  let idleT = 0, nextFidget = 2.6 + Math.random() * 2.5, fidgetT = -1, fidgetSide = 0, fidgetCount = 0;
  const lerp = THREE.MathUtils.lerp;

  function update(dt, st) {
    const speed = st.speed || 0, sprint = !!st.sprint, grounded = !!st.grounded, hidden = !!st.hidden;
    const t = st.t || 0;
    const moving = speed > 0.18 && grounded;

    // 보행 사이클 (실제 이동 거리 기반 — 발소리 stride 와 동기화)
    const cycleLen = sprint ? 1.56 : 1.12;
    if (moving) phase = (phase + dt * (speed / cycleLen) * TAU) % TAU;
    walkBlend += ((moving ? 1 : 0) - walkBlend) * (1 - Math.exp(-dt * 12));
    airBlend += ((grounded ? 0 : 1) - airBlend) * (1 - Math.exp(-dt * 10));
    hideBlend += ((hidden ? 1 : 0) - hideBlend) * (1 - Math.exp(-dt * 12));

    // 아이들 꼼지락 타이머
    if (!moving && grounded && !hidden && punchTime < 0) {
      idleT += dt;
      if (fidgetT < 0 && idleT > nextFidget) { fidgetT = 0; fidgetSide = (fidgetCount++) % 2; }
      if (fidgetT >= 0) { fidgetT += dt; if (fidgetT > 0.72) { fidgetT = -1; idleT = 0; nextFidget = 3.5 + Math.random() * 3.5; } }
    } else if (!moving) { idleT = Math.min(idleT, Math.max(0, nextFidget - 1)); }

    // 냥펀치 타임라인 진행 (한 번만)
    let punchState = null;
    if (punchTime >= 0) {
      punchTime += dt;
      const pt = punchTime;
      if (pt < 0.11) punchState = { ph: 0, e: Math.pow(pt / 0.11, 2) };
      else if (pt < 0.23) punchState = { ph: 1, e: 1 - Math.pow(1 - (pt - 0.11) / 0.12, 3), raw: (pt - 0.11) / 0.12 };
      else if (pt < 0.46) punchState = { ph: 2, e: 1 - Math.pow(1 - (pt - 0.23) / 0.23, 2.2) };
      else { punchTime = -1; punchActive = false; }
    }

    const zAmp = sprint ? 0.085 : 0.058;
    const stanceFrac = 0.58;
    let lunge = 0, twist = 0;

    for (let i = 0; i < 2; i++) {
      const r = rigs[i]; const side = r.side;
      // 관절 델타
      let shZ = 0, shY = 0, shX = 0, shPitch = 0, shYaw = 0, shRoll = 0;
      let elX = 0.10, elOut = 0.05, elYaw = 0;   // elOut: 팔꿈치 바깥쪽 벌림
      let wrX = 0.30, wrY = 0, wrZ = 0;

      // ── 걷기/질주: 들기(팔꿈치 굽힘·손목 숙임) → 뻗기(팔꿈치 폄·손목 젖힘) → 딛고 뒤로 차기
      if (walkBlend > 0.001) {
        const u = ((phase / TAU) + (i === 0 ? 0 : 0.5)) % 1;
        let wShZ, wShPitch, wShY, wElX, wElOut, wWrX, wWrZ;
        if (u < stanceFrac) {
          // 지지(딛기): 앞쪽에 찍고 → 발가락/발바닥으로 굴리며 뒤로 밀어 차기
          const s = u / stanceFrac; const e = s * s * (3 - 2 * s);
          wShZ = lerp(-zAmp, zAmp, e);
          wShPitch = lerp(-0.07, 0.08, e);
          wShY = -0.012 * Math.sin(Math.PI * s);
          wElX = 0.10 - 0.12 * Math.sin(Math.PI * s);
          wElOut = 0.05;
          wWrX = lerp(-0.30, 0.20, Math.pow(s, 0.85));
          wWrZ = side * 0.05 * Math.sin(Math.PI * s);
        } else {
          // 스윙(들기): 팔꿈치를 바깥·위로 굽히며 들어올리고 → 손목 아래로 숙임 → 앞으로 뻗어 내려놓기
          const s = (u - stanceFrac) / (1 - stanceFrac); const e = s * s * (3 - 2 * s);
          const lift = Math.sin(Math.PI * s);
          wShZ = lerp(zAmp, -zAmp, e);
          wShPitch = lerp(0.08, -0.07, e) - 0.04 * lift;
          wShY = 0.012 * lift;
          wElX = 0.10 + 0.52 * lift;
          wElOut = 0.05 + 0.28 * lift;
          wWrX = lerp(0.20, -0.30, e) - 0.40 * lift;
          wWrZ = side * 0.07 * lift;
        }
        shZ += wShZ * walkBlend; shPitch += wShPitch * walkBlend; shY += wShY * walkBlend;
        elX += (wElX - 0.10) * walkBlend; elOut += (wElOut - 0.05) * walkBlend;
        wrX += (wWrX - 0.30) * walkBlend; wrZ += wWrZ * walkBlend;
      }

      // ── 아이들: 호흡과 팔꿈치·손목 이완
      const rest = 1 - walkBlend * 0.6;
      shPitch += Math.sin(t * 1.9 + i * 0.7) * 0.022 * rest;
      shY += Math.sin(t * 1.9 + i * 0.7) * 0.004 * rest;
      elX += (0.05 + Math.sin(t * 1.6 + i * 0.9) * 0.055) * rest;
      wrX += Math.sin(t * 1.35 + i * 0.8) * 0.06 * rest;
      shRoll += side * 0.012 * Math.sin(t * 1.1 + i);
      if (fidgetT >= 0 && fidgetSide === i) {
        const f = fidgetT / 0.72; const env = Math.sin(Math.PI * f);
        elX += 0.38 * env; elOut += 0.20 * env;
        wrX -= 0.58 * env; wrY += Math.sin(f * Math.PI * 3) * 0.1 * env;
        shZ -= 0.02 * env; shPitch -= 0.04 * env;
      }

      // ── 공중: 상승 시 팔꿈치 접고 발목 아래로 / 하강 시 살짝 펴며 앞으로 뻗기
      if (airBlend > 0.001) {
        const vyK = THREE.MathUtils.clamp((st.vy || 0) * 0.14, -1, 1);
        elX += (0.36 - vyK * 0.14) * airBlend;
        elOut += 0.24 * airBlend;
        wrX += (-0.26 - vyK * 0.22) * airBlend;
        shPitch += (0.03 - vyK * 0.04) * airBlend;
        shZ -= 0.02 * airBlend;
        shRoll += side * 0.03 * airBlend;
      }

      // ── 착지/소파 쿠션: 팔꿈치가 굽어지며 충격 흡수 + 손목 꺾임
      const sq = st.squish || 0;
      if (sq > 0.001) {
        elX += 0.46 * sq; elOut += 0.12 * sq;
        wrX += 0.32 * sq;
        shY -= 0.032 * sq;
        shPitch += 0.04 * sq;
      }

      // ── 숨기: 팔꿈치를 크게 접어 몸 쪽으로 웅크림
      if (hideBlend > 0.001) {
        elX += 0.50 * hideBlend; elOut += 0.40 * hideBlend;
        wrX += -0.42 * hideBlend;
        shZ += 0.02 * hideBlend; shY += 0.05 * hideBlend;
        shX -= side * 0.05 * hideBlend;
        shPitch -= 0.06 * hideBlend;
        shYaw += side * 0.20 * hideBlend;
      }

      // ── 냥펀치 (오른발): 팔꿈치 당겨 접기 → 촥 펴며 손목 스냅 → 통통 복귀
      if (punchState) {
        if (i === 1) {
          const { ph, e } = punchState;
          if (ph === 0) { // 와인드업
            elX += 0.45 * e; elOut += 0.26 * e;
            wrX += -0.55 * e; wrY += -side * 0.10 * e;
            shZ += 0.09 * e; shY += 0.05 * e; shX += 0.06 * e;
            shPitch += 0.10 * e; shYaw += -side * 0.18 * e; shRoll += side * 0.18 * e;
            lunge = Math.max(lunge, 0.022 * e); twist = Math.min(twist, 0.05 * e * -1);
          } else if (ph === 1) { // 휙! 호를 그리며 팔꿈치 펴기 + 손목 스냅
            elX = lerp(0.55, 0.02, e) + 0.10;
            elOut = lerp(0.31, 0.02, e);
            wrX = lerp(-0.25, 0.95, e); wrZ = lerp(0, side * 0.85, e);
            shZ = lerp(0.09, -0.30, e); shY = lerp(0.05, 0.085, e);
            shX = lerp(0.06, -0.115, e);
            shPitch = lerp(0.10, -0.14, e);
            shYaw = side * lerp(-0.18, 0.52, e);
            shRoll = side * lerp(0.18, -0.42, e);
            lunge = lerp(0.022, 0.065, e); twist = lerp(-0.05, 0.11, e);
            // 왼발 버티기
          } else { // 복귀
            const osc = Math.sin((1 - e) * Math.PI) * 0.03;
            elX = lerp(0.12, 0.10, e); wrX = lerp(0.95, 0.30, e) + osc;
            wrZ = lerp(side * 0.85, 0, e);
            shZ = lerp(-0.30, 0, e); shY = lerp(0.085, 0, e); shX = lerp(-0.115, 0, e);
            shPitch = lerp(-0.14, 0, e); shYaw = side * lerp(0.52, 0, e); shRoll = side * lerp(-0.42, 0, e);
            lunge = lerp(0.065, 0, e); twist = lerp(0.11, 0, e);
          }
        } else {
          // 왼발: 살짝 지지하며 버팀
          elX += 0.12 * (punchState.e); wrX -= 0.12 * punchState.e; shY -= 0.008 * punchState.e;
        }
      }

      // 적용
      r.shoulder.position.set(side * 0.21 + shX, -0.365 + shY, 0.03 + shZ);
      r.shoulder.rotation.set(BASE_PITCH + shPitch, side * BASE_YAW + shYaw, side * BASE_ROLL + shRoll);
      r.elbow.rotation.set(elX, -side * elOut + elYaw, 0);
      r.wrist.rotation.set(wrX, wrY + side * 0.04, wrZ);
    }

    root.scale.set(0.86 * (1 + (st.squish || 0) * 0.07), 0.86 * (1 - (st.squish || 0) * 0.16), 0.86);
    root.position.y = -0.04 * (st.squish || 0);
    root.position.z = -lunge * 0.8;
    root.rotation.y = twist;
  }

  return {
    group: root,
    update,
    punch() { punchTime = 0; punchActive = true; },
    get punching() { return punchActive; }
  };
}

// ═══════════════════════════════════════════════════════════════
// 2) 고양이 3D 몸체 (3인칭 V 토글 + 탈출 컷신) — Shell Fur 6~7겹
// ═══════════════════════════════════════════════════════════════
export function buildCat(T) {
  const g = new THREE.Group();
  const furOrange = { ...FUR_ORANGE, stripeMix: 0.85, stripeFreq: 9, layers: 7, furLength: 0.016, density: [20, 11], gravity: 0.004, sway: 0.0014, tipLight: 0.32 };
  const furCreamS = { ...FUR_CREAM, layers: 5, furLength: 0.012, density: [18, 12], gravity: 0.0025 };
  const furLeg = { ...furOrange, layers: 5, furLength: 0.013 };
  const green = std(0x4f9a4a, { roughness: 0.25, emissive: new THREE.Color(0x1a3a18), emissiveIntensity: 0.4 });
  const dark = std(0x241610, { roughness: 0.3 });
  const pink = std(0xf58fa2, { roughness: 0.35 });
  const white = std(0xffffff, { roughness: 0.5 });

  const body = makeFur(scaleGeo(new THREE.CapsuleGeometry(0.115, 0.26, 16, 28), 1, 0.96, 0.95), { ...furOrange, stripeAxis: 'y', stripeFreq: 9 });
  body.rotation.x = Math.PI / 2; body.position.set(0, 0.30, 0.02);
  g.add(body);
  const chest = makeFur(scaleGeo(new THREE.SphereGeometry(0.1, 22, 16), 0.95, 0.9, 0.8), { ...furCreamS, layers: 4 });
  chest.position.set(0, 0.29, -0.16);
  g.add(chest);

  const head = new THREE.Group(); head.position.set(0, 0.44, -0.24); g.add(head);
  const skull = makeFur(new THREE.SphereGeometry(0.115, 28, 22), { ...furOrange, layers: 7, stripeAxis: 'x', stripeFreq: 21, stripeMix: 0.6, stripeOffset: 0.02 });
  skull.scale.set(1.06, 0.96, 1); head.add(skull);
  for (const sx of [-1, 1]) {
    const ear = makeFur(new THREE.ConeGeometry(0.05, 0.105, 16), { ...furOrange, layers: 5, stripeMix: 0.2, furLength: 0.012, stripeFreq: 30 });
    ear.position.set(sx * 0.068, 0.112, 0.01); ear.rotation.z = -sx * 0.26; head.add(ear);
    const inner = cone(0.028, 0.065, pink, sx * 0.068, 0.104, -0.02, 12); inner.rotation.z = -sx * 0.26; head.add(inner);
  }
  const muzzle = makeFur(scaleGeo(new THREE.SphereGeometry(0.055, 20, 14), 1.25, 0.85, 0.75), { ...furCreamS, layers: 5, furLength: 0.01 });
  muzzle.position.set(0, -0.03, -0.09); head.add(muzzle);
  head.add(sph(0.016, pink, 0, -0.008, -0.135, 12, 9));
  for (const sx of [-1, 1]) {
    const eye = sph(0.022, green, sx * 0.055, 0.022, -0.095, 14, 10); eye.scale.set(0.9, 1.15, 0.5); head.add(eye);
    const pupil = sph(0.011, dark, sx * 0.055, 0.022, -0.112, 10, 8); pupil.scale.set(0.5, 1.2, 0.4); head.add(pupil);
    const glint = sph(0.004, white, sx * 0.05, 0.032, -0.119, 6, 5); head.add(glint);
    for (let k = 0; k < 2; k++) {
      const wh = cyl(0.0016, 0.0016, 0.11, white, sx * 0.11, -0.03 + k * 0.018, -0.065, 5);
      wh.rotation.z = Math.PI / 2 + sx * (k ? 0.2 : -0.05); wh.rotation.y = sx * -0.25; head.add(wh);
    }
  }

  const legs = [];
  const legGeo = new THREE.CapsuleGeometry(0.034, 0.15, 10, 16);
  const pawGeo = scaleGeo(new THREE.SphereGeometry(0.042, 18, 12), 1, 0.7, 1.25);
  for (const [x, z] of [[-0.075, -0.16], [0.075, -0.16], [-0.085, 0.17], [0.085, 0.17]]) {
    const leg = new THREE.Group(); leg.position.set(x, 0.24, z); g.add(leg);
    const up = makeFur(legGeo, furLeg); up.position.y = -0.11; leg.add(up);
    const paw = makeFur(pawGeo, { ...furCreamS, layers: 4, furLength: 0.008 }); paw.position.set(0, -0.225, -0.015); leg.add(paw);
    legs.push(leg);
  }
  // 꼬리 (4마디 퍼)
  const tailRoot = new THREE.Group(); tailRoot.position.set(0, 0.36, 0.24); g.add(tailRoot);
  const tails = [];
  let parent = tailRoot;
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Group(); seg.position.set(0, i === 0 ? 0 : 0.105, 0); parent.add(seg);
    const m = makeFur(new THREE.CapsuleGeometry(0.027, 0.078, 8, 14), i === 3 ? { ...furCreamS, layers: 4 } : { ...furOrange, layers: 5, stripeFreq: 22 });
    m.position.y = 0.052; seg.add(m);
    seg.rotation.x = i === 0 ? 0.75 : -0.28;
    tails.push(seg); parent = seg;
  }
  enableFurShadow(g, false);
  g.traverse(o => { if (o.isMesh && !o.parent.userData.isFur) o.castShadow = true; });

  let phase = 0;
  function update(dt, speed = 0, grounded = true, t = 0) {
    const run = speed > 3.0;
    phase += dt * (speed > 0.1 ? (run ? 15 : 10) * Math.min(1.4, 0.5 + speed * 0.25) : 0);
    const amp = speed > 0.1 ? (run ? 0.95 : 0.6) : 0;
    legs[0].rotation.x = Math.sin(phase) * amp;
    legs[3].rotation.x = Math.sin(phase) * amp;
    legs[1].rotation.x = Math.sin(phase + Math.PI) * amp;
    legs[2].rotation.x = Math.sin(phase + Math.PI) * amp;
    if (!grounded) { legs[0].rotation.x = -0.9; legs[1].rotation.x = -0.9; legs[2].rotation.x = 0.9; legs[3].rotation.x = 0.9; }
    g.position.y = speed > 0.1 && grounded ? Math.abs(Math.sin(phase)) * 0.025 : 0;
    head.rotation.x = Math.sin(t * 1.7) * 0.04;
    head.rotation.y = Math.sin(t * 0.9) * 0.06;
    tails.forEach((s, i) => { s.rotation.z = Math.sin(t * 2.4 + i * 0.6) * (0.18 + i * 0.05); });
    g.rotation.x = run ? 0.04 : 0;
  }
  return { group: g, update, head };
}

// ═══════════════════════════════════════════════════════════════
// 3) NPC 5명 (고퀄 곡선 + 인형 퍼)
// ═══════════════════════════════════════════════════════════════
function finShape() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(0.05, 0.085, 0.115, 0.045);
  s.quadraticCurveTo(0.085, 0.008, 0.115, -0.05);
  s.quadraticCurveTo(0.05, -0.07, 0, 0);
  return s;
}

export function buildGoldfish(T) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ map: T.fishScales, roughness: 0.28, metalness: 0.25, emissive: new THREE.Color(0x3a1804), emissiveIntensity: 0.35 });
  const finMat = new THREE.MeshStandardMaterial({ color: 0xffb347, roughness: 0.4, transparent: true, opacity: 0.82, side: THREE.DoubleSide, emissive: new THREE.Color(0x4a2408), emissiveIntensity: 0.3 });
  const body = sph(0.07, mat, 0, 0, 0, 26, 18); body.scale.set(0.72, 0.85, 1.45); g.add(body);
  // 꼬리 지느러미 (부채꼴 Shape 2장)
  const tail = new THREE.Group(); tail.position.set(0, 0, 0.09); g.add(tail);
  const fg = new THREE.ShapeGeometry(finShape(), 12);
  const t1 = new THREE.Mesh(fg, finMat); t1.scale.setScalar(0.78); t1.rotation.z = 0.5; t1.position.set(0, 0.01, 0); tail.add(t1);
  const t2 = new THREE.Mesh(fg, finMat); t2.scale.setScalar(0.78); t2.rotation.z = -0.95; t2.position.set(0, -0.01, 0); tail.add(t2);
  // 등 지느러미
  const dorsal = new THREE.Mesh(fg, finMat); dorsal.scale.setScalar(0.42); dorsal.rotation.z = -1.7; dorsal.position.set(0, 0.055, -0.01); g.add(dorsal);
  for (const sx of [-1, 1]) {
    const pect = new THREE.Mesh(fg, finMat); pect.scale.setScalar(0.3); pect.rotation.y = sx * 1.3; pect.rotation.z = sx > 0 ? 2.4 : -2.4; pect.position.set(sx * 0.04, -0.02, -0.03); g.add(pect);
    const eye = sph(0.014, std(0xffffff, { roughness: 0.2 }), sx * 0.036, 0.018, -0.055, 12, 9); g.add(eye);
    const pupil = sph(0.008, std(0x111111, { roughness: 0.1 }), sx * 0.043, 0.018, -0.06, 10, 8); g.add(pupil);
  }
  function update(t, dt) {
    tail.rotation.y = Math.sin(t * 8) * 0.55;
    g.rotation.z = Math.sin(t * 2.1) * 0.08;
  }
  return { group: g, update };
}

export function buildPigeon() {
  const g = new THREE.Group();
  const gray = std(0xaab4c0, { roughness: 0.85 });
  const light = std(0xe6ebf0, { roughness: 0.9 });
  const dark = std(0x7b8694, { roughness: 0.85 });
  const body = sph(0.07, gray, 0, 0.1, 0, 20, 14); body.scale.set(0.92, 0.95, 1.35); g.add(body);
  const belly = sph(0.058, light, 0, 0.082, -0.028, 18, 12); belly.scale.set(0.86, 0.9, 1.1); g.add(belly);
  for (const sx of [-1, 1]) {
    const wing = sph(0.055, dark, sx * 0.062, 0.11, 0.02, 18, 12); wing.scale.set(0.28, 0.7, 1.25); g.add(wing);
    const wingTip = rbox(0.01, 0.022, 0.085, 0.006, std(0x66717e, { roughness: 0.8 }), sx * 0.072, 0.1, 0.07); g.add(wingTip);
  }
  const tail = rbox(0.06, 0.014, 0.13, 0.006, dark, 0, 0.075, 0.118); tail.rotation.x = -0.25; g.add(tail);
  const neck = sph(0.04, new THREE.MeshStandardMaterial({ color: 0x4fae86, roughness: 0.3, metalness: 0.45 }), 0, 0.165, -0.045, 16, 12); g.add(neck);
  const head = new THREE.Group(); head.position.set(0, 0.205, -0.06); g.add(head);
  head.add(sph(0.042, gray, 0, 0, 0, 18, 12));
  const beak = cone(0.013, 0.045, std(0xf0a03a, { roughness: 0.5 }), 0, -0.006, -0.055, 12); beak.rotation.x = -Math.PI / 2; head.add(beak);
  head.add(sph(0.013, std(0xffffff), 0, 0.005, -0.038, 10, 8));
  for (const sx of [-1, 1]) {
    head.add(sph(0.009, std(0xe86a2a, { roughness: 0.3 }), sx * 0.03, 0.012, -0.025, 10, 8));
    head.add(sph(0.005, std(0x111111, { roughness: 0.2 }), sx * 0.034, 0.012, -0.03, 8, 6));
  }
  for (const sx of [-1, 1]) {
    g.add(cyl(0.005, 0.005, 0.05, std(0xf08a8a), sx * 0.025, 0.04, 0, 8));
    g.add(rbox(0.035, 0.006, 0.05, 0.005, std(0xf08a8a), sx * 0.025, 0.012, -0.012));
  }
  let peckT = Math.random() * 4;
  function update(dt, t) {
    peckT += dt;
    const cyc = peckT % 4.2;
    let peck = 0;
    if (cyc < 0.35) peck = Math.sin(cyc / 0.35 * Math.PI);
    if (cyc > 2.4 && cyc < 2.75) peck = Math.sin((cyc - 2.4) / 0.35 * Math.PI);
    head.position.y = 0.205 - peck * 0.075;
    head.position.z = -0.06 - peck * 0.04;
    head.rotation.x = peck * 0.7;
    g.rotation.y = Math.sin(t * 0.7) * 0.25;
  }
  return { group: g, update };
}

export function buildTeddy() {
  const g = new THREE.Group();
  const furBrown = { ...FUR_ORANGE, color: 0xa56634, tipColor: 0xdba76e, stripeMix: 0, layers: 6, furLength: 0.018, density: [22, 13], gravity: 0.004, sway: 0.0016, tipLight: 0.4, roughness: 0.98 };
  const furLight = { ...furBrown, color: 0xe0b682, tipColor: 0xffeecd, layers: 5, furLength: 0.014, density: [20, 12] };
  const dark = std(0x3a2618, { roughness: 0.25 });
  const red = std(0xd94a4a, { roughness: 0.45 });
  const body = makeFur(scaleGeo(new THREE.SphereGeometry(0.14, 26, 20), 0.95, 1.1, 0.85), furBrown); body.position.y = 0.2; g.add(body);
  const belly = makeFur(scaleGeo(new THREE.SphereGeometry(0.09, 20, 14), 0.85, 1, 0.7), furLight); belly.position.set(0, 0.18, -0.055); g.add(belly);
  const head = new THREE.Group(); head.position.set(0, 0.43, 0); g.add(head);
  const skull = makeFur(new THREE.SphereGeometry(0.115, 26, 20), { ...furBrown, layers: 6 }); head.add(skull);
  for (const sx of [-1, 1]) {
    const ear = makeFur(new THREE.SphereGeometry(0.045, 18, 14), { ...furBrown, layers: 5, furLength: 0.012 }); ear.position.set(sx * 0.09, 0.09, 0); head.add(ear);
    head.add(sph(0.026, furLight.color ? std(0xe6c194) : std(0xe6c194), sx * 0.09, 0.09, -0.018, 12, 9));
    head.add(sph(0.014, dark, sx * 0.045, 0.02, -0.1, 12, 9));
    const arm = makeFur(scaleGeo(new THREE.CapsuleGeometry(0.042, 0.075, 8, 14), 0.85, 1, 0.85), { ...furBrown, layers: 5, furLength: 0.013 });
    arm.position.set(sx * 0.155, 0.28, -0.02); arm.rotation.z = sx * 0.55; g.add(arm);
    const leg = makeFur(scaleGeo(new THREE.SphereGeometry(0.055, 18, 14), 0.9, 0.8, 1.6), { ...furBrown, layers: 5, furLength: 0.013 });
    leg.position.set(sx * 0.085, 0.07, -0.13); g.add(leg);
    const foot = makeFur(new THREE.SphereGeometry(0.036, 16, 12), { ...furLight, layers: 4, furLength: 0.009 }); foot.position.set(sx * 0.085, 0.07, -0.215); g.add(foot);
  }
  const muzzle = makeFur(scaleGeo(new THREE.SphereGeometry(0.05, 18, 14), 1.1, 0.85, 0.8), furLight); muzzle.position.set(0, -0.025, -0.085); head.add(muzzle);
  head.add(sph(0.02, dark, 0, -0.012, -0.125, 12, 9));
  g.add(rbox(0.1, 0.035, 0.045, 0.015, red, 0, 0.31, -0.082));
  g.add(sph(0.028, red, -0.055, 0.315, -0.097, 12, 9));
  g.add(sph(0.028, red, 0.055, 0.315, -0.097, 12, 9));
  enableFurShadow(g, false);
  function update(t) {
    head.rotation.z = Math.sin(t * 1.2) * 0.1;
    head.rotation.y = Math.sin(t * 0.8) * 0.14;
    g.rotation.z = Math.sin(t * 1.2 + 0.4) * 0.025;
  }
  return { group: g, update };
}

export function buildHamster() {
  const g = new THREE.Group();
  const gold = std(0xe8a04a, { roughness: 0.7 });
  const cream = std(0xfff3e0, { roughness: 0.8 });
  const dark = std(0x2a1a12, { roughness: 0.2 });
  const pink = std(0xf59aa8, { roughness: 0.4 });
  const metal = std(0xf08a3a, { roughness: 0.35, metalness: 0.3 });
  const wheel = new THREE.Group(); wheel.position.set(0, 0.16, 0); g.add(wheel);
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.014, 10, 36), metal));
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.007, 8, 28), std(0xffd166, { roughness: 0.4, metalness: 0.2 })));
  for (let i = 0; i < 8; i++) { const spoke = rbox(0.007, 0.29, 0.007, 0.003, std(0xffd166, { roughness: 0.4 })); spoke.rotation.z = i * Math.PI / 8; wheel.add(spoke); }
  const hup = makeFur(new THREE.CapsuleGeometry(0.026, 0.16, 8, 12), { ...FUR_ORANGE, color: 0xe8a04a, tipColor: 0xffd9a0, stripeMix: 0, layers: 5, furLength: 0.011, density: [12, 8], gravity: 0.002 });
  hup.position.set(0, 0.24, 0.085); g.add(hup);
  g.add(cyl(0.03, 0.03, 0.14, std(0x8a95a5, { roughness: 0.4, metalness: 0.5 }), 0, 0.02, 0.05, 16));
  const ham = new THREE.Group(); ham.position.set(0, 0.07, -0.02); g.add(ham);
  const furHam = { ...FUR_ORANGE, color: 0xe8a04a, tipColor: 0xffd9a0, stripeMix: 0, layers: 5, furLength: 0.0085, density: [12, 9], gravity: 0.0015, sway: 0.0006 };
  const body = makeFur(scaleGeo(new THREE.SphereGeometry(0.07, 22, 16), 1.0, 0.9, 1.15), furHam); ham.add(body);
  const belly = sph(0.05, cream, 0, -0.015, -0.022, 18, 12); belly.scale.set(1, 0.85, 1); ham.add(belly);
  const head = makeFur(new THREE.SphereGeometry(0.048, 20, 16), { ...furHam, layers: 4, furLength: 0.007 }); head.position.set(0, 0.038, -0.065); ham.add(head);
  ham.add(sph(0.022, cream, 0, 0.024, -0.1, 14, 10));
  ham.add(sph(0.009, pink, 0, 0.028, -0.12, 10, 8));
  for (const sx of [-1, 1]) {
    ham.add(sph(0.018, gold, sx * 0.035, 0.078, -0.05, 12, 9));
    ham.add(sph(0.007, dark, sx * 0.026, 0.048, -0.096, 10, 8));
    ham.add(sph(0.017, gold, sx * 0.05, -0.035, 0.02, 12, 9));
  }
  enableFurShadow(g, false);
  function update(t, dt) {
    wheel.rotation.z -= dt * 7;
    ham.position.y = 0.07 + Math.abs(Math.sin(t * 14)) * 0.012;
    ham.rotation.x = Math.sin(t * 14) * 0.1;
  }
  return { group: g, update, ham, wheel };
}

export function buildPuppy(T) {
  const g = new THREE.Group();
  const furPlush = { ...FUR_ORANGE, color: 0xe8cda6, tipColor: 0xfff8ec, stripeMix: 0, layers: 6, furLength: 0.021, density: [24, 14], gravity: 0.006, sway: 0.0018, tipLight: 0.42, roughness: 0.98 };
  const furBrown = { ...furPlush, color: 0x8f5c33, tipColor: 0xc99364, layers: 6, furLength: 0.018, density: [22, 13] };
  const furCream = { ...furPlush, color: 0xfbf0dd, tipColor: 0xffffff, layers: 5, furLength: 0.015, density: [22, 13] };
  const dark = std(0x33241a, { roughness: 0.25 });
  const collar = std(0x3f8fbf, { roughness: 0.45 });
  const pink = std(0xd97a8a, { roughness: 0.45 });
  const gold = std(0xffd166, { roughness: 0.25, metalness: 0.6 });

  const body = makeFur(scaleGeo(new THREE.SphereGeometry(0.13, 26, 20), 0.95, 1.15, 0.9), furPlush); body.position.set(0, 0.19, 0); g.add(body);
  const belly = makeFur(scaleGeo(new THREE.SphereGeometry(0.085, 20, 14), 0.85, 1, 0.75), furCream); belly.position.set(0, 0.17, -0.05); g.add(belly);
  const head = new THREE.Group(); head.position.set(0, 0.44, -0.02); g.add(head);
  const skull = makeFur(new THREE.SphereGeometry(0.125, 28, 22), furPlush); head.add(skull);
  for (const sx of [-1, 1]) {
    const ear = makeFur(scaleGeo(new THREE.SphereGeometry(0.05, 20, 16), 0.55, 1.5, 0.9), furBrown);
    ear.position.set(sx * 0.115, -0.01, 0.01); ear.rotation.z = sx * 0.25; head.add(ear);
    head.add(sph(0.016, dark, sx * 0.048, 0.025, -0.108, 12, 9));
    const cheek = sph(0.02, pink, sx * 0.072, -0.02, -0.092, 10, 8); cheek.scale.set(1, 0.7, 0.5); head.add(cheek);
  }
  const muzzle = makeFur(scaleGeo(new THREE.SphereGeometry(0.06, 20, 14), 1.15, 0.85, 0.9), furCream); muzzle.position.set(0, -0.035, -0.09); head.add(muzzle);
  head.add(sph(0.024, dark, 0, -0.02, -0.142, 14, 10));
  head.add(rbox(0.028, 0.03, 0.014, 0.006, pink, 0, -0.065, -0.125));
  const col = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.016, 10, 28), collar); col.rotation.x = Math.PI / 2; col.position.set(0, 0.32, -0.015); g.add(col);
  g.add(sph(0.02, gold, 0, 0.29, -0.11, 14, 10));
  for (const sx of [-1, 1]) {
    const leg = makeFur(scaleGeo(new THREE.SphereGeometry(0.055, 18, 14), 0.95, 0.85, 1.15), furPlush); leg.position.set(sx * 0.095, 0.07, -0.11); g.add(leg);
    const foot = makeFur(new THREE.SphereGeometry(0.04, 16, 12), furCream); foot.position.set(sx * 0.095, 0.06, -0.175); g.add(foot);
    const arm = makeFur(scaleGeo(new THREE.CapsuleGeometry(0.036, 0.09, 8, 14), 1, 1, 1), { ...furPlush, layers: 5, furLength: 0.016 });
    arm.position.set(sx * 0.14, 0.25, -0.045); arm.rotation.z = sx * 0.28; g.add(arm);
  }
  const tail = new THREE.Group(); tail.position.set(0, 0.15, 0.12); g.add(tail);
  const tm = makeFur(scaleGeo(new THREE.SphereGeometry(0.035, 16, 12), 0.9, 1.4, 0.9), { ...furPlush, layers: 5, furLength: 0.015 }); tm.position.set(0, 0.04, 0.04); tail.add(tm);
  enableFurShadow(g, false);
  function update(t) {
    tail.rotation.z = Math.sin(t * 9) * 0.6;
    tail.rotation.x = -0.4 + Math.sin(t * 4.5) * 0.2;
    head.rotation.z = Math.sin(t * 1.1) * 0.08;
  }
  return { group: g, update };
}

// ═══════════════════════════════════════════════════════════════
// 4) 집사 (사람) — 고폴리 곡선 + 부드러운 옷 재질
// ═══════════════════════════════════════════════════════════════
export function buildButler(kind = 'mom') {
  const mom = kind === 'mom';
  const g = new THREE.Group();
  const H = mom ? 1.6 : 1.76;
  const skin = std(0xf6c9a4, { roughness: 0.72 });
  const shirt = std(mom ? 0xe07a62 : 0x3f7f8a, { roughness: 0.9 });
  const pants = std(mom ? 0x56628a : 0x46403a, { roughness: 0.92 });
  const hairC = std(mom ? 0x4a3024 : 0x2c2520, { roughness: 0.65 });
  const shoeC = std(0x7a5034, { roughness: 0.55 });
  const hi = H / 1.6;
  g.scale.setScalar(hi);
  const parts = {};

  const legGeo = new THREE.CapsuleGeometry(0.068, 0.66, 10, 16);
  const shoeGeo = scaleGeo(new THREE.SphereGeometry(0.085, 18, 12), 1.0, 0.58, 1.6);
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(sx * 0.1, 0.86, 0); g.add(leg);
    const up = new THREE.Mesh(legGeo, pants); up.position.y = -0.42; leg.add(up);
    const shoe = new THREE.Mesh(shoeGeo, shoeC); shoe.position.set(0, -0.83, -0.035); leg.add(shoe);
    parts[sx < 0 ? 'legL' : 'legR'] = leg;
  }
  const torso = new THREE.Group(); g.add(torso);
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.3, 14, 22), shirt);
  chest.position.set(0, 1.14, 0); chest.scale.set(1.15, 1, 0.72); torso.add(chest);
  const hips = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.1, 12, 20), pants);
  hips.position.set(0, 0.9, 0); hips.scale.set(1.1, 1, 0.75); torso.add(hips);
  if (mom) {
    const apron = rbox(0.34, 0.52, 0.03, 0.012, std(0xfff4e2, { roughness: 0.9 }), 0, 1.03, -0.165); torso.add(apron);
    const apronTop = rbox(0.2, 0.22, 0.025, 0.01, std(0xfff4e2, { roughness: 0.9 }), 0, 1.36, -0.168); torso.add(apronTop);
    torso.add(rbox(0.16, 0.1, 0.02, 0.008, std(0xf4c9a8, { roughness: 0.9 }), 0, 0.95, -0.185));
  } else {
    torso.add(rbox(0.27, 0.4, 0.03, 0.012, std(0x6da7b0, { roughness: 0.9 }), 0, 1.08, -0.155));
  }
  const armGeo = new THREE.CapsuleGeometry(0.06, 0.32, 10, 16);
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(sx * 0.28, 1.36, 0); g.add(arm);
    const sleeve = new THREE.Mesh(armGeo, shirt); sleeve.position.set(0, -0.2, 0); arm.add(sleeve);
    arm.add(sph(0.06, skin, 0, -0.44, 0, 16, 12));
    arm.rotation.z = sx * 0.1;
    parts[sx < 0 ? 'armL' : 'armR'] = arm;
  }
  g.add(cyl(0.06, 0.07, 0.1, skin, 0, 1.46, 0, 16));
  const head = new THREE.Group(); head.position.set(0, 1.6, 0); g.add(head);
  const skull = sph(0.145, skin, 0, 0, 0, 26, 20); skull.scale.set(0.96, 1.05, 0.96); head.add(skull);
  const hair = sph(0.155, hairC, 0, 0.035, 0.03, 24, 18); hair.scale.set(1.0, 0.95, 1.0); head.add(hair);
  const bang = sph(0.12, hairC, 0, 0.1, -0.055, 20, 14); bang.scale.set(1.15, 0.5, 0.7); head.add(bang);
  if (mom) {
    head.add(sph(0.075, hairC, 0, 0.04, 0.17, 16, 12));
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 8, 22), std(0xffd166, { roughness: 0.4 }));
    band.position.set(0, 0.08, 0.15); band.rotation.x = 1.2; head.add(band);
  } else {
    for (const sx of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.008, 8, 22), std(0x2a2a2a, { roughness: 0.3, metalness: 0.4 }));
      lens.position.set(sx * 0.058, 0.02, -0.136); head.add(lens);
    }
    head.add(cyl(0.004, 0.004, 0.05, std(0x2a2a2a), 0, 0.02, -0.14, 6).rotateZ(Math.PI / 2));
  }
  for (const sx of [-1, 1]) {
    head.add(sph(0.016, darkEye, sx * 0.055, 0.02, -0.132, 12, 9));
    const brow = rbox(0.05, 0.01, 0.01, 0.004, hairC, sx * 0.055, 0.065, -0.134); brow.rotation.z = -sx * 0.15; head.add(brow);
    const cheek = sph(0.024, std(0xf4a48c, { roughness: 0.8 }), sx * 0.085, -0.03, -0.11, 12, 9); cheek.scale.set(1, 0.7, 0.4); head.add(cheek);
  }
  head.add(sph(0.02, std(0xf0b090, { roughness: 0.7 }), 0, -0.01, -0.146, 12, 9));
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 8, 16, Math.PI), std(0x9a4a3a, { roughness: 0.6 }));
  smile.position.set(0, -0.045, -0.133); smile.rotation.z = Math.PI; head.add(smile);

  const iconQ = makeIconSprite('?', '#f0a020');
  const iconE = makeIconSprite('!', '#ff4a34');
  iconQ.position.set(0, 1.98, 0); iconE.position.set(0, 1.98, 0);
  iconQ.visible = false; iconE.visible = false;
  g.add(iconQ, iconE);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  // 부드러운 발밑 접촉 그림자 (radial gradient)
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.34, 20), contactShadowMat(0.5));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.016; blob.renderOrder = 1; g.add(blob);

  let phase = 0;
  function update(dt, moving, speed = 0) {
    if (moving) phase += dt * 7.2 * Math.min(1.4, 0.7 + speed * 0.2);
    const sw = moving ? Math.sin(phase) * 0.5 : Math.sin(performance.now() * 0.0015) * 0.03;
    parts.legL.rotation.x = sw; parts.legR.rotation.x = -sw;
    parts.armL.rotation.x = -sw * 0.8; parts.armR.rotation.x = sw * 0.8;
    g.position.y = moving ? Math.abs(Math.sin(phase)) * 0.02 : 0;
    torso.rotation.z = moving ? Math.sin(phase) * 0.035 : Math.sin(performance.now() * 0.0011) * 0.015;
    head.rotation.y = moving ? Math.sin(phase * 0.5) * 0.15 : Math.sin(performance.now() * 0.0007) * 0.4;
  }
  return {
    group: g, parts, head, height: H, kind,
    update,
    setIcon(type) { iconQ.visible = type === '?'; iconE.visible = type === '!'; }
  };
}

let _contactTex = null;
export function getContactShadowTex() {
  if (_contactTex) return _contactTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 6, 64, 64, 64);
  gr.addColorStop(0, 'rgba(30,18,8,0.62)');
  gr.addColorStop(0.55, 'rgba(30,18,8,0.32)');
  gr.addColorStop(1, 'rgba(30,18,8,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  _contactTex = new THREE.CanvasTexture(c);
  _contactTex.colorSpace = THREE.SRGBColorSpace;
  return _contactTex;
}
export function contactShadowMat(opacity = 1) {
  return new THREE.MeshBasicMaterial({ map: getContactShadowTex(), transparent: true, opacity, depthWrite: false, color: 0x000000 });
}

// ═══════════════════════════════════════════════════════════════
// 5) 냥펀치 소품 & 픽업 아이템 (곡선 — Lathe / RoundedBox)
// ═══════════════════════════════════════════════════════════════
export function buildMug(color = 0xf08a3a) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.26, metalness: 0.04, side: THREE.DoubleSide, envMapIntensity: 0.9 });
  const pts = [
    [0.0, -0.05], [0.04, -0.05], [0.048, -0.043], [0.052, -0.02], [0.052, 0.025], [0.051, 0.043], [0.0485, 0.05],
    [0.0445, 0.05], [0.0435, 0.043], [0.0445, 0.0], [0.042, -0.03], [0.035, -0.04], [0.0, -0.04]
  ];
  const body = lathe(pts, m, 36); g.add(body);
  const coffee = cyl(0.043, 0.043, 0.004, std(0x4f2f1a, { roughness: 0.18, metalness: 0.1 }), 0, 0.042, 0, 28); g.add(coffee);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.0085, 12, 26, Math.PI * 1.3), m);
  handle.position.set(0.048, 0.0, 0); handle.rotation.z = -Math.PI * 0.65; g.add(handle);
  // 고양이 얼굴 장식
  const face = sph(0.013, std(0xfff4e6, { roughness: 0.4 }), 0, 0.004, -0.0525, 10, 8); face.scale.set(1.3, 1, 0.25); g.add(face);
  g.add(sph(0.005, std(0x5b3a24), -0.009, 0.006, -0.0535, 8, 6));
  g.add(sph(0.005, std(0x5b3a24), 0.009, 0.006, -0.0535, 8, 6));
  shadowOn(g, true, false);
  return g;
}

export function buildVase() {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: 0x5f93c4, roughness: 0.16, metalness: 0.05, side: THREE.DoubleSide, envMapIntensity: 1.1 });
  const pts = [[0, -0.12], [0.045, -0.12], [0.07, -0.1], [0.087, -0.06], [0.082, -0.01], [0.06, 0.045], [0.036, 0.085], [0.045, 0.125], [0.046, 0.14], [0.038, 0.14], [0.03, 0.1], [0.05, 0.04], [0.068, -0.01], [0.073, -0.06], [0.055, -0.095], [0, -0.1]];
  g.add(lathe(pts, m, 32));
  // 장식 띠
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.006, 10, 32), std(0xf4e6c8, { roughness: 0.3 })); band.rotation.x = Math.PI / 2; band.position.y = -0.05; g.add(band);
  // 꽃
  const stem = std(0x5d8a4a, { roughness: 0.6 });
  const flowers = [[0, 0.24, 0.03, 0xffd166], [0.045, 0.215, -0.02, 0xf28ca0], [-0.035, 0.205, -0.03, 0xffffff]];
  for (const [x, y, z, c] of flowers) {
    const s = cyl(0.0045, 0.005, 0.15, stem, x * 0.5, y - 0.07, z * 0.5, 8); s.rotation.z = x * 4; g.add(s);
    for (let k = 0; k < 5; k++) {
      const p = sph(0.02, std(c, { roughness: 0.55 }), x + Math.cos(k * 1.257) * 0.022, y + Math.sin(k * 1.257) * 0.022, z, 12, 9);
      p.scale.set(1, 1, 0.6); g.add(p);
    }
    g.add(sph(0.014, std(0xffb020, { roughness: 0.5 }), x, y, z - 0.012, 10, 8));
  }
  shadowOn(g, true, false);
  return g;
}

export function buildRemote() {
  const g = new THREE.Group();
  g.add(rbox(0.055, 0.024, 0.17, 0.011, std(0x3a3f4a, { roughness: 0.45 }), 0, 0, 0));
  for (let i = 0; i < 5; i++) g.add(rbox(0.03, 0.006, 0.016, 0.003, std(i === 0 ? 0xe5533d : 0xd9d9d9, { roughness: 0.4 }), 0, 0.014, -0.06 + i * 0.03));
  g.add(rbox(0.03, 0.006, 0.02, 0.003, std(0xd9d9d9, { roughness: 0.4 }), 0, 0.014, 0.062));
  shadowOn(g, true, false);
  return g;
}

export function buildCan(T) {
  const g = new THREE.Group();
  const sideMat = new THREE.MeshStandardMaterial({ map: T.tuna, roughness: 0.3, metalness: 0.45 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xd9dde2, roughness: 0.25, metalness: 0.75 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.07, 28), [sideMat, metalMat, metalMat]);
  g.add(body);
  const lid = cyl(0.04, 0.04, 0.006, metalMat, 0, 0.038, 0, 24); g.add(lid);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.0035, 8, 28), metalMat); rim.rotation.x = Math.PI / 2; rim.position.y = 0.036; g.add(rim);
  const tab = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0035, 8, 18), metalMat); tab.rotation.x = Math.PI / 2; tab.position.set(0, 0.043, 0.01); g.add(tab);
  shadowOn(g, true, false);
  return g;
}

export function buildFlowerpot() {
  const g = new THREE.Group();
  const terra = new THREE.MeshStandardMaterial({ color: 0xd07a48, roughness: 0.82, metalness: 0.0, side: THREE.DoubleSide });
  const pts = [[0, -0.11], [0.055, -0.11], [0.065, -0.085], [0.084, -0.01], [0.092, 0.0], [0.094, 0.03], [0.086, 0.032], [0.078, 0.02], [0.04, 0.02], [0, 0.02]];
  g.add(lathe(pts, terra, 30));
  g.add(cyl(0.07, 0.07, 0.012, std(0x4f3828, { roughness: 1 }), 0, 0.021, 0, 24));
  const leafA = std(0x6fae52, { roughness: 0.6 }); const leafB = std(0x8cc36a, { roughness: 0.6 });
  for (let i = 0; i < 8; i++) {
    const a = i * 0.82; const r = 0.045 + (i % 2) * 0.02;
    const l = sph(0.05, i % 2 ? leafA : leafB, Math.cos(a) * r, 0.095 + (i % 3) * 0.026, Math.sin(a) * r, 14, 10);
    l.scale.set(1.55, 1.7 + (i % 2) * 0.5, 0.78); l.rotation.y = -a; l.rotation.z = 0.55; g.add(l);
  }
  // 꽃 한 송이
  const fc = std(0xffd166, { roughness: 0.5 });
  g.add(sph(0.026, fc, 0.01, 0.225, 0, 12, 9));
  for (let k = 0; k < 5; k++) g.add(sph(0.018, std(0xfff3d0, { roughness: 0.5 }), 0.01 + Math.cos(k * 1.257) * 0.022, 0.225 + Math.sin(k * 1.257) * 0.022, 0.006, 10, 8));
  g.add(sph(0.015, std(0xff8a5c, { roughness: 0.5 }), 0.01, 0.225, -0.012, 10, 8));
  shadowOn(g, true, false);
  return g;
}

export function buildTrophyPhoto() {
  const g = new THREE.Group();
  g.add(rbox(0.16, 0.022, 0.11, 0.008, std(0x8a5a3a, { roughness: 0.5 }), 0, -0.05, 0));
  g.add(rbox(0.13, 0.19, 0.012, 0.005, std(0x6fa8c9, { roughness: 0.4 }), 0, 0.045, 0));
  g.add(rbox(0.1, 0.15, 0.014, 0.005, std(0x8fd3f4, { roughness: 0.25 }), 0, 0.045, -0.004));
  shadowOn(g, true, false);
  return g;
}

export function buildKey(color = 0xffc83d) {
  const g = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color, emissive: new THREE.Color(color).multiplyScalar(0.35), roughness: 0.22, metalness: 0.85 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.011, 12, 28), gold); ring.position.x = -0.04; g.add(ring);
  g.add(rbox(0.13, 0.02, 0.018, 0.008, gold, 0.04, 0, 0));
  g.add(rbox(0.02, 0.036, 0.018, 0.007, gold, 0.085, -0.026, 0));
  g.add(rbox(0.02, 0.03, 0.018, 0.007, gold, 0.06, -0.022, 0));
  const glint = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.8, depthWrite: false }));
  glint.scale.set(0.34, 0.34, 1); g.add(glint);
  g.userData.glint = glint;
  return g;
}

export function buildPin() {
  const g = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.01, 12, 24), new THREE.MeshStandardMaterial({ color: 0xd94a6a, emissive: 0x4a1020, roughness: 0.3, metalness: 0.3 }));
  handle.position.x = -0.035; g.add(handle);
  const metal = std(0xc9ced4, { roughness: 0.25, metalness: 0.8 });
  g.add(rbox(0.11, 0.014, 0.014, 0.005, metal, 0.03, 0, 0));
  g.add(rbox(0.016, 0.03, 0.014, 0.005, metal, 0.083, -0.014, 0));
  return g;
}

const darkEye = std(0x2a1a12, { roughness: 0.25 });
