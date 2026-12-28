// "치즈의 대탈출" — 햇살 가득한 한국식 아파트 + 정원 월드 빌더
import * as THREE from '/vendor/three/build/three.module.js';
import { RoundedBoxGeometry } from '/vendor/three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { makeTextures, cloneTex } from './textures.js';
import * as M from './models.js';

const WH = 2.7; // 벽 높이

export function buildWorld(scene) {
  const T = makeTextures();
  const colliders = [];
  const interact = {}; // 좌표 모음
  const dynamicMeshes = [];
  const softZones = []; // 푹신한 표면 (소파·러그·방석) — 눌림 스프링

  // 부드러운 접촉 그림자 (radial gradient) — 가구가 둥둥 뜨지 않게
  function contactShadow(x, z, rx, rz, opacity = 0.55, y = 0.02, rot = 0) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), M.contactShadowMat(opacity));
    m.rotation.x = -Math.PI / 2; m.rotation.z = rot;
    m.scale.set(rx, rz, 1);
    m.position.set(x, y, z);
    m.renderOrder = 1;
    scene.add(m);
    return m;
  }
  function registerSoft(zone, mesh, depth = 0.05) {
    mesh.userData.baseY = mesh.position.y;
    mesh.userData.baseScale = mesh.scale.clone();
    zone.meshes.push(mesh); zone.depth = depth;
    return mesh;
  }
  const rboxGeo = (w, h, d, r, seg = 4) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, Math.min(w, h, d) * 0.48));

  const addCol = (x1, x2, y1, y2, z1, z2, tag = 'furniture') => {
    const c = {
      min: [Math.min(x1, x2), y1, Math.min(z1, z2)],
      max: [Math.max(x1, x2), y2, Math.max(z1, z2)],
      tag, enabled: true
    };
    colliders.push(c);
    return c;
  };

  const lam = (color, opts = {}) => new THREE.MeshLambertMaterial({ color, ...opts });

  function mesh(geo, mat, x = 0, y = 0, z = 0, opts = {}) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rz) m.rotation.z = opts.rz;
    m.castShadow = opts.cast !== false && !(mat.transparent && (mat.opacity || 1) < 0.6);
    m.receiveShadow = opts.recv !== false;
    (opts.parent || scene).add(m);
    if (opts.dynamic) dynamicMeshes.push(m);
    return m;
  }
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  function addBox(w, h, d, mat, x, y, z, opts = {}) { return mesh(B(w, h, d), mat, x, y, z, opts); }

  function floorPlane(x1, x2, z1, z2, tex, y = 0, color = 0xffffff, pbr = null) {
    const w = x2 - x1, d = z2 - z1;
    const mat = pbr ? new THREE.MeshStandardMaterial({ map: tex, color, ...pbr }) : new THREE.MeshLambertMaterial({ map: tex, color });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }

  // ══════════════════════════════════════════════════════════════
  // 바닥 & 하늘 & 정원
  // ══════════════════════════════════════════════════════════════
  { // 거실 원목 마루 — 나무결 범프 + 판자 반짝/이음새 매트 roughnessMap
    const wt = cloneTex(T.woodFloor, 10 / 2.4, 8 / 2.4);
    floorPlane(-6, 4, -4, 4, wt, 0, 0xffffff, {
      bumpMap: wt, bumpScale: 0.9, roughnessMap: cloneTex(T.woodFloorRough, 10 / 2.4, 8 / 2.4),
      roughness: 1.0, metalness: 0.03, envMapIntensity: 0.55
    });
  }
  { // 부엌 타일 — 줄눈 범프 + 유약 광택
    const tt = cloneTex(T.tileFloor, 7 / 1.7, 8 / 1.7);
    floorPlane(4, 11, -4, 4, tt, 0, 0xffffff, {
      bumpMap: tt, bumpScale: 1.1, roughnessMap: cloneTex(T.tileRough, 7 / 1.7, 8 / 1.7),
      roughness: 1.0, metalness: 0.05, envMapIntensity: 0.85
    });
  }
  { // 서재 (조금 진한 원목)
    const st = cloneTex(T.woodFloor, 5 / 2.4, 5 / 2.4);
    floorPlane(-6, -1, -9, -4, st, 0, 0xe4cdb2, {
      bumpMap: st, bumpScale: 0.9, roughnessMap: cloneTex(T.woodFloorRough, 5 / 2.4, 5 / 2.4),
      roughness: 1.0, metalness: 0.03, envMapIntensity: 0.45
    });
  }
  { // 베란다 석재
    const vt = cloneTex(T.verandaFloor, 12 / 2.6, 5 / 2.6);
    floorPlane(-1, 11, -9, -4, vt, 0, 0xf4ecdf, {
      bumpMap: vt, bumpScale: 0.6, roughness: 0.78, metalness: 0.02, envMapIntensity: 0.35
    });
  }
  // 정원 잔디
  floorPlane(-16, 22, -30, 6, cloneTex(T.grass, 38 / 4, 36 / 4), -0.02);
  // 현관 앞 도자기 도기 타일(문턱)
  addBox(1.7, 0.03, 0.22, lam(0xb98a5a), 5.8, 0.015, -9.0, { cast: false });

  // 하늘 돔
  const sky = new THREE.Mesh(new THREE.SphereGeometry(85, 24, 16), new THREE.MeshBasicMaterial({ map: T.sky, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.position.set(2, -4, -12);
  scene.add(sky);
  // 해
  const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(4.2, 24), new THREE.MeshBasicMaterial({ color: 0xfff4cf, fog: false }));
  sunDisc.position.set(17, 17, -62); sunDisc.lookAt(2, 1, 0); scene.add(sunDisc);
  const glowC = document.createElement('canvas'); glowC.width = glowC.height = 128;
  { const g = glowC.getContext('2d'); const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(255,240,190,0.95)'); gr.addColorStop(0.35, 'rgba(255,210,130,0.5)'); gr.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
  const glowTex = new THREE.CanvasTexture(glowC);
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  sunGlow.scale.set(30, 30, 1); sunGlow.position.set(17, 17, -61); scene.add(sunGlow);

  // 먼 언덕
  const hillMat = lam(0x87a86a); const hillMat2 = lam(0x9bb87c);
  for (const [x, z, sx, sy, sz, m] of [[-10, -34, 14, 4.5, 8, hillMat], [14, -36, 17, 5.5, 9, hillMat2], [34, -30, 14, 4, 8, hillMat], [-28, -28, 12, 4, 7, hillMat2]]) {
    const h = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), m);
    h.scale.set(sx, sy, sz); h.position.set(x, -1.5, z); h.castShadow = false; h.receiveShadow = false; scene.add(h);
  }

  // 울타리
  const fenceMat = lam(0xb5855a); const fenceMat2 = lam(0xa3744c);
  function fenceLine(x1, z1, x2, z2) {
    const dx = x2 - x1, dz = z2 - z1; const len = Math.hypot(dx, dz); const ang = Math.atan2(dx, dz);
    const g = new THREE.Group(); g.position.set(x1, 0, z1); g.rotation.y = ang; scene.add(g);
    const rail1 = M.box(0.05, 0.09, len, fenceMat2, 0, 0.42, len / 2); g.add(rail1);
    const rail2 = M.box(0.05, 0.09, len, fenceMat2, 0, 0.86, len / 2); g.add(rail2);
    const n = Math.floor(len / 0.22);
    for (let i = 0; i <= n; i++) {
      const p = M.box(0.14, 0.95 + (i % 3) * 0.04, 0.04, i % 2 ? fenceMat : fenceMat2, 0, 0.5, i * (len / n));
      p.castShadow = true; g.add(p);
    }
    const posts = Math.round(len / 2.4);
    for (let i = 0; i <= posts; i++) {
      const p = M.box(0.16, 1.12, 0.16, fenceMat, 0, 0.56, i * (len / posts));
      p.castShadow = true; g.add(p);
    }
  }
  fenceLine(-8, -18.8, 17, -18.8);
  fenceLine(-8, -9.05, -8, -18.8);
  fenceLine(17, -9.05, 17, -18.8);

  // 정원 아치 (탈출 포토 스팟)
  {
    const arch = new THREE.Group(); arch.position.set(5.8, 0, -15.2); scene.add(arch);
    const wood = lam(0xd8c5a8);
    for (const sx of [-1.05, 1.05]) {
      arch.add(M.cyl(0.07, 0.08, 2.2, wood, sx, 1.1, 0, 8));
      for (let i = 0; i < 3; i++) arch.add(M.sph(0.14, lam([0x7fb35a, 0x8fc56a, 0x6fa54a][i]), sx + (i - 1) * 0.06, 1.2 + i * 0.36, 0.04, 7, 5));
      for (let i = 0; i < 4; i++) arch.add(M.sph(0.055, lam([0xf28ca0, 0xffd166, 0xffffff, 0xc79cf0][i]), sx + Math.sin(i) * 0.13, 1.05 + i * 0.28, -0.1, 6, 5));
    }
    const arc = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.07, 6, 16, Math.PI), wood);
    arc.position.set(0, 2.2, 0); arch.add(arc);
    for (let i = 0; i < 7; i++) {
      const a = i / 6 * Math.PI;
      arch.add(M.sph(0.12, lam(i % 2 ? 0x7fb35a : 0x8fc56a), Math.cos(a) * 1.05, 2.2 + Math.sin(a) * 1.05, 0.02, 7, 5));
      arch.add(M.sph(0.05, lam([0xf28ca0, 0xffd166, 0xffffff][i % 3]), Math.cos(a) * 1.05, 2.2 + Math.sin(a) * 1.05 - 0.1, -0.09, 6, 5));
    }
    arch.traverse(o => { if (o.isMesh) o.castShadow = true; });
  }

  // 정원 돌길
  {
    const stoneMat = lam(0xcfc6b4);
    for (let i = 0; i < 8; i++) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.34 + (i % 3) * 0.05, 0.36 + (i % 3) * 0.05, 0.05, 9), stoneMat);
      s.position.set(5.8 + Math.sin(i * 1.9) * 0.45, 0.02, -9.75 - i * 0.72);
      s.rotation.y = i * 0.7; s.receiveShadow = true; s.castShadow = false; scene.add(s);
    }
  }

  // 꽃밭
  {
    const soil = lam(0x6b4a32);
    addBox(2.4, 0.12, 4.2, soil, 2.6, 0.05, -13.2, { cast: false });
    addBox(2.4, 0.12, 4.2, soil, 9.0, 0.05, -13.2, { cast: false });
    addBox(1.6, 0.12, 1.8, soil, 5.8, 0.05, -17.2, { cast: false });
    const cols = [0xf28ca0, 0xffd166, 0xffffff, 0xc79cf0, 0xff8a5c, 0xf06292, 0x8fd3f4];
    let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const stem = lam(0x5f9a46);
    const beds = [[1.7, 3.5, -15.1, -11.3], [8.1, 9.9, -15.1, -11.3], [5.1, 6.5, -18.0, -16.4]];
    for (const [x1, x2, z1, z2] of beds) {
      for (let i = 0; i < 11; i++) {
        const x = x1 + rnd() * (x2 - x1), z = z1 + rnd() * (z2 - z1);
        const h = 0.24 + rnd() * 0.22;
        const st = M.cyl(0.012, 0.016, h, stem, x, 0.11 + h / 2, z, 5); st.castShadow = false; scene.add(st);
        const c = cols[Math.floor(rnd() * cols.length)];
        const fl = M.sph(0.065 + rnd() * 0.02, lam(c), x, 0.13 + h, z, 7, 5); fl.scale.set(1, 0.6, 1); fl.castShadow = false; scene.add(fl);
        const fc = M.sph(0.026, lam(0xffc020), x, 0.15 + h, z, 5, 4); fc.castShadow = false; scene.add(fc);
        const leaf = M.sph(0.05, lam(0x6fae52), x + 0.05, 0.13 + h * 0.45, z + 0.02, 6, 4); leaf.scale.set(1.4, 0.5, 0.8); leaf.castShadow = false; scene.add(leaf);
      }
    }
  }

  // 나무들
  function tree(x, z, s = 1) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); scene.add(g);
    const trunk = M.cyl(0.16, 0.26, 2.6, lam(0x8a5f3e), 0, 1.3, 0, 8); trunk.castShadow = true; g.add(trunk);
    const c1 = lam(0x6fa84a), c2 = lam(0x84bd5a), c3 = lam(0x9ccb6c);
    const blobs = [[0, 3.3, 0, 1.25, c1], [-0.9, 2.9, 0.2, 0.95, c2], [0.85, 3.0, -0.2, 0.9, c3], [0.2, 4.0, 0.1, 0.85, c3], [-0.3, 3.1, -0.7, 0.8, c2]];
    for (const [bx, by, bz, r, m] of blobs) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), m);
      b.position.set(bx, by, bz); b.castShadow = true; g.add(b);
    }
  }
  tree(-3.2, -15.2, 1.15); tree(12.4, -13.4, 1.05); tree(0.2, -17.6, 0.95); tree(11.6, -17.8, 1.2); tree(-2.5, -11.6, 0.8);
  // 덤불
  for (const [x, z, r] of [[-5.5, -17.5, 0.8], [15, -16.5, 0.9], [7.8, -17.9, 0.7], [3.9, -10.2, 0.5], [8.4, -10.0, 0.55]]) {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), lam(0x77ad50));
    b.position.set(x, r * 0.7, z); b.castShadow = true; scene.add(b);
  }

  // ══════════════════════════════════════════════════════════════
  // 집 바닥/벽
  // ══════════════════════════════════════════════════════════════
  const wallCream = new THREE.MeshLambertMaterial({ map: cloneTex(T.wallCream, 5, 3) });
  const wallPeach = new THREE.MeshLambertMaterial({ map: cloneTex(T.wallPeach, 2, 3) });
  const wallSage = new THREE.MeshLambertMaterial({ map: cloneTex(T.wallSage, 2, 3) });
  const trimMat = lam(0xf3ead9);

  function wall(cx, cy, cz, w, h, d, mat = wallCream, collide = true, tag = 'wall') {
    const m = addBox(w, h, d, mat, cx, cy, cz);
    if (collide) addCol(cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2, cz - d / 2, cz + d / 2, tag);
    return m;
  }

  // 외벽 (안쪽 면 기준: 남 z=4, 서 x=-6, 동 x=11, 북 z=-9)
  // 남벽
  wall(2.5, WH / 2, 4.1, 17.4, WH, 0.2, wallCream);
  // 서벽 (거실 부분은 창문 밑/위/기둥 포함이지만 충돌체는 전체)
  wall(-6.1, WH / 2, -2.5, 0.2, WH, 13.4, wallCream, true);
  // 동벽
  wall(11.1, WH / 2, -2.5, 0.2, WH, 13.4, wallCream, true);
  // 북벽: 서재 구간
  wall(-3.6, WH / 2, -9.1, 5.2, WH, 0.2, wallCream, true);
  // 북벽: 베란다 구간 (창문/문 시각 + 충돌)
  // 기둥
  wall(-0.55, WH / 2, -9.1, 0.9, WH, 0.2, wallCream, false);
  wall(4.6, WH / 2, -9.1, 0.8, WH, 0.2, wallCream, false);
  wall(6.9, WH / 2, -9.1, 0.6, WH, 0.2, wallCream, false);
  wall(10.8, WH / 2, -9.1, 0.4, WH, 0.2, wallCream, false);
  // 창문 아래 벽 (0 ~ 0.5) + 위 벽 (2.35 ~ 2.7)
  for (const [x1, x2] of [[-0.1, 4.2], [7.2, 10.6]]) {
    const cx = (x1 + x2) / 2, w = x2 - x1;
    wall(cx, 0.25, -9.1, w, 0.5, 0.2, wallCream, false);
    wall(cx, 2.525, -9.1, w, 0.35, 0.2, wallCream, false);
  }
  // 문 위 벽 (2.1 ~ 2.7)
  wall(5.8, 2.4, -9.1, 1.6, 0.6, 0.2, wallCream, false);
  // 북벽 충돌: 창문 A/B 구간은 통과 불가, 문 구간은 doorCol
  addCol(-1.0, 5.0, 0, WH, -9.2, -9.0, 'wall');
  addCol(6.6, 11.0, 0, WH, -9.2, -9.0, 'wall');

  // 내벽 z=-4 (두께 0.14 → z -4.07..-3.93)
  wall(-5.35, WH / 2, -4.0, 1.3, WH, 0.14, wallCream);
  wall(0.35, WH / 2, -4.0, 6.1, WH, 0.14, wallCream);
  wall(8.8, WH / 2, -4.0, 4.4, WH, 0.14, wallCream);
  // 아치 개구부 상인방
  wall(-3.7, 2.5, -4.0, 2.0, 0.4, 0.14, wallCream, false);
  wall(5.0, 2.5, -4.0, 3.2, 0.4, 0.14, wallCream, false);
  // 내벽 x=4 (거실/부엌)
  wall(4.0, WH / 2, -1.85, 0.14, WH, 4.3, wallPeach);
  wall(4.0, WH / 2, 3.25, 0.14, WH, 1.5, wallPeach);
  wall(4.0, 2.5, 1.4, 0.14, 0.4, 2.2, wallPeach, false);
  // 내벽 x=-1 (서재/베란다)
  wall(-1.0, WH / 2, -6.535, 0.14, WH, 4.93, wallSage);
  // 서재 벽 액센트 (안쪽 벽면 패널)
  addBox(0.02, 2.3, 4.7, wallSage, -1.085, 1.2, -6.5, { cast: false });

  // 천장 (시각용, 그림자 X)
  {
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(17.4, 13.4), new THREE.MeshBasicMaterial({ color: 0xf2e0c6, side: THREE.DoubleSide }));
    ceil.rotation.x = Math.PI / 2; ceil.position.set(2.5, WH + 0.02, -2.5); scene.add(ceil);
  }

  // 아치문 나무 문틀
  const frameWood = lam(0xb07a4a);
  function archTrim(x1, x2, z, h = 2.3) {
    addBox(0.1, h, 0.24, frameWood, x1, h / 2, z);
    addBox(0.1, h, 0.24, frameWood, x2, h / 2, z);
    addBox(x2 - x1 + 0.1, 0.12, 0.24, frameWood, (x1 + x2) / 2, h, z);
  }
  archTrim(-4.7, -2.7, -4.0);
  archTrim(3.4, 6.6, -4.0);
  // 부엌 개구부 문틀
  addBox(0.24, 2.3, 0.1, frameWood, 4.0, 1.15, 0.3);
  addBox(0.24, 2.3, 0.1, frameWood, 4.0, 1.15, 2.5);
  addBox(0.24, 0.12, 2.3, frameWood, 4.0, 2.3, 1.4);
  // 걸레받이 (시각용)
  const skirt = lam(0xe9dcc6);
  addBox(10.0, 0.1, 0.03, skirt, -1.0, 0.05, 3.985, { cast: false });
  addBox(10.0, 0.1, 0.03, skirt, -1.0, 0.05, -3.92, { cast: false });

  // ── 창문 (베란다 북쪽: 창 A / 창 B)
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xcfe9ff, transparent: true, opacity: 0.15, roughness: 0.06, metalness: 0.1, envMapIntensity: 1.6, depthWrite: false });
  function verandaWindow(x1, x2, y1, y2) {
    const cx = (x1 + x2) / 2, w = x2 - x1, hh = y2 - y1, cy = (y1 + y2) / 2;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), glassMat);
    glass.position.set(cx, cy, -9.06); scene.add(glass);
    // 프레임
    const fm = lam(0xf6efe2);
    addBox(w + 0.08, 0.09, 0.16, fm, cx, y1, -9.04);
    addBox(w + 0.08, 0.09, 0.16, fm, cx, y2, -9.04);
    addBox(0.08, hh, 0.16, fm, x1, cy, -9.04);
    addBox(0.08, hh, 0.16, fm, x2, cy, -9.04);
    addBox(0.05, hh, 0.1, fm, cx, cy, -9.04);
    // 창문 안쪽 넓은 창턱(석재) + 바깥 창턱(비둘기 구구 자리)
    addBox(w + 0.16, 0.06, 0.26, lam(0xe8dcc8), cx, y1 - 0.03, -8.93, { cast: false });
    addBox(w + 0.2, 0.07, 0.36, lam(0xd9cbb4), cx, y1 - 0.035, -9.18, { cast: false });
  }
  verandaWindow(-0.1, 4.2, 0.5, 2.35);
  verandaWindow(7.2, 10.6, 0.5, 2.35);

  // ── 베란다 미닫이 문 (방충망 + 유리 슬라이딩)
  const door = { open: false, meshOff: false, openAmt: 0, meshAmt: 0 };
  {
    const fm = lam(0xf1e8d8);
    // 문틀
    addBox(1.72, 0.1, 0.2, fm, 5.8, 2.1, -9.0);
    addBox(0.1, 2.1, 0.2, fm, 5.0, 1.05, -9.0);
    addBox(0.1, 2.1, 0.2, fm, 6.6, 1.05, -9.0);
    addBox(1.6, 0.05, 0.2, lam(0xb98a5a), 5.8, 0.025, -9.0, { cast: false });
    // 고정 패널 (x 5.0..5.8)
    const fw = lam(0xd9cbb4);
    addBox(0.06, 2.1, 0.06, fw, 5.03, 1.05, -9.0);
    addBox(0.06, 2.1, 0.06, fw, 5.78, 1.05, -9.0);
    addBox(0.8, 0.07, 0.06, fw, 5.4, 2.07, -9.0);
    addBox(0.8, 0.07, 0.06, fw, 5.4, 0.035, -9.0);
    const g1 = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 2.0), glassMat); g1.position.set(5.4, 1.05, -9.02); scene.add(g1);
    // 슬라이딩 패널 (x 5.8..6.6) — group
    const panel = new THREE.Group(); panel.position.set(5.8, 0, -8.97); scene.add(panel);
    const pw = lam(0xc9a57a);
    const mk = (w, h, d, x, y, z) => { const m = M.box(w, h, d, pw, x, y, z); m.castShadow = false; panel.add(m); };
    mk(0.07, 2.08, 0.07, 0.04, 1.05, 0);
    mk(0.07, 2.08, 0.07, 0.76, 1.05, 0);
    mk(0.76, 0.08, 0.07, 0.4, 2.05, 0);
    mk(0.76, 0.08, 0.07, 0.4, 0.05, 0);
    const g2 = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 1.92), glassMat); g2.position.set(0.4, 1.05, 0.005); panel.add(g2);
    const handle = M.cyl(0.018, 0.018, 0.26, lam(0x8a8f96), 0.09, 1.0, 0.06, 8); handle.castShadow = false; panel.add(handle);
    door.panel = panel;
    // 방충망 패널
    const meshMat = new THREE.MeshBasicMaterial({ map: cloneTex(T.mesh, 7, 9), transparent: true, alphaTest: 0.12, side: THREE.DoubleSide, opacity: 0.95 });
    const meshPanel = new THREE.Group(); meshPanel.position.set(5.8, 0, -9.04); scene.add(meshPanel);
    const mm = new THREE.Mesh(new THREE.PlaneGeometry(1.58, 2.08), meshMat); mm.position.set(0, 1.05, 0); meshPanel.add(mm);
    const mf = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.1), new THREE.MeshBasicMaterial({ color: 0x9aa4ad, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false })); mf.position.set(0, 1.05, 0.01); meshPanel.add(mf);
    door.meshPanel = meshPanel; door.meshMat = meshMat;
    door.col = addCol(4.94, 6.66, 0, 2.1, -9.12, -8.86, 'door');
  }

  // ── 거실 서쪽 큰 창문 (시각용: 밝은 정원 빛)
  {
    const view = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.35), new THREE.MeshBasicMaterial({ map: T.windowView }));
    view.position.set(-5.985, 1.52, -1.0); view.rotation.y = Math.PI / 2; scene.add(view);
    const fm = lam(0xf6efe2);
    addBox(0.12, 0.1, 3.3, fm, -5.94, 0.85, -1.0);
    addBox(0.12, 0.1, 3.3, fm, -5.94, 2.2, -1.0);
    addBox(0.12, 1.45, 0.1, fm, -5.94, 1.52, -2.6);
    addBox(0.12, 1.45, 0.1, fm, -5.94, 1.52, 0.6);
    addBox(0.1, 1.35, 0.06, fm, -5.94, 1.52, -1.0);
    addBox(0.22, 0.06, 3.35, lam(0xe8dcc8), -5.9, 0.8, -1.0, { cast: false });
    // 쉬폰 커튼
    const curMat = new THREE.MeshLambertMaterial({ map: cloneTex(T.curtain, 1, 1), transparent: true, opacity: 0.9, side: THREE.DoubleSide });
    const c1 = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 2.35), curMat); c1.position.set(-5.86, 1.28, 0.32); c1.rotation.y = Math.PI / 2; scene.add(c1);
    const c2 = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 2.35), curMat); c2.position.set(-5.86, 1.28, -2.36); c2.rotation.y = Math.PI / 2; scene.add(c2);
    addBox(0.05, 0.05, 3.3, lam(0x8a6a4a), -5.86, 2.47, -1.0, { cast: false });
  }
  // ── 서재 북쪽 창문 (책상 위)
  {
    const view = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.92), new THREE.MeshBasicMaterial({ map: T.windowView }));
    view.position.set(-3.35, 1.62, -8.985); scene.add(view);
    const fm = lam(0xf6efe2);
    addBox(2.42, 0.08, 0.12, fm, -3.35, 1.15, -8.94);
    addBox(2.42, 0.08, 0.12, fm, -3.35, 2.1, -8.94);
    addBox(0.08, 1.0, 0.12, fm, -4.55, 1.62, -8.94);
    addBox(0.08, 1.0, 0.12, fm, -2.15, 1.62, -8.94);
    addBox(0.05, 0.95, 0.1, fm, -3.35, 1.62, -8.94);
    const curMat = new THREE.MeshLambertMaterial({ map: cloneTex(T.curtain, 1, 1), transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    const c1 = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 1.5), curMat); c1.position.set(-4.62, 1.5, -8.88); scene.add(c1);
    const c2 = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 1.5), curMat); c2.position.set(-2.08, 1.5, -8.88); scene.add(c2);
  }

  // ══════════════════════════════════════════════════════════════
  // 거실 가구
  // ══════════════════════════════════════════════════════════════
  // ── PBR풍 재질 (roughness/bump/환경 반사)
  const fabTex = cloneTex(T.fabric, 2.4, 2.4);
  const fabricMat = new THREE.MeshStandardMaterial({ map: fabTex, color: 0xc9714e, bumpMap: fabTex, bumpScale: 0.55, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.18 });
  const fabricLight = new THREE.MeshStandardMaterial({ map: fabTex, color: 0xffd9a8, bumpMap: fabTex, bumpScale: 0.55, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.18 });
  const pillowMatA = new THREE.MeshStandardMaterial({ map: cloneTex(T.fabric, 1.2, 1.2), bumpMap: cloneTex(T.fabric, 1.2, 1.2), bumpScale: 0.6, color: 0xd97a5a, roughness: 0.97, envMapIntensity: 0.15 });
  const pillowMatB = new THREE.MeshStandardMaterial({ map: cloneTex(T.fabric, 1.2, 1.2), bumpMap: cloneTex(T.fabric, 1.2, 1.2), bumpScale: 0.6, color: 0xe8b04a, roughness: 0.97, envMapIntensity: 0.15 });
  const woodMat = (color, rt = 1.6, bt = 1.6) => new THREE.MeshStandardMaterial({
    map: cloneTex(T.woodGrain, rt, bt), color, bumpMap: cloneTex(T.woodGrain, rt, bt), bumpScale: 0.45,
    roughness: 0.52, metalness: 0.03, envMapIntensity: 0.5
  });
  const woodDark = woodMat(0x96643c), woodMid = woodMat(0xbf8f5c), woodLight = woodMat(0xdbb488);

  { // 소파 (둥근 쿠션 + 푹신한 눌림 스프링)
    const g = new THREE.Group(); scene.add(g);
    const base = mesh(rboxGeo(3.98, 0.36, 1.42, 0.1, 4), fabricMat, -1.7, 0.24, 1.28, { parent: g });
    const zone = { id: 'sofa', kind: 'sofa', x1: -3.7, x2: 0.3, z1: 0.55, z2: 2.0, topMin: 0.32, topMax: 0.66, meshes: [], depth: 0.05, p: 0, v: 0, target: 0 };
    for (let i = 0; i < 3; i++) {
      const c = mesh(rboxGeo(1.26, 0.18, 1.2, 0.078, 5), fabricLight, -2.94 + i * 1.24, 0.48, 1.32, { parent: g });
      registerSoft(zone, c, 0.05);
    }
    for (let i = 0; i < 3; i++) mesh(rboxGeo(1.26, 0.48, 0.24, 0.095, 5), fabricLight, -2.94 + i * 1.24, 0.735, 0.81, { parent: g });
    mesh(rboxGeo(0.34, 0.68, 1.45, 0.12, 5), fabricMat, -3.86, 0.36, 1.28, { parent: g });
    mesh(rboxGeo(0.34, 0.68, 1.45, 0.12, 5), fabricMat, 0.46, 0.36, 1.28, { parent: g });
    // 쿠션 (둥근 솜베개)
    const p1 = mesh(rboxGeo(0.42, 0.42, 0.16, 0.085, 5), pillowMatA, -3.2, 0.74, 1.0, { parent: g }); p1.rotation.z = 0.2; p1.rotation.x = -0.3;
    const p2 = mesh(rboxGeo(0.4, 0.4, 0.16, 0.085, 5), pillowMatB, -0.22, 0.74, 1.0, { parent: g }); p2.rotation.z = -0.15; p2.rotation.x = -0.3;
    // 나무 다리
    for (const [x, z] of [[-3.55, 0.78], [-3.55, 1.82], [0.15, 0.78], [0.15, 1.82]]) g.add(M.cyl(0.045, 0.035, 0.11, woodDark, x, 0.055, z, 12));
    addCol(-3.7, 0.3, 0, 0.44, 0.6, 2.0);
    addCol(-3.7, 0.3, 0.44, 0.95, 0.55, 0.9);
    addCol(-4.0, -3.7, 0, 0.7, 0.55, 2.0);
    addCol(0.3, 0.62, 0, 0.7, 0.55, 2.0);
    softZones.push(zone);
    interact.sofaHide = new THREE.Vector3(-1.7, 0, 1.78);
    contactShadow(-1.7, 1.35, 2.35, 1.02, 0.62, 0.022);
  }
  { // 소파 밑 서랍 열쇠 (살짝 삐져나와 반짝)
    const k = M.buildKey(0xffcc33);
    k.scale.setScalar(0.95);
    k.position.set(-2.55, 0.085, 2.1); k.rotation.y = 0.5;
    scene.add(k);
    k.traverse(o => { if (o.isMesh) { o.castShadow = false; dynamicMeshes.push(o); } });
    interact.sofaKey = k;
  }
  { // 커피 테이블
    addBox(1.7, 0.06, 0.8, woodMid, -1.05, 0.35, -0.6);
    for (const [x, z] of [[-1.8, -0.9], [-1.8, -0.3], [-0.3, -0.9], [-0.3, -0.3]]) addBox(0.07, 0.35, 0.07, woodDark, x, 0.17, z);
    addBox(1.45, 0.03, 0.6, woodLight, -1.05, 0.13, -0.6);
    addCol(-1.9, -0.2, 0, 0.38, -1.0, -0.2);
    // 잡지
    const mag = addBox(0.32, 0.012, 0.24, lam(0x7fb3c9), -0.68, 0.39, -0.52); mag.rotation.y = 0.3;
    addBox(0.26, 0.014, 0.05, lam(0xfff1dd), -0.68, 0.394, -0.52, { cast: false }).rotation.y = 0.3;
  }
  { // TV 콘솔 + TV
    addBox(3.6, 0.5, 0.6, woodMid, -0.4, 0.27, 3.65);
    addBox(3.7, 0.05, 0.66, woodLight, -0.4, 0.545, 3.65);
    for (let i = 0; i < 4; i++) {
      addBox(0.78, 0.36, 0.03, woodLight, -1.72 + i * 0.88, 0.28, 3.34);
      addBox(0.14, 0.025, 0.03, lam(0x6a6f78), -1.72 + i * 0.88, 0.3, 3.31);
    }
    addCol(-2.25, 1.45, 0, 0.56, 3.32, 3.98);
    // TV
    addBox(0.5, 0.06, 0.3, lam(0x2e3238), -0.4, 0.6, 3.78);
    addBox(0.08, 0.22, 0.08, lam(0x2e3238), -0.4, 0.68, 3.8);
    addBox(1.98, 1.16, 0.07, lam(0x24272c), -0.4, 1.3, 3.86);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 1.04), new THREE.MeshBasicMaterial({ map: T.tvScreen }));
    scr.position.set(-0.4, 1.3, 3.82); scr.rotation.y = Math.PI; scene.add(scr);
  }
  { // 러그 (보송한 직조 범프 + 푹신한 소리/쿠션감 영역)
    const rt = cloneTex(T.rug, 1, 1);
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 4.1), new THREE.MeshStandardMaterial({ map: rt, bumpMap: rt, bumpScale: 0.6, roughness: 1.0, metalness: 0, envMapIntensity: 0.12 }));
    rug.rotation.x = -Math.PI / 2; rug.position.set(-1.5, 0.012, 0.5); rug.receiveShadow = true; scene.add(rug);
    softZones.push({ id: 'rug', kind: 'rug', x1: -4.3, x2: 1.3, z1: -1.55, z2: 2.55, topMin: -0.1, topMax: 0.09, meshes: [], depth: 0, p: 0, v: 0, target: 0 });
  }
  { // 택배 상자 (숨기 스팟) — 골판지 요철
    const ct = cloneTex(T.cardboard, 1, 1);
    const card = new THREE.MeshStandardMaterial({ map: ct, bumpMap: ct, bumpScale: 1.4, roughness: 0.92, metalness: 0, envMapIntensity: 0.15 });
    const g = new THREE.Group(); g.position.set(3.1, 0, -2.4); scene.add(g);
    const W = 1.0, H = 0.58, D = 0.9;
    addBox(W, H, D, card, 0, H / 2, 0, { parent: g });
    addBox(W + 0.02, 0.05, D + 0.02, lam(0xb5844f), 0, H, 0, { parent: g, cast: false });
    // 열린 뚜껑(안쪽 보이게 살짝 세움)
    const flap1 = addBox(W, 0.02, 0.26, card, 0, H + 0.1, -D / 2 - 0.1, { parent: g }); flap1.rotation.x = 0.7;
    const flap2 = addBox(W, 0.02, 0.26, card, 0, H + 0.1, D / 2 + 0.1, { parent: g }); flap2.rotation.x = -0.7;
    const flap3 = addBox(0.26, 0.02, D, card, -W / 2 - 0.1, H + 0.1, 0, { parent: g }); flap3.rotation.z = -0.7;
    const flap4 = addBox(0.26, 0.02, D, card, W / 2 + 0.1, H + 0.1, 0, { parent: g }); flap4.rotation.z = 0.7;
    // 상자 안 어둠
    addBox(W - 0.1, 0.02, D - 0.1, lam(0x6e4d2e), 0, H - 0.06, 0, { parent: g, cast: false });
    addCol(2.6, 3.6, 0, H, -2.85, -1.95);
    interact.boxHide = new THREE.Vector3(3.1, 0, -2.4);
  }
  { // 큰 화분 (거실 구석)
    const g = new THREE.Group(); g.position.set(-5.15, 0, 3.25); scene.add(g);
    g.add(M.cyl(0.25, 0.19, 0.46, lam(0xd6cfc2), 0, 0.23, 0, 12));
    g.add(M.cyl(0.27, 0.25, 0.06, lam(0xc4bcae), 0, 0.46, 0, 12));
    g.add(M.cyl(0.21, 0.21, 0.02, lam(0x5a4030), 0, 0.48, 0, 12));
    const g1 = lam(0x5f9a4a), g2 = lam(0x7fb35a), g3 = lam(0x4d8440);
    for (let i = 0; i < 9; i++) {
      const a = i * 0.72; const h = 0.75 + (i % 4) * 0.26;
      const st = M.cyl(0.015, 0.02, h - 0.4, g3, Math.cos(a) * 0.1, 0.48 + (h - 0.4) / 2, Math.sin(a) * 0.1, 5); g.add(st);
      const leaf = M.sph(0.24, i % 2 ? g1 : g2, Math.cos(a) * 0.3, h, Math.sin(a) * 0.3, 8, 6);
      leaf.scale.set(1.25, 0.28, 0.85); leaf.rotation.y = -a; leaf.rotation.z = 0.5; g.add(leaf);
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    addCol(-5.42, -4.88, 0, 0.5, 2.98, 3.52);
  }
  { // 스탠드 조명 (거실)
    const g = new THREE.Group(); g.position.set(-4.5, 0, 0.1); scene.add(g);
    g.add(M.cyl(0.16, 0.18, 0.04, lam(0x5a5f68), 0, 0.02, 0, 10));
    g.add(M.cyl(0.022, 0.022, 1.45, lam(0x8a8f96), 0, 0.74, 0, 8));
    g.add(M.cyl(0.2, 0.28, 0.32, new THREE.MeshLambertMaterial({ color: 0xffe2b0, emissive: 0x7a5218 }), 0, 1.52, 0, 12));
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    addCol(-4.68, -4.32, 0, 0.08, -0.08, 0.28);
    const pl = new THREE.PointLight(0xffc98a, 9, 6.5, 1.8); pl.position.set(-4.4, 1.5, 0.1); scene.add(pl);
  }
  { // 거실 책장(낮은 수납장) + 햄찌 쳇바퀴 자리
    const g = new THREE.Group(); g.position.set(-5.55, 0, -0.8); scene.add(g);
    addBox(0.7, 0.86, 1.2, woodMid, 0, 0.43, 0, { parent: g });
    addBox(0.76, 0.05, 1.26, woodLight, 0, 0.885, 0, { parent: g });
    // 칸막이 & 책
    addBox(0.03, 0.8, 1.14, woodDark, 0.36, 0.43, 0, { parent: g, cast: false });
    addBox(0.64, 0.03, 0.03, woodDark, 0, 0.44, 0, { parent: g, cast: false });
    for (let i = 0; i < 7; i++) addBox(0.05, 0.26 + (i % 3) * 0.04, 0.14, lam([0xc0503a, 0x3f6f8a, 0xd9a441, 0x5d7a4a, 0x8a5a7a, 0xe07a3f, 0x4a5a7a][i]), 0.37, 0.2 + (i % 2) * 0.36, -0.5 + (i % 4) * 0.07, { parent: g });
    addCol(-5.9, -5.2, 0, 0.91, -1.4, -0.2);
  }
  { // 발판 오토만 (햄찌 책장 올라가기용)
    const g = new THREE.Group(); g.position.set(-4.65, 0, -0.8); scene.add(g);
    g.add(M.cyl(0.27, 0.3, 0.4, lam(0xc98a6a), 0, 0.2, 0, 14));
    g.add(M.cyl(0.25, 0.27, 0.05, lam(0xdba07a), 0, 0.42, 0, 14));
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    addCol(-4.92, -4.38, 0, 0.45, -1.07, -0.53);
  }
  { // 고양이 방석 (리스폰 지점 / 푹신 눌림)
    const g = new THREE.Group(); g.position.set(2.05, 0, 3.2); scene.add(g);
    const bed = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.1, 28), new THREE.MeshStandardMaterial({ map: cloneTex(T.fabric, 2, 2), bumpMap: cloneTex(T.fabric, 2, 2), bumpScale: 0.5, color: 0xd97a5a, roughness: 0.96, envMapIntensity: 0.15 })); bed.position.y = 0.05; bed.receiveShadow = true; g.add(bed);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.075, 14, 32), new THREE.MeshStandardMaterial({ map: cloneTex(T.fabric, 2, 2), bumpMap: cloneTex(T.fabric, 2, 2), bumpScale: 0.5, color: 0xf2d9b8, roughness: 0.96, envMapIntensity: 0.15 })); rim.rotation.x = Math.PI / 2; rim.position.y = 0.11; rim.castShadow = true; g.add(rim);
    const cush = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 24), fabricLight); cush.position.y = 0.125; cush.castShadow = true; g.add(cush);
    const bedZone = { id: 'bed', kind: 'bed', x1: 1.7, x2: 2.4, z1: 2.85, z2: 3.55, topMin: -0.05, topMax: 0.24, meshes: [], depth: 0.03, p: 0, v: 0, target: 0 };
    registerSoft(bedZone, cush, 0.03);
    softZones.push(bedZone);
  }
  { // 벽 액자 & 시계 (거실 x=4 벽면)
    const art = [[T.painting1, -1.5, 1.65, 0.82, 0.64], [T.painting2, -2.9, 1.65, 0.82, 0.64], [T.painting3, 3.15, 1.75, 0.95, 0.66]];
    for (const [tx, z, y, w, h] of art) {
      addBox(0.05, h + 0.1, w + 0.1, woodDark, 3.9, y, z, { cast: false });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tx }));
      p.position.set(3.865, y, z); p.rotation.y = -Math.PI / 2; scene.add(p);
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 부엌 가구
  // ══════════════════════════════════════════════════════════════
  { // 아일랜드 식탁
    const g = new THREE.Group(); g.position.set(7.8, 0, 0.85); scene.add(g);
    addBox(2.5, 0.83, 1.02, lam(0x9db896), 0, 0.43, 0, { parent: g });
    addBox(2.9, 0.07, 1.38, woodLight, 0, 0.885, 0, { parent: g });
    for (let i = 0; i < 3; i++) {
      addBox(0.72, 0.68, 0.03, lam(0x8aa682), -0.82 + i * 0.82, 0.43, 0.52, { parent: g, cast: false });
      addBox(0.14, 0.025, 0.03, lam(0x6a6f78), -0.82 + i * 0.82, 0.62, 0.55, { parent: g, cast: false });
    }
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    addCol(6.35, 9.25, 0, 0.93, 0.17, 1.53);
    // 과일 그릇
    const bowl = M.lathe([[0, 0], [0.09, 0], [0.13, 0.025], [0.17, 0.085], [0.162, 0.092], [0.12, 0.035], [0.08, 0.012], [0, 0.012]], new THREE.MeshStandardMaterial({ color: 0xe8dcc8, roughness: 0.3, metalness: 0.03, side: THREE.DoubleSide, envMapIntensity: 0.8 }), 28); bowl.position.set(6.95, 0.935, 0.52); bowl.castShadow = true; scene.add(bowl);
    scene.add(M.sph(0.055, lam(0xe5533d), 6.9, 1.04, 0.5, 8, 6));
    scene.add(M.sph(0.055, lam(0xffa630), 7.0, 1.04, 0.56, 8, 6));
    const ban = M.cyl(0.02, 0.02, 0.16, lam(0xffd94a), 6.98, 1.05, 0.46, 5); ban.rotation.z = 1.2; scene.add(ban);
  }
  function stool(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    g.add(M.cyl(0.21, 0.18, 0.06, woodLight, 0, 0.46, 0, 14));
    g.add(M.cyl(0.04, 0.05, 0.43, woodDark, 0, 0.22, 0, 8));
    g.add(M.cyl(0.17, 0.19, 0.03, woodDark, 0, 0.02, 0, 12));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.016, 5, 14), woodDark); ring.rotation.x = Math.PI / 2; ring.position.y = 0.17; g.add(ring);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    addCol(x - 0.21, x + 0.21, 0, 0.49, z - 0.21, z + 0.21);
  }
  stool(5.75, 0.85); stool(9.87, 0.85);

  { // 냉장고
    const g = new THREE.Group(); g.position.set(10.05, 0, -3.58); scene.add(g);
    addBox(1.1, 1.6, 0.8, new THREE.MeshStandardMaterial({ color: 0xd5dbde, roughness: 0.3, metalness: 0.45, envMapIntensity: 1.0 }), 0, 0.8, 0, { parent: g });
    const doorFace = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 1.54), new THREE.MeshStandardMaterial({ map: T.fridge, roughness: 0.32, metalness: 0.35, envMapIntensity: 0.9 }));
    doorFace.position.set(0, 0.8, 0.405); g.add(doorFace);
    addBox(1.06, 0.025, 0.02, lam(0xaab2b8), 0, 1.1, 0.415, { parent: g, cast: false });
    // 손잡이
    addBox(0.04, 0.42, 0.06, new THREE.MeshStandardMaterial({ color: 0x9aa2aa, roughness: 0.22, metalness: 0.85, envMapIntensity: 1.2 }), 0.44, 1.32, 0.45, { parent: g });
    addBox(0.04, 0.42, 0.06, new THREE.MeshStandardMaterial({ color: 0x9aa2aa, roughness: 0.22, metalness: 0.85, envMapIntensity: 1.2 }), 0.44, 0.68, 0.45, { parent: g });
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    addCol(9.5, 10.6, 0, 1.62, -3.98, -3.18);
  }
  { // 싱크대/조리대 (동벽)
    const g = new THREE.Group(); scene.add(g);
    addBox(0.65, 0.84, 5.55, new THREE.MeshStandardMaterial({ color: 0x9db896, roughness: 0.5, metalness: 0.02, envMapIntensity: 0.4 }), 10.675, 0.42, -0.375, { parent: g });
    const mt = cloneTex(T.marble, 3, 1);
    addBox(0.72, 0.07, 5.62, new THREE.MeshStandardMaterial({ map: mt, bumpMap: mt, bumpScale: 0.35, roughnessMap: cloneTex(T.marbleRough, 3, 1), roughness: 1.0, metalness: 0.04, envMapIntensity: 1.1 }), 10.66, 0.885, -0.375, { parent: g });
    for (let i = 0; i < 5; i++) {
      addBox(0.03, 0.66, 0.98, lam(0x8aa682), 10.34, 0.43, -2.7 + i * 1.08, { parent: g, cast: false });
      addBox(0.03, 0.025, 0.2, lam(0x6a6f78), 10.32, 0.6, -2.7 + i * 1.08, { parent: g, cast: false });
    }
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    addCol(10.3, 11.0, 0, 0.93, -3.18, 2.42);
    // 싱크대 볼 + 수전
    addBox(0.46, 0.03, 0.6, lam(0x8f9aa3), 10.62, 0.925, 1.15);
    addBox(0.36, 0.02, 0.5, lam(0x6f7a83), 10.62, 0.93, 1.15);
    const f1 = M.cyl(0.018, 0.02, 0.3, lam(0xb9c0c7), 10.86, 1.06, 1.15, 8); scene.add(f1);
    const f2 = M.cyl(0.016, 0.016, 0.24, lam(0xb9c0c7), 10.75, 1.2, 1.15, 8); f2.rotation.z = Math.PI / 2; scene.add(f2);
    const f3 = M.cyl(0.016, 0.016, 0.08, lam(0xb9c0c7), 10.64, 1.16, 1.15, 8); scene.add(f3);
    // 토스터
    const ts = new THREE.Group(); ts.position.set(10.65, 0.92, -1.9); scene.add(ts);
    addBox(0.2, 0.22, 0.32, lam(0xc9ced4), 0, 0.11, 0, { parent: ts });
    addBox(0.16, 0.02, 0.26, lam(0x5a5f66), 0, 0.222, 0, { parent: ts, cast: false });
    addBox(0.03, 0.1, 0.05, lam(0x3a3f46), -0.11, 0.1, 0.06, { parent: ts });
    ts.traverse(o => { if (o.isMesh) o.castShadow = true; });
    // 주전자 & 도마
    scene.add(M.cyl(0.09, 0.11, 0.16, lam(0xe5533d), 10.65, 1.0, -0.5, 12));
    addBox(0.4, 0.025, 0.28, woodMid, 10.62, 0.935, 0.25);
    // 벽 선반 (냉장고 위쪽 벽 z=-4)
    addBox(2.2, 0.05, 0.24, woodLight, 7.6, 1.55, -3.86);
    addBox(2.2, 0.05, 0.24, woodLight, 7.6, 2.02, -3.86);
    for (let i = 0; i < 5; i++) {
      scene.add(M.cyl(0.06 + (i % 2) * 0.02, 0.06 + (i % 2) * 0.02, 0.17, lam([0xe8d9c2, 0xf1c27a, 0xd97a5a, 0x9db896, 0xcfe0ec][i]), 6.7 + i * 0.42, 1.66, -3.86, 9));
    }
    addBox(0.5, 0.02, 0.18, lam(0xf4d7b8), 8.4, 2.05, -3.86);
  }
  { // 아일랜드 위 어항 (몽실)
    const tank = new THREE.Group(); tank.position.set(7.95, 0.92, 0.78); scene.add(tank);
    const W = 0.95, H = 0.55, D = 0.5;
    const glass = new THREE.MeshStandardMaterial({ color: 0xbfe6f5, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.15, envMapIntensity: 1.8, depthWrite: false });
    addBox(W, 0.03, D, lam(0x6a7f8a), 0, 0.015, 0, { parent: tank });
    // 유리 4면
    const gFront = new THREE.Mesh(new THREE.PlaneGeometry(W, H), glass); gFront.position.set(0, H / 2, D / 2); tank.add(gFront);
    const gBack = new THREE.Mesh(new THREE.PlaneGeometry(W, H), glass); gBack.position.set(0, H / 2, -D / 2); gBack.rotation.y = Math.PI; tank.add(gBack);
    const gL = new THREE.Mesh(new THREE.PlaneGeometry(D, H), glass); gL.position.set(-W / 2, H / 2, 0); gL.rotation.y = -Math.PI / 2; tank.add(gL);
    const gR = new THREE.Mesh(new THREE.PlaneGeometry(D, H), glass); gR.position.set(W / 2, H / 2, 0); gR.rotation.y = Math.PI / 2; tank.add(gR);
    // 테두리
    const rim = lam(0x5f7682);
    addBox(W + 0.04, 0.035, 0.04, rim, 0, H, D / 2, { parent: tank, cast: false });
    addBox(W + 0.04, 0.035, 0.04, rim, 0, H, -D / 2, { parent: tank, cast: false });
    addBox(0.04, 0.035, D, rim, -W / 2, H, 0, { parent: tank, cast: false });
    addBox(0.04, 0.035, D, rim, W / 2, H, 0, { parent: tank, cast: false });
    for (const [x, z] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2]]) addBox(0.035, H, 0.035, rim, x, H / 2, z, { parent: tank, cast: false });
    // 물
    const water = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.04, D - 0.04), new THREE.MeshStandardMaterial({ color: 0x6fc3e8, transparent: true, opacity: 0.36, roughness: 0.08, metalness: 0.1, envMapIntensity: 1.4 }));
    water.rotation.x = -Math.PI / 2; water.position.set(0, H - 0.08, 0); tank.add(water);
    // 자갈 & 수초 & 보물상자
    addBox(W - 0.06, 0.05, D - 0.06, lam(0xd9c6a0), 0, 0.055, 0, { parent: tank, cast: false });
    for (let i = 0; i < 5; i++) {
      const px = -0.36 + i * 0.18, ph = 0.16 + (i % 3) * 0.07;
      const pl = M.cyl(0.012, 0.02, ph, lam(0x4fa05a), px, 0.09 + ph / 2, -0.14 + (i % 2) * 0.1, 5); tank.add(pl);
    }
    addBox(0.1, 0.08, 0.08, lam(0xc0503a), 0.34, 0.12, -0.14, { parent: tank, cast: false });
    tank.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    interact.tank = new THREE.Vector3(7.95, 0.92 + H * 0.62, 0.78);
    addCol(7.45, 8.45, 0.93, 1.48, 0.52, 1.04);
    // 거품 파티클
    const bubGeo = new THREE.BufferGeometry();
    const N = 26; const bp = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { bp[i * 3] = (Math.random() - 0.5) * 0.7; bp[i * 3 + 1] = 0.1 + Math.random() * 0.3; bp[i * 3 + 2] = (Math.random() - 0.5) * 0.3; }
    bubGeo.setAttribute('position', new THREE.BufferAttribute(bp, 3));
    const bub = new THREE.Points(bubGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.022, transparent: true, opacity: 0.7, depthWrite: false }));
    tank.add(bub);
    door.tankBubbles = bub;
  }
  { // 고양이 밥그릇 & 쓰레기통
    const mat = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), lam(0x9db896)); mat.rotation.x = -Math.PI / 2; mat.position.set(10.0, 0.013, -2.55); mat.receiveShadow = true; scene.add(mat);
    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.06, 14), lam(0xf28ca0)); b1.position.set(9.9, 0.045, -2.55); scene.add(b1);
    const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.06, 14), lam(0x8fd3c4)); b2.position.set(10.12, 0.045, -2.45); scene.add(b2);
    scene.add(M.cyl(0.08, 0.08, 0.012, lam(0x7a5230), 9.9, 0.072, -2.55, 10));
    const bin = new THREE.Group(); bin.position.set(4.55, 0, 3.62); scene.add(bin);
    bin.add(M.cyl(0.18, 0.15, 0.44, lam(0xc9ced4), 0, 0.22, 0, 12));
    bin.add(M.cyl(0.19, 0.19, 0.04, lam(0x8f9aa3), 0, 0.46, 0, 12));
    bin.traverse(o => { if (o.isMesh) o.castShadow = true; });
    addCol(4.37, 4.73, 0, 0.48, 3.44, 3.8);
  }
  { // 아일랜드 펜던트 조명 3개
    for (const x of [6.95, 7.8, 8.65]) {
      scene.add(M.cyl(0.008, 0.008, 0.75, lam(0x6a6f78), x, 2.35, 0.85, 5));
      scene.add(M.cone(0.17, 0.2, new THREE.MeshLambertMaterial({ color: 0xf4b25a, emissive: 0x5a3410 }), x, 1.94, 0.85, 12));
      scene.add(M.sph(0.05, new THREE.MeshBasicMaterial({ color: 0xfff2cf }), x, 1.86, 0.85, 8, 5));
    }
    const pl = new THREE.PointLight(0xffd9a0, 12, 7, 1.8); pl.position.set(7.8, 1.72, 0.85); scene.add(pl);
  }
  { // 부엌 매트
    const mat = addBox(0.85, 0.02, 1.5, lam(0xd97a5a), 9.75, 0.012, 0.7, { cast: false });
    for (let i = 0; i < 4; i++) addBox(0.85, 0.022, 0.08, lam(0xfff1dd), 9.75, 0.013, 0.15 + i * 0.36, { cast: false });
  }

  // ══════════════════════════════════════════════════════════════
  // 서재 가구
  // ══════════════════════════════════════════════════════════════
  const drawer = { opened: false, amt: 0 };
  { // 책상
    addBox(2.3, 0.07, 0.75, woodMid, -3.55, 0.705, -8.62);
    addBox(2.36, 0.03, 0.8, woodLight, -3.55, 0.745, -8.62, { cast: false });
    addBox(0.12, 0.67, 0.7, woodDark, -4.64, 0.335, -8.65);
    addBox(0.75, 0.66, 0.68, woodMid, -2.875, 0.33, -8.65);
    addCol(-4.7, -2.4, 0.66, 0.78, -9.0, -8.22);
    addCol(-4.7, -4.58, 0, 0.67, -9.0, -8.3);
    addCol(-3.25, -2.5, 0, 0.67, -9.0, -8.31);
    // 아래 서랍 (고정)
    addBox(0.63, 0.2, 0.03, woodLight, -2.875, 0.3, -8.3);
    addBox(0.12, 0.025, 0.03, lam(0x6a6f78), -2.875, 0.3, -8.27);
    // 위 서랍 (퀘스트: 슬라이드)
    const dg = new THREE.Group(); dg.position.set(-2.875, 0.56, -8.3); scene.add(dg);
    dg.add(M.box(0.63, 0.2, 0.035, woodLight, 0, 0, 0));
    dg.add(M.box(0.12, 0.025, 0.04, lam(0x6a6f78), 0, 0, 0.035));
    // 서랍 속 (열면 보임)
    dg.add(M.box(0.56, 0.16, 0.55, lam(0x8a5f3a), 0, -0.02, -0.28));
    drawer.group = dg;
    // 서랍 안의 해제핀 (열기 전엔 숨김)
    const pin = M.buildPin(); pin.scale.setScalar(1.5); pin.position.set(-2.875, 0.56, -8.62); pin.visible = false; scene.add(pin);
    pin.traverse(o => { if (o.isMesh) { o.castShadow = false; dynamicMeshes.push(o); } });
    interact.pin = pin;
    interact.drawerPoint = new THREE.Vector3(-2.875, 0.45, -8.05);
    // 책상 위: 노트북
    const lap = new THREE.Group(); lap.position.set(-3.35, 0.76, -8.55); lap.rotation.y = 0.06; scene.add(lap);
    addBox(0.44, 0.02, 0.3, lam(0xc9ced4), 0, 0, 0, { parent: lap });
    addBox(0.36, 0.008, 0.2, lam(0x4a4f56), 0, 0.013, 0.02, { parent: lap, cast: false });
    const screen = new THREE.Group(); screen.position.set(0, 0.01, -0.15); screen.rotation.x = -0.28; lap.add(screen);
    screen.add(M.box(0.44, 0.29, 0.015, lam(0x9aa0a8), 0, 0.145, 0));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.25), new THREE.MeshBasicMaterial({ map: T.laptopScreen }));
    scr.position.set(0, 0.145, 0.009); screen.add(scr);
    lap.traverse(o => { if (o.isMesh) o.castShadow = true; });
    // 스탠드 조명
    const dl = new THREE.Group(); dl.position.set(-4.42, 0.76, -8.6); scene.add(dl);
    dl.add(M.cyl(0.08, 0.09, 0.02, lam(0x3a3f46), 0, 0.01, 0, 10));
    const arm = M.cyl(0.014, 0.014, 0.4, lam(0x3a3f46), 0, 0.21, 0, 6); dl.add(arm);
    const shade = M.cone(0.1, 0.14, new THREE.MeshLambertMaterial({ color: 0xffe2a8, emissive: 0x8a5a1a }), 0.05, 0.44, 0.05, 12); shade.rotation.z = -0.5; dl.add(shade);
    dl.add(M.sph(0.035, new THREE.MeshBasicMaterial({ color: 0xfff3d0 }), 0.07, 0.39, 0.06, 6, 5));
    dl.traverse(o => { if (o.isMesh) o.castShadow = true; });
    const pl = new THREE.PointLight(0xffd28a, 7, 4.5, 1.8); pl.position.set(-4.2, 1.12, -8.4); scene.add(pl);
    // 책 더미 & 필통
    addBox(0.24, 0.04, 0.17, lam(0x3f6f8a), -4.0, 0.78, -8.72);
    addBox(0.22, 0.04, 0.15, lam(0xd9a441), -4.01, 0.82, -8.71);
    addBox(0.2, 0.035, 0.14, lam(0xc0503a), -4.0, 0.857, -8.72);
    scene.add(M.cyl(0.045, 0.04, 0.11, lam(0x7fb3c9), -2.65, 0.81, -8.75, 8));
  }
  { // 책상 의자
    const g = new THREE.Group(); g.position.set(-3.6, 0, -7.5); scene.add(g);
    addBox(0.48, 0.07, 0.48, woodLight, 0, 0.44, 0, { parent: g });
    addBox(0.48, 0.5, 0.07, woodMid, 0, 0.72, 0.24, { parent: g });
    for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) g.add(M.cyl(0.025, 0.025, 0.44, woodDark, x, 0.22, z, 6));
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    addCol(-3.84, -3.36, 0, 0.48, -7.74, -7.26);
    addCol(-3.84, -3.36, 0.48, 0.98, -7.30, -7.24);
  }
  { // 계단식 책장 (파쿠르) — 동쪽 벽 x -1.57..-1.07
    const bookMat = new THREE.MeshStandardMaterial({ map: cloneTex(T.books, 2, 1), roughness: 0.85, metalness: 0, envMapIntensity: 0.12 });
    const steps = [
      { z1: -6.4, z2: -4.5, h: 0.4, books: true },
      { z1: -7.6, z2: -6.4, h: 0.85, books: true },
      { z1: -8.8, z2: -7.6, h: 1.30, books: true }
    ];
    const cx = -1.32;
    for (const s of steps) {
      const zc = (s.z1 + s.z2) / 2, len = s.z2 - s.z1;
      // 옆면(서재 쪽 = -x 면)에 책등
      addBox(0.5, s.h, len, woodMid, cx, s.h / 2, zc);
      const books = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.08, s.h - 0.08), bookMat);
      books.position.set(-1.575, s.h / 2 + 0.01, zc); books.rotation.y = -Math.PI / 2; scene.add(books);
      // 상판
      addBox(0.56, 0.045, len + 0.04, woodLight, cx - 0.02, s.h + 0.01, zc);
      addCol(-1.58, -1.05, 0, s.h + 0.035, s.z1, s.z2);
    }
    // 선반 위 소품
    const pot2 = M.buildFlowerpot(); pot2.scale.setScalar(0.8); pot2.position.set(-1.3, 0.44 + 0.08, -5.2); scene.add(pot2);
    pot2.traverse(o => { if (o.isMesh) o.castShadow = true; });
    const bk = addBox(0.34, 0.06, 0.26, lam(0x8a5a7a), -1.3, 0.88, -7.0); bk.rotation.y = 0.2;
    addBox(0.3, 0.05, 0.22, lam(0x4a8a94), -1.31, 0.935, -7.02); bk.rotation.y = 0.2;
  }
  { // 책장 위 곰인형 토리 자리 (토리 본체는 NPC로 추가)
    interact.teddyPos = new THREE.Vector3(-1.3, 1.345, -8.2);
  }
  { // 서재 러그
    const rt = cloneTex(T.rugStudy, 1, 1);
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.1), new THREE.MeshStandardMaterial({ map: rt, bumpMap: rt, bumpScale: 0.5, roughness: 1.0, envMapIntensity: 0.12 }));
    rug.rotation.x = -Math.PI / 2; rug.position.set(-3.3, 0.012, -6.15); rug.receiveShadow = true; scene.add(rug);
    softZones.push({ id: 'rugStudy', kind: 'rug', x1: -4.5, x2: -2.1, z1: -7.2, z2: -5.1, topMin: -0.1, topMax: 0.09, meshes: [], depth: 0, p: 0, v: 0, target: 0 });
  }
  { // 서랍장(서쪽 벽) + 위 화분
    const g = new THREE.Group(); g.position.set(-5.72, 0, -8.2); scene.add(g);
    addBox(0.55, 1.05, 1.3, woodMid, 0, 0.525, 0, { parent: g });
    for (let i = 0; i < 3; i++) {
      addBox(0.03, 0.26, 1.16, woodLight, 0.28, 0.22 + i * 0.3, 0, { parent: g, cast: false });
      addBox(0.03, 0.03, 0.22, lam(0x6a6f78), 0.3, 0.22 + i * 0.3, 0, { parent: g, cast: false });
    }
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    addCol(-6.0, -5.44, 0, 1.07, -8.86, -7.54);
    const pot = M.buildFlowerpot(); pot.scale.setScalar(0.85); pot.position.set(-5.72, 1.07 + 0.1, -8.6); scene.add(pot);
    addBox(0.16, 0.2, 0.03, lam(0xd9c6a0), -5.72, 1.2, -7.9);
    scene.add(sphLike(0.06, 0xf28ca0, -5.72, 1.2, -7.93));
  }
  { // 서재 플로어 램프 + 식물
    const g = new THREE.Group(); g.position.set(-5.5, 0, -4.6); scene.add(g);
    g.add(M.cyl(0.14, 0.16, 0.04, lam(0x5a5f68), 0, 0.02, 0, 10));
    g.add(M.cyl(0.02, 0.02, 1.4, lam(0x8a8f96), 0, 0.72, 0, 6));
    g.add(M.cyl(0.18, 0.25, 0.28, new THREE.MeshLambertMaterial({ color: 0xffe2b0, emissive: 0x7a5218 }), 0, 1.48, 0, 12));
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    // 작은 협탁
    addBox(0.4, 0.5, 0.4, woodMid, -5.65, 0.25, -5.4);
    addCol(-5.85, -5.45, 0, 0.52, -5.6, -5.2);
    const pot = M.buildFlowerpot(); pot.scale.setScalar(0.7); pot.position.set(-5.65, 0.5 + 0.09, -5.4); scene.add(pot);
    addCol(-5.7, -5.3, 0, 0.05, -5.7, -5.3);
  }
  function sphLike(r, c, x, y, z) { return M.sph(r, lam(c), x, y, z, 7, 5); }

  // ══════════════════════════════════════════════════════════════
  // 베란다 가구
  // ══════════════════════════════════════════════════════════════
  { // 빨래건조대
    const g = new THREE.Group(); g.position.set(2.4, 0, -6.55); scene.add(g);
    const metal = lam(0xd9dde2);
    for (const sx of [-1.15, 1.15]) {
      const leg1 = M.cyl(0.018, 0.018, 1.5, metal, sx, 0.72, -0.2, 6); leg1.rotation.x = 0.25; g.add(leg1);
      const leg2 = M.cyl(0.018, 0.018, 1.5, metal, sx, 0.72, 0.2, 6); leg2.rotation.x = -0.25; g.add(leg2);
    }
    for (const [y, z] of [[1.32, 0], [1.12, 0], [0.92, 0]]) {
      const bar = M.cyl(0.016, 0.016, 2.36, metal, 0, y, z, 6); bar.rotation.z = Math.PI / 2; g.add(bar);
    }
    // 빨래/수건
    const cloths = [[-0.85, 1.95, 0x8fd3f4], [-0.4, 1.8, 0xf28ca0], [0.1, 2.05, 0xffd166], [0.6, 1.7, 0xa8d8a0], [0.98, 1.85, 0xffffff]];
    for (const [x, w, c] of cloths) {
      const cl = addBox(w, 0.62, 0.035, lam(c), x, 1.03, 0.015, { parent: g, cast: false });
      cl.castShadow = true;
    }
    addBox(0.5, 0.3, 0.5, lam(0xd9b56b), -0.6, 0.2, -0.5, { parent: g }); // 빨래 바구니 (옆)
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    addCol(1.2, 3.6, 0, 1.36, -6.95, -6.15);
  }
  { // 수납 벤치
    const g = new THREE.Group(); g.position.set(8.55, 0, -4.9); scene.add(g);
    addBox(2.1, 0.42, 0.68, woodMid, 0, 0.21, 0, { parent: g });
    addBox(2.16, 0.05, 0.72, woodLight, 0, 0.445, 0, { parent: g });
    for (let i = 0; i < 2; i++) addBox(0.92, 0.3, 0.03, woodLight, -0.5 + i * 1.0, 0.21, 0.35, { parent: g, cast: false });
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    addCol(7.5, 9.6, 0, 0.47, -5.26, -4.54);
    const towels = [[7.9, 0x8fd3f4], [8.4, 0xffd166], [8.9, 0xf28ca0]];
    for (const [x, c] of towels) addBox(0.42, 0.1, 0.5, lam(c), x, 0.52, -4.9);
    // 물뿌리개
    scene.add(M.cyl(0.1, 0.11, 0.2, lam(0x7fb3c9), 9.25, 0.57, -4.9, 10));
    const spout = M.cyl(0.02, 0.02, 0.24, lam(0x7fb3c9), 9.25, 0.6, -5.13, 6); spout.rotation.x = 0.9; scene.add(spout);
  }
  { // 베란다 화분들
    for (const [x, z, s] of [[0.5, -8.45, 1.25], [2.3, -8.5, 0.95], [9.8, -8.4, 1.1]]) {
      const pot = M.buildFlowerpot(); pot.scale.setScalar(s); pot.position.set(x, 0.14 * s, z); scene.add(pot);
      pot.traverse(o => { if (o.isMesh) o.castShadow = true; });
      addCol(x - 0.14 * s, x + 0.14 * s, 0, 0.14 * s * 2, z - 0.14 * s, z + 0.14 * s);
    }
  }
  { // 커튼 (문 왼쪽, 숨기 스팟)
    scene.add(M.cyl(0.02, 0.02, 1.25, lam(0x8a6a4a), 4.08, 2.5, -8.82, 6).rotateZ(Math.PI / 2));
    const curMat = new THREE.MeshLambertMaterial({ map: cloneTex(T.curtain, 1, 1), transparent: true, opacity: 0.94, side: THREE.DoubleSide });
    const cur = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 2.32), curMat);
    cur.position.set(4.08, 1.31, -8.76); scene.add(cur);
    // 커튼 주름 (물결)
    for (let i = 0; i < 6; i++) {
      const fold = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 2.32), curMat);
      fold.position.set(3.6 + i * 0.19, 1.31, -8.74 - (i % 2) * 0.02); fold.rotation.y = (i % 2 ? 1 : -1) * 0.35; scene.add(fold);
    }
    interact.curtainHide = new THREE.Vector3(4.08, 0, -8.55);
  }
  // 구구 자리 (창 B 창턱 바깥)
  interact.pigeonPos = new THREE.Vector3(8.55, 0.505, -9.17);

  // ══════════════════════════════════════════════════════════════
  // NPC 배치 (모델은 여기서 생성해 반환)
  // ══════════════════════════════════════════════════════════════
  const npcs = [];
  function addNpc(id, name, emoji, color, model, pos, rotY = 0, scale = 1) {
    const grp = model.group;
    grp.position.copy(pos); grp.rotation.y = rotY; grp.scale.setScalar(scale);
    M.enableFurShadow(grp, true);
    scene.add(grp);
    // 부드러운 발밑 접촉 그림자
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), M.contactShadowMat(0.42));
    blob.rotation.x = -Math.PI / 2;
    blob.scale.set(0.3 * scale + 0.08, 0.24 * scale + 0.06, 1);
    blob.position.set(pos.x, 0.021, pos.z); blob.renderOrder = 1; scene.add(blob);
    const npc = { id, name, emoji, color, group: grp, pos: pos.clone(), model, rotY };
    npcs.push(npc);
    return npc;
  }

  // 멍뭉 (강아지 인형) — 소파 옆
  addNpc('puppy', '멍뭉', '🐶', '#c98a5a', M.buildPuppy(T), new THREE.Vector3(1.05, 0, 1.35), 2.72, 0.95);
  addCol(0.82, 1.28, 0, 0.42, 1.12, 1.58, 'furniture');
  // 햄찌 — 거실 책장 위
  addNpc('hamster', '햄찌', '🐹', '#e8a04a', M.buildHamster(), new THREE.Vector3(-5.55, 0.93, -0.8), -Math.PI / 2, 0.95);
  // 토리 — 서재 책장 위
  addNpc('teddy', '토리', '🧸', '#b07a4a', M.buildTeddy(), new THREE.Vector3(-1.32, 1.335, -8.2), Math.PI / 2, 0.95);
  // 몽실 — 어항 속 (위치는 따로 이동)
  addNpc('fish', '몽실', '🐠', '#ff8a1f', M.buildGoldfish(T), new THREE.Vector3(7.65, 1.2, 0.78), 0, 0.95);
  // 구구 — 창틀 밖 비둘기
  addNpc('pigeon', '구구', '🐦', '#98a2ae', M.buildPigeon(), interact.pigeonPos.clone(), Math.PI, 1.5);
  interact.pigeonBlob = npcs[npcs.length - 1].group;

  // 몽실 수영 경로
  const fishNpc = npcs.find(n => n.id === 'fish');
  fishNpc.update = (dt, t) => {
    fishNpc.group.position.set(7.95 + Math.cos(t * 0.9) * 0.28, 1.2 + Math.sin(t * 1.6) * 0.05, 0.76 + Math.sin(t * 0.9) * 0.13);
    fishNpc.group.rotation.y = -t * 0.9 + Math.PI / 2; // 헤엄치는 방향
    fishNpc.model.update(t, dt);
  };

  // ══════════════════════════════════════════════════════════════
  // 냥펀치 소품들 (물리)
  // ══════════════════════════════════════════════════════════════
  const knockables = [];
  function addKnockable(mesh, kind, pos, rest, opts = {}) {
    mesh.position.copy(pos);
    mesh.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; dynamicMeshes.push(o); } });
    scene.add(mesh);
    const k = {
      mesh, kind, rest, home: pos.clone(),
      vel: new THREE.Vector3(), ang: new THREE.Vector3(),
      radius: opts.radius || 0.35, moving: false, counted: false,
      sound: opts.sound || (kind === 'mug' || kind === 'vase' || kind === 'pot' ? 'glass' : kind === 'can' ? 'metal' : 'soft'),
      crashPlayed: false, held: false
    };
    knockables.push(k);
    return k;
  }
  // 커피 테이블 위 머그컵 & 리모컨
  addKnockable(M.buildMug(0xf08a3a), 'mug', new THREE.Vector3(-1.35, 0.43, -0.66), 0.055, { radius: 0.4 });
  { const r = M.buildRemote(); r.rotation.y = 0.4; addKnockable(r, 'remote', new THREE.Vector3(-0.68, 0.4, -0.78), 0.02, { radius: 0.35, sound: 'soft' }); }
  // TV 콘솔 위 꽃병 & 액자
  { const v = M.buildVase(); addKnockable(v, 'vase', new THREE.Vector3(0.95, 0.56 + 0.13, 3.6), 0.14, { radius: 0.45 }); }
  { const ph = M.buildTrophyPhoto(); addKnockable(ph, 'frame', new THREE.Vector3(-1.75, 0.56 + 0.1, 3.6), 0.11, { radius: 0.35, sound: 'soft' }); }
  // 아일랜드 위 참치캔
  addKnockable(M.buildCan(T), 'can', new THREE.Vector3(6.95, 0.93 + 0.036, 1.18), 0.036, { radius: 0.35, sound: 'metal' });
  // 거실 바닥 작은 화분 (탁자 위 아님 — 창가 근처)
  { const fp = M.buildFlowerpot(); fp.scale.setScalar(0.85); addKnockable(fp, 'pot', new THREE.Vector3(-4.4, 0.1, 2.55), 0.12, { radius: 0.4, scale: 0.85 }); }
  // 부엌 바닥 참치캔 하나 더
  addKnockable(M.buildCan(T), 'can', new THREE.Vector3(9.3, 0.04, -2.2), 0.036, { radius: 0.35, sound: 'metal' });

  // 냉장고 위 베란다 열쇠 (픽업)
  {
    const k = M.buildKey(0xffc83d); k.scale.setScalar(1.5); k.position.set(10.05, 1.62 + 0.17, -3.55); k.rotation.y = 0.3;
    scene.add(k);
    k.traverse(o => { if (o.isMesh) { o.castShadow = false; dynamicMeshes.push(o); } });
    interact.fridgeKey = k;
  }
  interact.points = {
    sofa: { pos: new THREE.Vector3(-1.7, 0, 2.32), r: 1.15 },
    drawer: { pos: new THREE.Vector3(-2.875, 0.45, -8.02), r: 1.0 },
    fridgeKey: { pos: new THREE.Vector3(10.05, 1.72, -3.55), r: 1.15 },
    door: { pos: new THREE.Vector3(5.8, 0.6, -8.5), r: 1.2 },
    box: { pos: new THREE.Vector3(3.1, 0, -1.7), r: 1.0 },
    curtain: { pos: new THREE.Vector3(4.08, 0, -8.3), r: 0.92 },
    sofaHide: { pos: new THREE.Vector3(-1.7, 0, 2.3), r: 1.15 }
  };
  interact.hidePos = {
    sofa: { x: -1.7, y: 0, z: 1.86, eye: 0.16, label: '소파 밑' },
    box: { x: 3.1, y: 0.32, z: -2.4, eye: 0.34, label: '택배 상자 안' },
    curtain: { x: 4.08, y: 0, z: -8.56, eye: 0.35, label: '커튼 뒤' }
  };

  // ══════════════════════════════════════════════════════════════
  // 조명
  // ══════════════════════════════════════════════════════════════
  const hemi = new THREE.HemisphereLight(0xfff0da, 0xcfa878, 0.95);
  scene.add(hemi);
  const amb = new THREE.AmbientLight(0xffe6cc, 0.2);
  scene.add(amb);
  const sun = new THREE.DirectionalLight(0xffcb88, 2.55);
  sun.position.set(11, 9.5, -19);
  sun.target.position.set(1.5, 0, -1);
  scene.add(sun, sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -17; sun.shadow.camera.right = 17;
  sun.shadow.camera.top = 16; sun.shadow.camera.bottom = -16;
  sun.shadow.camera.near = 2; sun.shadow.camera.far = 52;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.028;
  sun.shadow.radius = 3.2; // PCFSoft 부드러운 반그림자

  const sceneFog = new THREE.Fog(0xffe4bf, 24, 62);
  scene.fog = sceneFog;

  // ══════════════════════════════════════════════════════════════
  // 먼지 입자 (햇살 속 반짝)
  // ══════════════════════════════════════════════════════════════
  const dustGeo = new THREE.BufferGeometry();
  const DUST = 240;
  const dPos = new Float32Array(DUST * 3);
  const dSeed = [];
  for (let i = 0; i < DUST; i++) {
    dPos[i * 3] = -5.5 + Math.random() * 16;
    dPos[i * 3 + 1] = 0.45 + Math.random() * 2.0;
    dPos[i * 3 + 2] = -8.8 + Math.random() * 11.5;
    dSeed.push(Math.random() * 10);
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  const dotC = document.createElement('canvas'); dotC.width = dotC.height = 64;
  { const g = dotC.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,248,225,1)'); gr.addColorStop(0.35, 'rgba(255,240,200,0.6)'); gr.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  const dotTex = new THREE.CanvasTexture(dotC);
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: dotTex, color: 0xfff2d2, size: 0.042, transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true, blending: THREE.AdditiveBlending }));
  scene.add(dust);

  // 나비 4마리 (정원)
  const butterflies = [];
  {
    const wingGeo = new THREE.CircleGeometry(0.06, 5);
    const cols = [0xffd166, 0xf28ca0, 0x8fd3f4, 0xffffff];
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const m = new THREE.MeshBasicMaterial({ color: cols[i], side: THREE.DoubleSide });
      const w1 = new THREE.Mesh(wingGeo, m); w1.position.x = -0.045; g.add(w1);
      const w2 = new THREE.Mesh(wingGeo, m); w2.position.x = 0.045; g.add(w2);
      g.position.set(2 + i * 1.8, 0.6 + i * 0.1, -12 - (i % 2) * 1.5);
      scene.add(g);
      butterflies.push({ g, w1, w2, seed: i * 2.1 });
    }
  }

  // 업데이트
  function update(dt, t) {
    // 먼지 떠다니기
    const arr = dustGeo.attributes.position.array;
    for (let i = 0; i < DUST; i++) {
      const s = dSeed[i];
      arr[i * 3] += Math.sin(t * 0.3 + s) * 0.002;
      arr[i * 3 + 1] += Math.cos(t * 0.23 + s * 1.3) * 0.0016;
    }
    dustGeo.attributes.position.needsUpdate = true;
    // 어항 거품
    if (door.tankBubbles) {
      const bp = door.tankBubbles.geometry.attributes.position.array;
      for (let i = 0; i < bp.length / 3; i++) {
        bp[i * 3 + 1] += dt * (0.05 + (i % 5) * 0.02);
        bp[i * 3] += Math.sin(t * 3 + i) * 0.0008;
        if (bp[i * 3 + 1] > 0.5) { bp[i * 3 + 1] = 0.1; bp[i * 3] = (Math.random() - 0.5) * 0.7; }
      }
      door.tankBubbles.geometry.attributes.position.needsUpdate = true;
    }
    // NPC 애니메이션
    for (const n of npcs) {
      if (n.id === 'fish') { if (n.update) n.update(dt, t); continue; }
      if (n.model.update) n.model.update(t, dt);
    }
    // 반짝이 (열쇠들)
    if (interact.fridgeKey.visible) {
      interact.fridgeKey.position.y = 1.62 + 0.17 + Math.sin(t * 2.4) * 0.025;
      interact.fridgeKey.rotation.y = t * 0.8;
      if (interact.fridgeKey.userData.glint) interact.fridgeKey.userData.glint.material.opacity = 0.5 + Math.sin(t * 5) * 0.35;
    }
    // 서랍 애니메이션
    if (drawer.opened && drawer.amt < 1) {
      drawer.amt = Math.min(1, drawer.amt + dt * 2.6);
      const e = 1 - Math.pow(1 - drawer.amt, 3);
      drawer.group.position.z = -8.3 + e * 0.3;
    }
    // 문 / 방충망 애니메이션
    if (door.open && door.openAmt < 1) {
      door.openAmt = Math.min(1, door.openAmt + dt * 1.4);
      const e = 1 - Math.pow(1 - door.openAmt, 3);
      door.panel.position.x = 5.8 - e * 0.76;
    }
    if (door.meshOff && door.meshAmt < 1) {
      door.meshAmt = Math.min(1, door.meshAmt + dt * 1.3);
      const e = 1 - Math.pow(1 - door.meshAmt, 3);
      door.meshPanel.position.x = 5.8 - e * 1.45;
      door.meshMat.opacity = 0.95 * (1 - e * 0.85);
      if (door.meshAmt >= 1) door.meshPanel.visible = false;
    }
    // 나비
    for (const b of butterflies) {
      const s = b.seed;
      b.g.position.x += Math.cos(t * 0.5 + s) * dt * 0.35;
      b.g.position.z += Math.sin(t * 0.4 + s * 1.7) * dt * 0.3;
      b.g.position.y = 0.55 + Math.sin(t * 1.3 + s) * 0.16;
      const f = Math.sin(t * 16 + s) * 0.9;
      b.w1.rotation.y = f; b.w2.rotation.y = -f;
    }
    // 푹신한 표면 스프링(눌림 → 탱글 복원)
    for (const z of softZones) {
      const k = 130, c = 12;
      const steps = Math.max(1, Math.ceil(dt / 0.012));
      const h = Math.min(dt, 0.05) / steps;
      for (let s = 0; s < steps; s++) {
        const acc = -k * (z.p - z.target) - c * z.v;
        z.v += acc * h; z.p += z.v * h;
      }
      if (z.p > 1.5) { z.p = 1.5; z.v = 0; } if (z.p < -0.3) { z.p = -0.3; z.v = 0; }
      for (const m of z.meshes) {
        const kk = Math.max(0, z.p);
        const bs = m.userData.baseScale;
        m.scale.set(bs.x * (1 + 0.05 * kk), bs.y * (1 - 0.30 * kk), bs.z * (1 + 0.05 * kk));
        m.position.y = m.userData.baseY - z.depth * kk;
      }
    }
  }

  // 푹신한 표면 API
  function softAt(x, z, y = null) {
    for (const s of softZones) {
      if (x < s.x1 || x > s.x2 || z < s.z1 || z > s.z2) continue;
      if (y === null || (y >= s.topMin && y <= s.topMax)) return s;
    }
    return null;
  }
  function setSoftTarget(x, z, y, target) {
    const s = softAt(x, z, y);
    if (s) s.target = target;
  }
  function impactSoft(x, z, y, strength = 1) {
    const s = softAt(x, z, y);
    if (s) { s.v += strength; return s; }
    return null;
  }

  // ── 가구·소품 접촉 그림자 (AO) 모음 ──
  contactShadow(-1.05, -0.6, 1.12, 0.58, 0.5, 0.02);      // 커피 테이블
  contactShadow(-0.4, 3.65, 2.05, 0.52, 0.55, 0.02);      // TV 콘솔
  contactShadow(-5.15, 3.25, 0.56, 0.56, 0.5, 0.02);      // 큰 화분
  contactShadow(-4.65, -0.8, 0.46, 0.46, 0.5, 0.02);      // 오토만
  contactShadow(-5.55, -0.8, 0.56, 0.78, 0.5, 0.02);      // 수납장(햄찌)
  contactShadow(-4.5, 0.1, 0.34, 0.34, 0.45, 0.02);       // 스탠드
  contactShadow(2.05, 3.2, 0.55, 0.55, 0.4, 0.02);        // 방석
  contactShadow(3.1, -2.4, 0.72, 0.64, 0.5, 0.02);        // 택배 상자
  contactShadow(7.8, 0.85, 1.74, 0.96, 0.62, 0.022);      // 아일랜드
  contactShadow(5.75, 0.85, 0.34, 0.34, 0.5, 0.02);       // 의자L
  contactShadow(9.87, 0.85, 0.34, 0.34, 0.5, 0.02);       // 의자R
  contactShadow(10.05, -3.58, 0.82, 0.64, 0.55, 0.02);    // 냉장고
  contactShadow(10.62, -0.37, 0.44, 2.92, 0.45, 0.02);    // 조리대
  contactShadow(4.55, 3.62, 0.3, 0.3, 0.4, 0.02);         // 쓰레기통
  contactShadow(-3.55, -8.62, 1.34, 0.54, 0.5, 0.022);    // 책상
  contactShadow(-3.6, -7.5, 0.36, 0.36, 0.45, 0.02);      // 책상 의자
  contactShadow(-5.72, -8.2, 0.44, 0.76, 0.5, 0.02);      // 서랍장
  contactShadow(-1.3, -7.0, 0.44, 2.34, 0.5, 0.022);      // 계단식 책장
  contactShadow(-5.5, -4.6, 0.26, 0.26, 0.4, 0.02);       // 플로어 램프
  contactShadow(2.4, -6.55, 1.34, 0.5, 0.35, 0.02);       // 빨래건조대
  contactShadow(8.55, -4.9, 1.22, 0.5, 0.52, 0.02);       // 수납 벤치
  contactShadow(0.5, -8.45, 0.34, 0.34, 0.45, 0.02);      // 화분 1
  contactShadow(2.3, -8.5, 0.27, 0.27, 0.45, 0.02);       // 화분 2
  contactShadow(9.8, -8.4, 0.32, 0.32, 0.45, 0.02);       // 화분 3
  contactShadow(8.55, -9.15, 0.26, 0.2, 0.4, 0.507);      // 구구 (창턱)

  return {
    T, colliders, interact, npcs, knockables, door, drawer, update, dynamicMeshes,
    softZones, softAt, setSoftTarget, impactSoft,
    lights: { hemi, amb, sun },
    gardenPoint: new THREE.Vector3(5.8, 0.6, -15.6),
    spawn: { x: 1.35, z: 2.45, yaw: 0.5 }
  };
}
