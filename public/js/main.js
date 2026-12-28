// 치즈의 대탈출: 오늘은 꼭 바깥세상으로! — 1인칭 고양이 3D 어드벤처 메인 엔진
import * as THREE from '/vendor/three/build/three.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildWorld } from './world.js';
import * as M from './models.js';
import { furTime } from './fur.js';
import { CatAudio } from './audio.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const raf = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 20)));

// ─────────────────────────────────────────────
// 상수 (고양이 스케일)
// ─────────────────────────────────────────────
const EYE = 0.35;
const BODY_H = 0.55;
const STEP = 0.22;
const GRAV = 13.5;
const JUMP_V = 4.8;
const WALK = 2.55;
const RUN = 4.35;
const PR = 0.2;          // 고양이 반지름
const FIXED = 1 / 60;

const isTouch = (navigator.maxTouchPoints > 0) || ('ontouchstart' in window) || window.matchMedia('(pointer: coarse)').matches || /[?&]touch=1/.test(location.search);
if (isTouch) document.body.classList.add('touch');

const audio = new CatAudio();

// ─────────────────────────────────────────────
// 상태
// ─────────────────────────────────────────────
const S = {
  mode: 'title',
  elapsed: 0, finishTime: 0,
  hearts: 3, detections: 0, knocks: 0,
  hasDrawerKey: false, drawerOpened: false, hasPin: false, hasBalconyKey: false,
  meshOff: false, doorOpen: false, escaped: false,
  hidden: null, hideReturn: null,
  thirdPerson: false, muted: false,
  stamina: 100, sprinting: false, sprintToggle: false,
  yaw: 0.45, pitch: -0.05, tYaw: 0.45, tPitch: -0.05,
  strafeX: 0, lean: 0, turnRoll: 0,
  invuln: 0, landDip: 0, bobPhase: 0, caughtFlash: 0,
  squishP: 0, squishV: 0, chaseSfxT: 0,
  prompt: null, dialog: null, dialogT: 0, obj: null,
  pending: [], cutT: 0, punchCd: 0, finishSent: false,
  runId: null, locked: false
};

const player = { x: 1.35, y: 0, z: 2.45, vx: 0, vz: 0, vy: 0, onGround: true, coyote: 0, jumpBuf: 0, dist: 0 };
const SPAWN = { x: 1.35, z: 2.45, yaw: 0.5 };
const keys = Object.create(null);
const joy = { active: false, id: null, x: 0, y: 0 };
let isDragging = false, lastMouse = null, lookPointer = null, lastLook = null;

// ─────────────────────────────────────────────
// 마우스 시점 잠금 (Pointer Lock)
//   클릭 → 즉시 잠금 · 잠금 중엔 버튼 없이 movementX/Y로 시점 회전 · ESC 후 재잠금 칩
//   iframe/제한 환경 등에서 pointerlockerror가 나면 조용히 드래그 시점 폴백
// ─────────────────────────────────────────────
const LOCK_SPIKE = 120;      // 브라우저 버그로 튀는 movementX/Y 클램프(px)
const LOOK_SENS = 0.0022;    // 1px 당 시점 회전량(rad)
let lockErrorCount = 0;      // 연속 실패 횟수 (3회 연속이면 잠금 불가 환경으로 보고 폴백)
let lockUnsupported = false;

function isPointerLocked() {
  const c = $('c');
  return !!c && document.pointerLockElement === c;
}

function updateLockChip() {
  const chip = $('lockChip'); if (!chip) return;
  const show = S.mode === 'playing' && !isTouch && !S.dialog && !lockUnsupported && !isPointerLocked();
  chip.classList.toggle('hidden', !show);
}

function releasePointerLock() {
  if (document.pointerLockElement) {
    try { document.exitPointerLock && document.exitPointerLock(); } catch (e) {}
  }
}

function requestMouseLock() {
  const canvas = $('c');
  if (!canvas || isTouch || S.mode !== 'playing' || lockUnsupported) { updateLockChip(); return; }
  if (document.pointerLockElement === canvas) return;
  try {
    const ret = canvas.requestPointerLock();
    if (ret && typeof ret.catch === 'function') ret.catch(() => { /* pointerlockerror 이벤트에서 처리 */ });
  } catch (e) {
    onPointerLockError();
  }
}

function onPointerLockChange() {
  const locked = isPointerLocked();
  S.locked = locked;
  if (locked) { lockErrorCount = 0; isDragging = false; lastMouse = null; }
  updateLockChip();
}

function onPointerLockError() {
  S.locked = false;
  lockErrorCount++;
  // ESC 직후 재요청 쿨다운처럼 한두 번은 재시도 여지를 두고, 3회 연속 실패면 iframe 등 잠금 불가 환경으로 보고 드래그 폴백으로 조용히 전환
  if (lockErrorCount >= 3) lockUnsupported = true;
  updateLockChip();
}

let renderer, scene, camera, world, paws, catModel, guide, guideRing, guideArrow, clock;
let butlers = [];
let petalGroup = null, petals = [];
let cutCurve = null;
let forceSent = 0;
let IS_SOFTWARE_GL = false;
let shadowFrame = 0;
let buttStepDist = { mom: 0, dad: 0 };

// ─────────────────────────────────────────────
// 부팅
// ─────────────────────────────────────────────
boot().catch(err => {
  console.error('boot failed', err);
  const lt = $('loadText'); if (lt) lt.textContent = '앗… 시작에 실패했어요: ' + (err && err.message);
});

function setLoad(p, text) {
  const f = $('loadBarFill'); if (f) f.style.width = p + '%';
  if (text) { const t = $('loadText'); if (t) t.textContent = text; }
}

async function boot() {
  setLoad(12, '골든아워 햇살 준비 중…');
  await raf();

  const canvas = $('c');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouch ? 1.25 : 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  // 소프트웨어 WebGL(SwiftShader) 여부 감지 → 그림자 해상도/갱신 주기 적응
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rs = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '';
    IS_SOFTWARE_GL = /swiftshader|llvmpipe|software|basic render/i.test(String(rs));
  } catch (e) { IS_SOFTWARE_GL = false; }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); window.__CAT_CTX_LOST = true; console.warn('WebGL context lost'); });

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xffd9a0);
  // 프로시저럴 환경맵 (유리·세라믹·금속 반사)
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new RoomEnvironment();
    const envRT = pmrem.fromScene(envScene, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.38;
    pmrem.dispose();
  } catch (e) { console.warn('env map skip', e && e.message); }
  camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.025, 200);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  clock = new THREE.Clock();

  setLoad(35, '집 안 가구 배치 중… 🛋️');
  await raf();
  world = buildWorld(scene);

  setLoad(68, '고양이 앞발 단장 중… 🐾');
  await raf();
  paws = M.buildPaws(world.T);
  paws.group.visible = false;
  camera.add(paws.group);

  catModel = M.buildCat(world.T);
  catModel.group.visible = false;
  M.enableFurShadow(catModel.group, true);
  scene.add(catModel.group);

  // 집사 2명
  butlers = [
    makeButler('mom', '엄마 집사', [[-3.2, 2.9], [0.6, 2.9], [3.3, 2.2], [4.05, 1.6], [5.4, 2.6], [8.6, 2.7]], 5, -1, 1.12, 1.3),
    makeButler('dad', '아빠 집사', [[-3.7, -6.2], [-3.7, -4.8], [-2.1, -2.85], [0.6, -2.85], [4.05, 1.5], [5.4, -1.5], [5.2, -4.7], [5.4, -7.5], [8.3, -6.5]], 0, 1, 1.22, 1.5)
  ];

  // 목표 가이드 링 + 화살표
  guide = new THREE.Group();
  guideRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.032, 6, 26), new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.9, depthTest: false }));
  guideRing.rotation.x = -Math.PI / 2; guideRing.renderOrder = 15; guide.add(guideRing);
  guideArrow = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 10), new THREE.MeshBasicMaterial({ color: 0xffc83d, depthTest: false, transparent: true, opacity: 0.95 }));
  guideArrow.rotation.x = Math.PI; guideArrow.renderOrder = 15; guide.add(guideArrow);
  guide.visible = false;
  scene.add(guide);

  // 태양 그림자 해상도 (실기기 2048 / 소프트웨어 GL 1024)
  const sunLight = world.lights.sun;
  const smSize = IS_SOFTWARE_GL ? 1024 : 2048;
  sunLight.shadow.mapSize.set(smSize, smSize);
  if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
  renderer.shadowMap.autoUpdate = !IS_SOFTWARE_GL;
  renderer.shadowMap.needsUpdate = true;

  // 입력 세팅
  setupInput();
  setupUI();
  animateTitleCamera(0);
  camera.fov = 62; camera.updateProjectionMatrix();

  // 첫 프레임 렌더
  await raf();
  renderer.render(scene, camera);
  setLoad(100, '준비 완료! 🐾');
  await raf();
  $('loadScreen').classList.add('hidden');
  clock.start();
  requestAnimationFrame(loop);

  // 타이틀 최고 기록 로드
  loadBoard().then(j => {
    const el = $('titleBest');
    if (!el) return;
    if (j && j.entries && j.entries.length) {
      const e = j.entries[0];
      el.textContent = `🏆 최고 기록: ${e.nickname} · ${e.clearTime}초 · ${e.grade}등급`;
    } else {
      el.textContent = '🏆 아직 기록이 없어요 — 첫 탈출 고양이가 되어 보세요!';
    }
  });

  window.__CAT_READY = true;
}

// ─────────────────────────────────────────────
// 집사 객체
// ─────────────────────────────────────────────
function makeButler(kind, name, path, pi, dir, speed, chaseSpeed) {
  const model = M.buildButler(kind);
  scene.add(model.group);
  const b = {
    id: kind, name, model, path, pi, dir, speed, chaseSpeed,
    x: path[pi][0], z: path[pi][1], yaw: 0,
    state: 'patrol', wait: 0.6, pause: kind === 'mom' ? 1.6 : 1.2,
    inv: null, invT: 0, invDone: false, lastSeen: null, lostT: 0, moveAmt: 0,
    sight: 4.9, fovHalf: 0.62, seed: kind === 'mom' ? 1.3 : 4.1
  };
  model.group.position.set(b.x, 0, b.z);
  model.group.rotation.y = 0;
  return b;
}

// ─────────────────────────────────────────────
// 입력
// ─────────────────────────────────────────────
function queueJump() {
  if (S.mode !== 'playing') return;
  if (S.hidden) { exitHide(); return; }
  player.jumpBuf = 0.14;
}

function setupInput() {
  window.addEventListener('keydown', e => {
    if (e.target && e.target.tagName === 'INPUT') return;
    const c = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c)) e.preventDefault();
    if (keys[c]) return; // auto-repeat 무시
    keys[c] = true;
    if (c === 'Space' && S.mode === 'playing') queueJump();
    if (c === 'KeyE' && S.mode === 'playing') doAction();
    if (c === 'KeyV' && S.mode === 'playing') toggleThirdPerson();
    if (c === 'KeyM') { S.muted = audio.toggleMute(); toast(S.muted ? '🔇 소리 꺼짐' : '🔊 소리 켜짐', 1.3); }
    if (c === 'Enter' && S.mode === 'title') startGame();
    if (c === 'Escape') { hideDialog(); }
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  const canvas = $('c');

  // 캔버스 클릭 → 즉시 Pointer Lock (이미 잠겨 있으면 click 이벤트는 무시)
  canvas.addEventListener('click', () => {
    if (S.mode === 'playing' && !isTouch && !isPointerLocked()) requestMouseLock();
  });
  document.addEventListener('pointerlockchange', onPointerLockChange);
  document.addEventListener('pointerlockerror', onPointerLockError);

  // "클릭해서 마우스 시점 다시 잠그기" 칩 → 한 번 클릭으로 즉시 재잠금
  const lockChip = $('lockChip');
  if (lockChip) lockChip.addEventListener('click', e => {
    e.preventDefault(); e.stopPropagation();
    if (lockUnsupported) { lockUnsupported = false; lockErrorCount = 0; }
    requestMouseLock();
  });

  // 마우스 시점 회전: 잠금 중엔 버튼 없이 movementX/Y · 거부/드래그 폴백은 버튼 누른 채 드래그
  document.addEventListener('mousemove', e => {
    if (S.mode !== 'playing') return;
    if (isPointerLocked()) {
      const mx = clamp(e.movementX || 0, -LOCK_SPIKE, LOCK_SPIKE);
      const my = clamp(e.movementY || 0, -LOCK_SPIKE, LOCK_SPIKE);
      S.tYaw -= mx * LOOK_SENS;
      S.tPitch = clamp(S.tPitch - my * LOOK_SENS, -1.05, 0.85);
    } else if (isDragging && lastMouse) {
      const dx = clamp(e.clientX - lastMouse[0], -LOCK_SPIKE, LOCK_SPIKE);
      const dy = clamp(e.clientY - lastMouse[1], -LOCK_SPIKE, LOCK_SPIKE);
      lastMouse = [e.clientX, e.clientY];
      S.tYaw -= dx * LOOK_SENS;
      S.tPitch = clamp(S.tPitch - dy * LOOK_SENS, -1.05, 0.85);
    }
  });
  canvas.addEventListener('mousedown', e => {
    if (isTouch || S.mode !== 'playing') return;
    // 잠금 상태의 좌클릭 = 냥펀치(E와 동일) — UI/모달 위 클릭 제외
    if (isPointerLocked()) {
      if (e.button === 0 && !S.dialog && e.target === canvas) { e.preventDefault(); doAction(); }
      return;
    }
    // 드래그 폴백 준비 (잠금에 성공하면 pointerlockchange에서 해제)
    if (e.button === 0) { isDragging = true; lastMouse = [e.clientX, e.clientY]; }
  });
  window.addEventListener('mouseup', () => { isDragging = false; lastMouse = null; });

  // 터치: 화면 드래그로 시점 회전 (컨트롤 영역 제외)
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || S.mode !== 'playing') return;
    if (lookPointer !== null) return;
    lookPointer = e.pointerId; lastLook = [e.clientX, e.clientY];
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== lookPointer || !lastLook) return;
    const dx = e.clientX - lastLook[0], dy = e.clientY - lastLook[1];
    lastLook = [e.clientX, e.clientY];
    S.tYaw -= dx * 0.0042;
    S.tPitch = clamp(S.tPitch - dy * 0.0042, -1.05, 0.85);
  });
  const endLook = e => { if (e.pointerId === lookPointer) { lookPointer = null; lastLook = null; } };
  canvas.addEventListener('pointerup', endLook);
  canvas.addEventListener('pointercancel', endLook);

  // 모바일 조이스틱
  const joyEl = $('joy'), knob = $('joyKnob');
  const setJoy = (e) => {
    const r = joyEl.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const maxR = r.width * 0.36;
    const d = Math.hypot(dx, dy);
    if (d > maxR) { dx = dx / d * maxR; dy = dy / d * maxR; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    joy.x = dx / maxR; joy.y = dy / maxR;
  };
  joyEl.addEventListener('pointerdown', e => {
    e.preventDefault(); joy.active = true; joy.id = e.pointerId;
    try { joyEl.setPointerCapture(e.pointerId); } catch (err) {}
    setJoy(e);
  });
  joyEl.addEventListener('pointermove', e => { if (joy.active && e.pointerId === joy.id) { e.preventDefault(); setJoy(e); } });
  const endJoy = e => {
    if (e.pointerId !== joy.id) return;
    joy.active = false; joy.id = null; joy.x = 0; joy.y = 0; knob.style.transform = 'translate(0px,0px)';
  };
  joyEl.addEventListener('pointerup', endJoy);
  joyEl.addEventListener('pointercancel', endJoy);

  const bindBtn = (el, down, up) => {
    el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); down && down(); });
    if (up) { el.addEventListener('pointerup', e => { e.preventDefault(); up(); }); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up); }
  };
  bindBtn($('btnJump'), () => { if (S.mode === 'playing') queueJump(); });
  bindBtn($('btnAct'), () => { if (S.mode === 'playing') doAction(); });
  bindBtn($('btnRun'), () => {
    S.sprintToggle = !S.sprintToggle;
    $('btnRun').classList.toggle('on', S.sprintToggle);
  });

  window.addEventListener('resize', onResize);
  onResize();
}
function onResize() {
  if (!renderer) return;
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}

// ─────────────────────────────────────────────
// UI 버튼
// ─────────────────────────────────────────────
function setupUI() {
  $('btnStart').addEventListener('click', () => startGame());
  $('btnBoard').addEventListener('click', () => openBoard());
  $('btnBoardClose').addEventListener('click', () => { $('board').classList.add('hidden'); audio.ui(); });
  $('btnBoardRefresh').addEventListener('click', () => renderBoard());
  $('btnRetry').addEventListener('click', () => location.reload());
  $('btnGoRetry').addEventListener('click', () => location.reload());
  $('btnClearBoard').addEventListener('click', () => openBoard());
  $('btnSubmit').addEventListener('click', () => submitScore(true));
  $('nickInput').addEventListener('keydown', e => { if (e.key === 'Enter') submitScore(true); });
  if (isTouch) {
    const keysEl = document.querySelector('.keys');
    if (keysEl) keysEl.innerHTML = '<div>🕹 왼쪽 조이스틱 이동</div><div>⬆️ 점프</div><div>🐾 냥펀치·대화·줍기</div><div>💨 달리기 토글</div><div>👉 화면 드래그 시점</div>';
  }
  $('nickInput').value = localStorage.getItem('cat_escape_nick') || '치즈';
}

// ─────────────────────────────────────────────
// 게임 시작 / 리셋
// ─────────────────────────────────────────────
function startGame() {
  if (S.mode !== 'title') return;
  audio.ensure(); audio.ui(); audio.meow(1.05, 0.2);
  audio.startAmbience();
  $('title').classList.add('hidden');
  $('hud').classList.remove('hidden');
  if (isTouch) $('mobile').classList.remove('hidden');
  S.mode = 'playing';
  S.elapsed = 0;
  resetPlayer();
  paws.group.visible = !S.thirdPerson;
  updateObjective(true);
  toast('🐾 집사 몰래! 먼저 거실 소파 밑을 뒤져 보자!', 3.4);
  updatePromptUI(true);
  // "모험 시작" 사용자 제스처 안에서 바로 마우스 시점 잠금 시도
  if (!isTouch) requestMouseLock();
  updateLockChip();
}

function resetPlayer() {
  player.x = SPAWN.x; player.z = SPAWN.z; player.y = 0;
  player.vx = player.vz = player.vy = 0; player.onGround = true; player.coyote = 0; player.jumpBuf = 0;
  S.yaw = S.tYaw = SPAWN.yaw; S.pitch = S.tPitch = -0.05;
  S.hidden = null; S.hideReturn = null; S.squishP = 0; S.squishV = 0; S.strafeX = 0; S.lean = 0; S.turnRoll = 0;
  camera.rotation.order = 'YXZ';
}

function respawnPlayer() {
  player.x = SPAWN.x; player.z = SPAWN.z; player.y = 0;
  player.vx = player.vz = player.vy = 0; player.onGround = true;
  S.yaw = S.tYaw = SPAWN.yaw; S.pitch = S.tPitch = -0.05;
  S.squishP = 0; S.squishV = 0; S.strafeX = 0; S.lean = 0; S.turnRoll = 0;
  S.hidden = null; S.hideReturn = null;
  S.invuln = 2.6;
  if (S.thirdPerson) toggleThirdPerson(true);
  camera.rotation.order = 'YXZ';
}

function toggleThirdPerson(forceFirst = false) {
  S.thirdPerson = forceFirst ? false : !S.thirdPerson;
  if (S.thirdPerson) {
    releasePointerLock();
    paws.group.visible = false;
    catModel.group.visible = true;
    toast('🐈 3인칭 시점 (V로 다시 1인칭)', 1.8);
  } else {
    paws.group.visible = true;
    catModel.group.visible = false;
    camera.fov = 72; camera.updateProjectionMatrix();
    camera.rotation.order = 'YXZ';
  }
}

// ─────────────────────────────────────────────
// 월드 물리 (고양이)
// ─────────────────────────────────────────────
function overlapXZ(c, x, z, r) {
  return x + r > c.min[0] && x - r < c.max[0] && z + r > c.min[2] && z - r < c.max[2];
}

function findSupport(x, z, r, maxTop) {
  let g = 0;
  for (const c of world.colliders) {
    if (!c.enabled) continue;
    if (c.max[1] > maxTop || c.max[1] <= g) continue;
    if (overlapXZ(c, x, z, r)) g = c.max[1];
  }
  return g;
}

function moveAxis(ax, delta) {
  if (delta === 0) return;
  if (ax === 'x') player.x += delta; else player.z += delta;
  for (const c of world.colliders) {
    if (!c.enabled) continue;
    if (c.max[1] <= player.y + STEP) continue;      // 밟고 올라갈 수 있는 낮은 턱
    if (c.min[1] >= player.y + BODY_H) continue;     // 머리 위 (책상 밑 통과)
    if (!overlapXZ(c, player.x, player.z, PR)) continue;
    if (ax === 'x') {
      if (delta > 0) player.x = c.min[0] - PR - 0.001; else player.x = c.max[0] + PR + 0.001;
      player.vx = 0;
    } else {
      if (delta > 0) player.z = c.min[2] - PR - 0.001; else player.z = c.max[2] + PR + 0.001;
      player.vz = 0;
    }
  }
}

function updatePlayer(dt) {
  const p = player;
  if (S.hidden) {
    // 숨은 동안 제자리
    p.vx = p.vz = 0; p.vy = 0;
    return;
  }
  // 입력 방향
  let ix = 0, iz = 0;
  if (keys['KeyW'] || keys['ArrowUp']) iz += 1;
  if (keys['KeyS'] || keys['ArrowDown']) iz -= 1;
  if (keys['KeyA'] || keys['ArrowLeft']) ix -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) ix += 1;
  if (joy.active) { ix += joy.x; iz -= joy.y; }
  const mag = Math.hypot(ix, iz);
  if (mag > 1) { ix /= mag; iz /= mag; }
  const moving = mag > 0.12;
  S.strafeX = moving ? ix : 0;

  const fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw);
  const rx = Math.cos(S.yaw), rz = -Math.sin(S.yaw);
  let wx = rx * ix + fx * iz, wz = rz * ix + fz * iz;
  const wm = Math.hypot(wx, wz);
  if (wm > 1) { wx /= wm; wz /= wm; }

  // 달리기 & 스태미나
  const wantSprint = (keys['ShiftLeft'] || keys['ShiftRight'] || S.sprintToggle) && moving && wm > 0.3;
  if (wantSprint && S.stamina > 1) {
    S.sprinting = true;
    S.stamina = Math.max(0, S.stamina - dt * 24);
  } else {
    S.sprinting = false;
    S.stamina = Math.min(100, S.stamina + dt * (moving ? 11 : 20));
  }
  const maxSpeed = S.sprinting ? RUN : WALK;
  const tvx = wx * maxSpeed, tvz = wz * maxSpeed;
  const rate = p.onGround ? (moving ? 13 : 16) : 4.5;
  p.vx += (tvx - p.vx) * Math.min(1, rate * dt);
  p.vz += (tvz - p.vz) * Math.min(1, rate * dt);

  // 점프 (버퍼 + 코요테 타임)
  if (p.jumpBuf > 0) p.jumpBuf -= dt;
  if (p.coyote > 0) p.coyote -= dt;
  if (p.jumpBuf > 0 && (p.onGround || p.coyote > 0)) {
    p.vy = JUMP_V; p.onGround = false; p.coyote = 0; p.jumpBuf = 0;
    S.squishV -= 0.55; // 도약 스트레치 (카메라 살짝 솟구침)
    audio.jump();
  }

  // 수평 이동 + 충돌
  moveAxis('x', p.vx * dt);
  moveAxis('z', p.vz * dt);
  // 세계 경계 (정원 포함)
  p.x = clamp(p.x, -7.4, 16.4);
  p.z = clamp(p.z, -18.0, 3.75);

  // 수직
  const prevY = p.y;
  p.vy -= GRAV * dt;
  p.y += p.vy * dt;
  if (p.vy <= 0) {
    const sup = findSupport(p.x, p.z, PR * 0.86, prevY + STEP);
    if (p.y <= sup + 0.0005) {
      const fall = prevY - sup;
      const fallSpeed = -p.vy;
      if (!p.onGround) {
        const surf = surfaceAt(p.x, p.z, sup);
        const softZ = world.softAt(p.x, p.z, sup);
        if (fall > 0.3) {
          // 푹신한 표면은 더 깊고 탱글하게, 단단한 바닥은 가볍게 가라앉았다가 스프링 복원
          S.squishV += clamp(fallSpeed * 0.52, 0.45, 2.6) * (softZ ? 1.8 : 1.0);
          if (softZ) world.impactSoft(p.x, p.z, sup, clamp(fallSpeed * 0.85, 0.6, 4.2));
          audio.land(surf);
        } else if (fall > 0.07) {
          audio.footstep(false, surf);
          if (softZ) world.impactSoft(p.x, p.z, sup, 0.18);
        }
      }
      p.y = sup; p.vy = 0; p.onGround = true;
    } else p.onGround = false;
  } else {
    // 점프 중 아랫면에 머리 부딪힘 (테이블 위로 통과 방지)
    for (const c of world.colliders) {
      if (!c.enabled) continue;
      if (c.min[1] > prevY + BODY_H && c.min[1] < p.y + BODY_H && overlapXZ(c, p.x, p.z, PR * 0.8)) {
        p.y = c.min[1] - BODY_H; p.vy = 0;
      }
    }
    p.onGround = false;
  }
  if (p.onGround) p.coyote = 0.12;

  // 발소리 & 밥
  const sp = Math.hypot(p.vx, p.vz);
  if (p.onGround && sp > 0.4) {
    p.dist += sp * dt;
    S.bobPhase += dt * sp * 2.4;
    const stride = S.sprinting ? 0.78 : 0.56;
    if (p.dist >= stride) {
      p.dist = 0;
      const surf = surfaceAt(p.x, p.z, p.y);
      audio.footstep(S.sprinting, surf);
      const z = world.softAt(p.x, p.z, p.y);
      if (z) world.impactSoft(p.x, p.z, p.y, S.sprinting ? 0.26 : 0.16);
    }
  }
  if (S.sprinting && Math.random() < dt * 8) S.bobPhase += 0.2;
}

function surfaceAt(x, z, y = null) {
  if (y !== null) { const sz = world.softAt(x, z, y); if (sz) return sz.kind; }
  if (x > 4 && x < 11 && z > -4 && z < 4) return 'tile';
  if (x > -1 && x < 11 && z > -9 && z < -4) return 'stone';
  return 'wood';
}

// ─────────────────────────────────────────────
// 상호작용 찾기
// ─────────────────────────────────────────────
const NPC_RANGE = 1.55;
function findBestInteract() {
  if (S.hidden) return { kind: 'exit', label: '밖으로 나오기', d: 0 };
  let best = null;
  const px = player.x, pz = player.z, py = player.y;
  const consider = (kind, label, cx, cz, r, cy = null) => {
    const d = Math.hypot(px - cx, pz - cz);
    if (d > r) return;
    if (cy !== null && Math.abs((py + 0.5) - (cy + 0.1)) > 0.82) return;
    const score = d / r;
    if (!best || score < best.d) best = { kind, label, d: score };
  };
  // NPC
  for (const n of world.npcs) {
    let r = NPC_RANGE;
    if (n.id === 'fish') r = 1.45;
    if (n.id === 'pigeon') r = 1.5;
    consider('npc', `${n.name}에게 말 걸기`, n.pos.x, n.pos.z, r, n.pos.y);
    if (best && best.kind === 'npc' && best.label.startsWith(n.name)) best.npc = n;
  }
  // 소파
  const P = world.interact.points;
  consider('sofa', S.hasDrawerKey ? '소파 밑에 숨기' : '소파 밑 뒤지기', P.sofa.pos.x, P.sofa.pos.z, P.sofa.r, -0.4);
  if (S.hasDrawerKey) consider('hide', '소파 밑에 숨기', P.sofaHide.pos.x, P.sofaHide.pos.z, P.sofaHide.r, -0.4);
  // 서랍
  if (!S.drawerOpened) consider('drawer', '서랍 열기', P.drawer.pos.x, P.drawer.pos.z, P.drawer.r, -0.1);
  // 냉장고 위 열쇠
  if (!S.hasBalconyKey) {
    const d3 = Math.hypot(px - P.fridgeKey.pos.x, (py + 0.3) - P.fridgeKey.pos.y, pz - P.fridgeKey.pos.z);
    if (d3 < 1.15) { const sc = d3 / 1.15 * 0.5; if (!best || sc < best.d) best = { kind: 'fridgeKey', label: '베란다 열쇠 줍기', d: sc }; }
  }
  // 베란다 문
  if (!S.doorOpen) consider('door', '베란다 문 열기', P.door.pos.x, P.door.pos.z, P.door.r, 0.2);
  // 숨기 스팟
  consider('hide', '택배 상자에 숨기', P.box.pos.x, P.box.pos.z, P.box.r, -0.3);
  consider('hide', '커튼 뒤에 숨기', P.curtain.pos.x, P.curtain.pos.z, P.curtain.r, -0.4);
  if (best) delete best.d;
  return best;
}

function currentObjective() {
  if (!S.hasDrawerKey) return { step: 1, title: '거실 소파 밑을 뒤져 서랍 열쇠 찾기', hint: '멍뭉이 알려 준 소파 앞에서 E! 숨는 곳으로도 쓰인다.', tx: -1.7, tz: 2.62, ty: 0.02, arrow: 0.95 };
  if (!S.drawerOpened) return { step: 2, title: '서재 책상 서랍을 열어 방충망 해제핀 꺼내기', hint: '거실 위쪽 아치문 너머 서재! 책상 앞에서 E.', tx: -2.875, tz: -7.75, ty: 0.02, arrow: 0.95 };
  if (!S.hasBalconyKey) return { step: 3, title: '부엌 냉장고 위의 베란다 열쇠 줍기', hint: '의자 → 식탁 → 조리대 → 냉장고! 몽실이가 힌트를 줄 거야.', tx: 10.05, tz: -3.55, ty: 1.65, arrow: 0.85 };
  return { step: 4, title: '베란다 미닫이문 열고 바깥 정원으로 탈출!', hint: '방충망 해제핀 + 베란다 열쇠로 문 앞에서 E!', tx: 5.8, tz: -8.35, ty: 0.02, arrow: 0.95 };
}

function updateObjective(force = false) {
  const o = currentObjective();
  const key = o.step + '|' + o.title;
  if (!force && S.obj && S.obj.key === key) return;
  S.obj = { ...o, key };
  $('objStep').textContent = `목표 ${o.step} / 4`;
  $('objTitle').textContent = o.title;
  $('objHint').textContent = o.hint;
  // 인벤토리 칩
  const inv = $('inv'); inv.innerHTML = '';
  const chips = [];
  if (S.hasDrawerKey) chips.push('🔑 서랍 열쇠');
  if (S.hasPin) chips.push('📌 방충망 해제핀');
  if (S.hasBalconyKey) chips.push('🔑 베란다 열쇠');
  for (const c of chips) { const s = document.createElement('span'); s.className = 'chip'; s.textContent = c; inv.appendChild(s); }
  // 가이드 위치
  guide.position.set(o.tx, o.ty, o.tz);
  guideArrow.position.set(0, o.arrow - 0.6, 0);
}

const NPC_LINES = {
  puppy: () => {
    if (!S.hasDrawerKey) return '멍! 치즈야, 소파 밑에서 뭔가 반짝였어! 소파 앞에서 E를 눌러 뒤져 봐! 🦴';
    if (!S.drawerOpened) return '서재 책상 서랍이 잠겨 있대. 방금 찾은 열쇠로 열어 봐! 서재는 위쪽 아치문 너머야!';
    if (!S.hasBalconyKey) return '냉장고 위에 베란다 열쇠가 숨겨져 있다고 들었어! 의자→식탁→조리대→냉장고 순서야!';
    return '오늘도 꼭 탈출하자! 난 여기서 응원할게! 멍멍! 🐾';
  },
  teddy: () => {
    if (!S.drawerOpened) return '안녕 치즈! 책상 서랍은 잠겨 있어. 열쇠는 거실 소파 밑에 떨어졌다고 들었어.';
    if (!S.hasBalconyKey) return '서랍에서 해제핀을 챙겼지? 이제 부엌으로 가! 냉장고 위에 베란다 열쇠가 있어.';
    return '해제핀도 열쇠도 다 모았네! 베란다 미닫이문 앞에서 E를 눌러!';
  },
  fish: () => {
    if (!S.hasBalconyKey) return '보글보글… 치즈야! 냉장고 위에 베란다 열쇠가 숨어 있어! 의자에 올라가 → 식탁 → 조리대 → 냉장고 순서로 점프해! 물 밖은 무서워서 난 못 가겠지롱~';
    return '열쇠를 찾았구나! 이제 베란다 미닫이문으로 슝~ 나는 물속에서 응원할게! 보글보글!';
  },
  hamster: () => {
    if (!S.hasDrawerKey) return '치즈야! 집사가 쳐다보면 소파 밑이나 택배 상자, 커튼 뒤에 숨는 거야! 그리고 머그컵을 냥펀치로 떨어뜨리면 집사가 그쪽을 보러 가! 그 틈에 슝~';
    return '쳇바퀴처럼 빠릿빠릿! 집사 시야(빨간 부채꼴)를 피해서 움직여! 냥펀치로 물건 떨어뜨려 유인하는 것도 잊지 마!';
  },
  pigeon: () => {
    if (!S.hasPin && !S.hasBalconyKey) return '구구! 베란다 문은 방충망이랑 자물쇠로 막혀 있어! 해제핀은 서재 책상 서랍, 베란다 열쇠는 부엌 냉장고 위! 구구!';
    if (!S.hasPin) return '해제핀은 서재 책상 서랍에 있어! 구구!';
    if (!S.hasBalconyKey) return '베란다 열쇠는 부엌 냉장고 위! 의자→식탁→조리대→냉장고! 구구!';
    return '둘 다 모았네! 문 앞에서 E를 눌러 방충망을 풀고 문을 열어! 바깥은 햇살이 최고야~ 구구!';
  }
};

function talkTo(npc) {
  const line = NPC_LINES[npc.id] ? NPC_LINES[npc.id]() : '야옹?';
  S.dialog = { npc: npc.name, emoji: npc.emoji, color: npc.color, text: line, x: npc.pos.x, z: npc.pos.z };
  S.dialogT = 5.5;
  $('dAvatar').textContent = npc.emoji;
  $('dAvatar').style.background = '#ffe7c4';
  $('dName').textContent = npc.name;
  $('dName').style.color = npc.color || '#d9601e';
  $('dText').textContent = line;
  $('dialog').classList.remove('hidden');
  releasePointerLock(); updateLockChip();
  audio.meow(0.95 + Math.random() * 0.25, 0.18);
  audio.blip(npc.id === 'pigeon' ? 1.5 : npc.id === 'fish' ? 0.8 : 1.1);
  if (npc.id === 'pigeon') setTimeout(() => { if (S.mode === 'playing') audio.bird(); }, 350);
  updatePromptUI(true);
}

function hideDialog() {
  if (!S.dialog) return;
  S.dialog = null;
  $('dialog').classList.add('hidden');
  updatePromptUI(true);
  updateLockChip();
}

function toast(msg, dur = 2.8) {
  const wrap = $('toastWrap'); if (!wrap) return;
  while (wrap.children.length >= 3) wrap.removeChild(wrap.firstChild);
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg;
  wrap.appendChild(d);
  setTimeout(() => { d.classList.add('out'); }, dur * 1000);
  setTimeout(() => { if (d.parentNode) d.parentNode.removeChild(d); }, dur * 1000 + 420);
}

function butlerSay(b, text) {
  $('butlerName').textContent = b.name + ':';
  $('butlerText').textContent = text;
  const el = $('butlerSay'); el.classList.remove('hidden');
  clearTimeout(butlerSay._t);
  butlerSay._t = setTimeout(() => el.classList.add('hidden'), 2800);
}

function after(t, fn) { S.pending.push({ t, fn }); }

// ─────────────────────────────────────────────
// 행동 (E)
// ─────────────────────────────────────────────
function doAction() {
  if (S.mode !== 'playing') return;
  if (S.hidden) { exitHide(); return; }
  if (S.dialog) {
    // 대화 중 E → 닫기
    hideDialog();
    return;
  }
  const it = findBestInteract();
  if (!it) { punch(); return; }
  switch (it.kind) {
    case 'npc': {
      const npc = it.npc || world.npcs.find(n => it.label.startsWith(n.name));
      if (npc) talkTo(npc);
      break;
    }
    case 'sofa': {
      if (!S.hasDrawerKey) {
        S.hasDrawerKey = true; S.pickupAnim = 0.5;
        world.interact.sofaKey.visible = false;
        audio.meow(1.15, 0.2); audio.pickup();
        toast('🔑 서랍 열쇠를 찾았다! 서재 책상 서랍을 열어 보자!', 3.4);
        updateObjective(true);
      } else {
        hideAt('sofa');
      }
      break;
    }
    case 'drawer': {
      if (!S.hasDrawerKey) {
        audio.denied();
        toast('🔒 서랍이 잠겨 있다… 열쇠가 필요해!', 2.4);
        break;
      }
      if (S.drawerOpened) break;
      S.drawerOpened = true;
      world.drawer.opened = true;
      audio.unlock();
      world.interact.pin.visible = true;
      toast('🗄️ 서랍이 스르륵 열렸다!', 1.8);
      after(0.65, () => {
        S.hasPin = true;
        world.interact.pin.visible = false;
        audio.pickup();
        toast('📌 방충망 해제핀 획득! 이제 부엌 냉장고 위 열쇠를 찾자!', 3.4);
        updateObjective(true);
        updatePromptUI(true);
      });
      break;
    }
    case 'fridgeKey': {
      S.hasBalconyKey = true;
      world.interact.fridgeKey.visible = false;
      audio.pickup();
      toast('🔑 베란다 열쇠 획득! 베란다 미닫이문 앞으로 가자!', 3.2);
      updateObjective(true);
      break;
    }
    case 'door': {
      if (!S.meshOff && !S.hasPin) {
        audio.denied();
        toast('🕸 방충망이 막고 있다! 서재 책상 서랍의 해제핀이 필요해.', 2.8);
        break;
      }
      if (!S.hasBalconyKey) {
        audio.denied();
        toast('🔒 문이 잠겨 있다! 부엌 냉장고 위의 베란다 열쇠가 필요해.', 2.8);
        break;
      }
      if (S.doorOpen) break;
      S.doorOpen = true;
      if (!S.meshOff) {
        S.meshOff = true;
        world.door.meshOff = true;
        audio.slide();
        toast('🕸 방충망을 해제했다!', 1.5);
      }
      after(0.7, () => {
        world.door.open = true;
        world.door.col.enabled = false;
        audio.unlock(); audio.slide();
        toast('🚪 미닫이문이 스르륵 열렸다!', 1.5);
      });
      after(1.55, () => { startCutscene(); });
      break;
    }
    case 'hide': {
      const label = it.label;
      let spot = 'box';
      if (label.includes('소파')) spot = 'sofa'; else if (label.includes('커튼')) spot = 'curtain';
      hideAt(spot);
      break;
    }
  }
}

function hideAt(spot) {
  const h = world.interact.hidePos[spot];
  if (!h) return;
  S.hideReturn = { x: player.x, z: player.z, y: player.y };
  S.hidden = spot;
  player.x = h.x; player.z = h.z; player.y = h.y;
  player.vx = player.vz = player.vy = 0;
  audio.purr(0.15);
  toast(`🙈 ${h.label}에 숨었다! 집사 눈을 피했어. (E로 나오기)`, 2.2);
  updatePromptUI(true);
}
function exitHide() {
  if (!S.hidden) return;
  const ret = S.hideReturn;
  S.hidden = null; S.hideReturn = null;
  if (ret) { player.x = ret.x; player.z = ret.z; player.y = ret.y; }
  player.vx = player.vz = player.vy = 0;
  updatePromptUI(true);
}

// ─────────────────────────────────────────────
// 냥펀치
// ─────────────────────────────────────────────
function punch() {
  if (S.punchCd > 0) return;
  S.punchCd = 0.44;
  if (!S.thirdPerson) paws.punch();
  audio.punch();
  if (S.thirdPerson || S.mode === 'cutscene') { /* 앞발 숨김 상태에서도 소리만 */ }
  const fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw);
  let hit = 0;
  for (const k of world.knockables) {
    const dx = k.mesh.position.x - player.x, dz = k.mesh.position.z - player.z;
    const dy = k.mesh.position.y - (player.y + 0.35);
    const dist = Math.hypot(dx, dz);
    if (dist > 1.55 || Math.abs(dy) > 0.95) continue;
    const dot = (dx * fx + dz * fz) / (dist || 1);
    if (dot < 0.25) continue;
    k.vel.set(dx / (dist || 1) * 2.1 + fx * 0.9, 2.55 + Math.random() * 0.4, dz / (dist || 1) * 2.1 + fz * 0.9);
    k.ang.set((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16);
    k.moving = true; k.crashPlayed = false; k.grounded = false;
    S.knocks++; hit++;
  }
  if (hit) { audio.meow(1.25, 0.13); }
}

function updateKnockables(dt) {
  for (const k of world.knockables) {
    if (!k.moving) continue;
    const pos = k.mesh.position;
    k.vel.y -= 9.8 * dt;
    pos.x += k.vel.x * dt; pos.y += k.vel.y * dt; pos.z += k.vel.z * dt;
    k.mesh.rotation.x += k.ang.x * dt; k.mesh.rotation.y += k.ang.y * dt; k.mesh.rotation.z += k.ang.z * dt;
    // 벽 경계 (집 안)
    if (pos.x > 10.82 && pos.z < 3.8 && pos.z > -8.8) { pos.x = 10.82; k.vel.x = -Math.abs(k.vel.x) * 0.4; }
    if (pos.x < -5.82 && pos.z < 3.8 && pos.z > -8.8) { pos.x = -5.82; k.vel.x = Math.abs(k.vel.x) * 0.4; }
    if (pos.z > 3.82 && pos.x > -5.8 && pos.x < 10.8) { pos.z = 3.82; k.vel.z = -Math.abs(k.vel.z) * 0.4; }
    if (pos.z < -8.82 && pos.x > -5.8 && pos.x < 10.8 && !world.door.open) { pos.z = -8.82; k.vel.z = Math.abs(k.vel.z) * 0.4; }
    // 바닥/가구 지지면
    const support = findSupport(pos.x, pos.z, 0.07, pos.y - k.rest + 0.14);
    const floorY = support + k.rest;
    if (pos.y <= floorY) {
      pos.y = floorY;
      if (k.vel.y < -1.1) {
        if (!k.crashPlayed) {
          k.crashPlayed = true;
          audio.crash(k.sound);
          makeNoise(pos.x, pos.z, k.sound === 'soft' ? 0.8 : 1);
          k.mesh.rotation.x = 0; // 대충 눕기
        }
        k.vel.y = -k.vel.y * 0.34;
        k.vel.x *= 0.6; k.vel.z *= 0.6;
        k.ang.multiplyScalar(0.45);
      } else {
        k.vel.set(0, 0, 0); k.ang.set(0, 0, 0); k.moving = false;
        // 안정적으로 다시 눕히기 (회전 약간만 남김)
        k.mesh.rotation.x *= 0.3; k.mesh.rotation.z *= 0.3;
      }
    }
  }
}

// ─────────────────────────────────────────────
// 소음 → 집사 유인
// ─────────────────────────────────────────────
function makeNoise(x, z, loud = 1) {
  if (S.mode !== 'playing') return;
  for (const b of butlers) {
    if (b.state === 'chase') continue;
    if (Math.hypot(b.x - x, b.z - z) < 9.5 * loud) {
      b.state = 'investigate';
      b.inv = { x, z }; b.invDone = false; b.invT = 5.2;
      b.model.setIcon('?');
      butlerSay(b, ['어? 또 치즈가 뭘 깼네!', '뭐가 떨어졌나?', '또야? 치즈!!', '어디서 소리가…'][Math.floor(Math.random() * 4)]);
      audio.alert();
    }
  }
}

// ─────────────────────────────────────────────
// 집사 AI
// ─────────────────────────────────────────────
function segHitsRect(x1, z1, x2, z2, c) {
  // 2D slab: 선분이 AABB(x,z)를 지나나
  const dx = x2 - x1, dz = z2 - z1;
  let tmin = 0, tmax = 1;
  for (const [p, d, lo, hi] of [[x1, dx, c.min[0], c.max[0]], [z1, dz, c.min[2], c.max[2]]]) {
    if (Math.abs(d) < 1e-8) { if (p < lo || p > hi) return false; }
    else {
      let t1 = (lo - p) / d, t2 = (hi - p) / d;
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) return false;
    }
  }
  return true;
}
function hasLOS(x1, z1, x2, z2) {
  for (const c of world.colliders) {
    if (!c.enabled) continue;
    if (c.max[1] < 0.85) continue;      // 낮은 가구는 시야 통과
    if (c.min[1] > 1.4) continue;
    if (segHitsRect(x1, z1, x2, z2, c)) return false;
  }
  return true;
}

function stepButler(b, dt) {
  b.moveAmt = 0;
  let canSee = false;
  if (S.mode === 'playing' && !S.hidden && S.invuln <= 0) {
    const dx = player.x - b.x, dz = player.z - b.z;
    const d = Math.hypot(dx, dz);
    const sight = b.state === 'chase' ? b.sight + 1.4 : b.sight;
    if (d < sight) {
      const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw);
      const dot = (dx * fx + dz * fz) / (d || 1);
      const half = b.state === 'chase' ? 1.05 : b.fovHalf;
      if (dot > Math.cos(half) && player.y < 1.15 && hasLOS(b.x, b.z, player.x, player.z)) canSee = true;
    }
  }
  if (canSee) {
    if (b.state !== 'chase') {
      b.state = 'chase'; b.lostT = 0; b.model.setIcon('!');
      audio.alert();
      butlerSay(b, '어?! 치즈가 거기 있었네!!');
    }
    b.lastSeen = { x: player.x, z: player.z };
    b.lostT = 0;
  } else if (b.state === 'chase') {
    b.lostT += dt;
  }

  const face = (tx, tz, rate = 8) => {
    const ty = Math.atan2(-(tx - b.x), -(tz - b.z));
    let dy = ty - b.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    b.yaw += dy * Math.min(1, rate * dt);
  };
  const moveTo = (tx, tz, speed) => {
    const dx = tx - b.x, dz = tz - b.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.04) return true;
    const step = Math.min(d, speed * dt);
    b.x += dx / d * step; b.z += dz / d * step;
    b.moveAmt += step;
    face(tx, tz, 10);
    return false;
  };

  if (b.state === 'patrol') {
    if (b.wait > 0) {
      b.wait -= dt;
      b.yaw += Math.sin(performance.now() * 0.0016 + b.seed) * dt * 0.85;
      if (b.wait <= 0) b.dir = -b.dir;
      return;
    }
    const wp = b.path[b.pi];
    if (moveTo(wp[0], wp[1], b.speed)) {
      b.pi += b.dir;
      if (b.pi >= b.path.length) { b.pi = b.path.length - 2; b.dir = -1; b.wait = b.pause; }
      else if (b.pi < 0) { b.pi = 1; b.dir = 1; b.wait = b.pause; }
      else if (Math.random() < 0.16) b.wait = 0.9;
    }
  } else if (b.state === 'investigate') {
    if (!b.invDone) {
      if (moveTo(b.inv.x, b.inv.z, b.speed * 1.6) || b.invT < 3.4) {
        b.invDone = true; b.invT = Math.min(b.invT, 4.2);
      }
      b.invT -= dt;
      if (b.invT <= 0) { b.state = 'return'; b.model.setIcon(null); b.invDone = false; }
    } else {
      b.invT -= dt;
      b.yaw += Math.sin(performance.now() * 0.002 + b.seed) * dt * 1.5;
      if (b.invT <= 0) { b.state = 'return'; b.model.setIcon(null); b.invDone = false; }
    }
  } else if (b.state === 'chase') {
    const tx = canSee ? player.x : b.lastSeen.x;
    const tz = canSee ? player.z : b.lastSeen.z;
    const dPlayer = Math.hypot(player.x - b.x, player.z - b.z);
    moveTo(tx, tz, b.chaseSpeed);
    if (canSee && dPlayer < 0.72 && player.y < 1.15) { caught(b); return; }
    if (!canSee && b.lostT > 1.1 && Math.hypot(tx - b.x, tz - b.z) < 0.4) {
      b.state = 'investigate'; b.inv = { x: tx, z: tz }; b.invDone = true; b.invT = 3.4;
      b.model.setIcon('?'); butlerSay(b, '어라… 분명히 거기 있었는데?');
    } else if (b.lostT > 5.2) {
      b.state = 'return'; b.model.setIcon(null); butlerSay(b, '다음엔 꼭 잡는다…');
    }
  } else if (b.state === 'return') {
    let best = 0, bd = 1e9;
    for (let i = 0; i < b.path.length; i++) {
      const d = Math.hypot(b.path[i][0] - b.x, b.path[i][1] - b.z);
      if (d < bd) { bd = d; best = i; }
    }
    if (moveTo(b.path[best][0], b.path[best][1], b.speed * 1.3)) {
      b.pi = clamp(best, 0, b.path.length - 1);
      b.dir = best >= b.path.length - 1 ? -1 : 1;
      b.state = 'patrol'; b.wait = 0.4;
    }
  }
}

function caught(b) {
  if (S.invuln > 0 || S.mode !== 'playing') return;
  S.hearts--; S.detections++;
  S.caughtFlash = 1;
  audio.caught();
  butlerSay(b, ['치즈!! 오늘은 못 나가!', '야옹이 잡았다!', '또 도망치는 거야?'][Math.floor(Math.random() * 3)]);
  updateHearts();
  if (S.hearts <= 0) {
    gameOver();
    return;
  }
  toast('😱 집사에게 잡혔다! 하트 -1 (거실 방석으로 리스폰)', 2.6);
  if (S.dialog) hideDialog();
  respawnPlayer();
  for (const o of butlers) { o.state = 'return'; o.model.setIcon(null); o.invDone = false; o.lostT = 0; }
  updatePromptUI(true);
}

function updateHearts() {
  $('hearts').textContent = '❤️'.repeat(Math.max(0, S.hearts)) + '🖤'.repeat(Math.max(0, 3 - S.hearts));
}

function gameOver() {
  S.mode = 'gameover';
  audio.stopAmbience();
  releasePointerLock(); updateLockChip();
  $('hud').classList.add('hidden');
  $('mobile').classList.add('hidden');
  $('goTime').textContent = fmtTime(S.elapsed);
  $('goKnocks').textContent = S.knocks + '번';
  $('gameover').classList.remove('hidden');
}

function fmtTime(t) {
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

// ─────────────────────────────────────────────
// 고정 스텝 업데이트 (플레이 중)
// ─────────────────────────────────────────────
function fixedUpdate(dt) {
  if (S.mode !== 'playing') return;
  S.elapsed += dt;
  if (S.invuln > 0) S.invuln -= dt;
  if (S.punchCd > 0) S.punchCd -= dt;

  // 부드러운 시점 감쇠 (마우스/터치 입력 목표값으로 지수 스무딩)
  {
    const kR = 1 - Math.exp(-dt * 20);
    S.yaw += (S.tYaw - S.yaw) * kR;
    S.pitch += (S.tPitch - S.pitch) * kR;
    const leanT = -(S.strafeX || 0) * 0.024;
    S.lean += (leanT - S.lean) * (1 - Math.exp(-dt * 9));
    const trT = clamp((S.tYaw - S.yaw) * 0.9, -0.045, 0.045);
    S.turnRoll += (trT - S.turnRoll) * (1 - Math.exp(-dt * 12));
  }
  if (S.landDip > 0) S.landDip = Math.max(0, S.landDip - dt * 0.55);
  if (S.caughtFlash > 0) S.caughtFlash = Math.max(0, S.caughtFlash - dt * 1.5);
  if (S.chaseSfxT > 0) S.chaseSfxT -= dt;

  // 카메라/앞발 쿠션 스프링 (푹 꺼졌다 탱글 복원)
  {
    const zoneNow = (player.onGround && !S.hidden) ? world.softAt(player.x, player.z, player.y) : null;
    const sp = Math.hypot(player.vx, player.vz);
    const target = zoneNow ? 0.24 + Math.min(0.18, sp * 0.05) : 0;
    const acc = -150 * (S.squishP - target) - 12 * S.squishV;
    S.squishV += acc * dt; S.squishP += S.squishV * dt;
    S.squishP = clamp(S.squishP, -0.35, 1.6);
    if (player.onGround && !S.hidden) world.setSoftTarget(player.x, player.z, player.y, zoneNow ? target : 0);
  }

  // 집사 발소리 (가까울수록 크게) + 추격 긴장 사운드
  for (const b of butlers) {
    if (b.moveAmt > 0.0001 && S.mode === 'playing') {
      buttStepDist[b.id] = (buttStepDist[b.id] || 0) + b.moveAmt;
      if (buttStepDist[b.id] > 0.56) {
        buttStepDist[b.id] = 0;
        const d = Math.hypot(b.x - player.x, b.z - player.z);
        if (d < 7.5) audio.butlerStep(clamp(1 - d / 7.5, 0.08, 1) * (b.state === 'chase' ? 1.2 : 0.85));
      }
    }
  }
  if (S.chaseSfxT <= 0) {
    const chaser = butlers.find(b => b.state === 'chase');
    if (chaser) { audio.chase(); S.chaseSfxT = 3.2; }
  }

  // 예약 동작
  for (let i = S.pending.length - 1; i >= 0; i--) {
    S.pending[i].t -= dt;
    if (S.pending[i].t <= 0) { const fn = S.pending[i].fn; S.pending.splice(i, 1); fn(); }
  }
  if (S.mode !== 'playing') return; // 콜백에서 모드 전환 시

  updatePlayer(dt);
  for (const b of butlers) stepButler(b, dt);
  updateKnockables(dt);

  // 상호작용 갱신
  const prev = S.prompt;
  S.prompt = findBestInteract();
  if ((prev && prev.label) !== (S.prompt && S.prompt.label)) updatePromptUI();

  // 대화 자동 닫기
  if (S.dialog) {
    S.dialogT -= dt;
    const d = Math.hypot(player.x - S.dialog.x, player.z - S.dialog.z);
    if (S.dialogT <= 0 || d > 2.6) hideDialog();
  }
}

// ─────────────────────────────────────────────
// HUD 업데이트
// ─────────────────────────────────────────────
let lastPromptKey = '';
function updatePromptUI(force = false) {
  if (force) lastPromptKey = '';
  const hidden = S.hidden;
  const show = S.mode === 'playing' && !S.dialog;
  let label = '냥펀치';
  let icon = '🐾';
  if (hidden) { label = '밖으로 나오기'; icon = '↩'; }
  else if (S.prompt) {
    label = S.prompt.label; 
    icon = S.prompt.kind === 'npc' ? '💬' : (S.prompt.kind === 'hide' ? '🙈' : S.prompt.kind === 'fridgeKey' ? '✋' : S.prompt.kind === 'sofa' ? '🔍' : S.prompt.kind === 'drawer' ? '🗄️' : '🚪');
  }
  const key = (show ? '1' : '0') + '|' + label + '|' + icon;
  if (!force && key === lastPromptKey) return;
  lastPromptKey = key;
  const pr = $('prompt');
  pr.classList.toggle('hidden', !show);
  $('promptText').textContent = label;
  const k = pr.querySelector('kbd'); if (k) k.textContent = isTouch ? icon : 'E';
  const bl = $('btnActLabel'); if (bl) bl.textContent = label.length > 7 ? label.slice(0, 7) + '…' : label;
  const ba = $('btnAct'); if (ba) ba.firstChild && (ba.firstChild.textContent = icon + ' ');
}

let lastTimerTxt = '';
let minimapTick = 0;
function drawMinimap(t) {
  const cv = $('minimap'); if (!cv) return;
  const g = cv.getContext('2d');
  const W = 200, H = 160;
  const mx = x => 16 + (x + 6) * 10.0;
  const mz = z => 18 + (z + 9) * 10.0;
  g.clearRect(0, 0, W, H);
  g.fillStyle = '#fff7e8'; g.fillRect(0, 0, W, H);
  // 방 바닥
  const room = (x1, z1, x2, z2, c) => { g.fillStyle = c; g.fillRect(mx(x1), mz(z1), (x2 - x1) * 10, (z2 - z1) * 10); };
  room(-6, -4, 4, 4, '#f8e2bd');    // 거실
  room(4, -4, 11, 4, '#f3d9ba');    // 부엌
  room(-6, -9, -1, -4, '#e3ead4');  // 서재
  room(-1, -9, 11, -4, '#efe9dc');  // 베란다
  // 방 이모지
  g.font = '10px "Noto Color Emoji", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('🛋', mx(-3.4), mz(0.3)); g.fillText('🍳', mx(8.4), mz(2.6)); g.fillText('📚', mx(-4.6), mz(-5.0)); g.fillText('🪴', mx(1.2), mz(-5.0));
  // 벽
  g.strokeStyle = '#8a6a4c'; g.lineWidth = 2.2; g.lineCap = 'round';
  g.strokeRect(mx(-6), mz(-9), 170, 130);
  const line = (x1, z1, x2, z2) => { g.beginPath(); g.moveTo(mx(x1), mz(z1)); g.lineTo(mx(x2), mz(z2)); g.stroke(); };
  line(4, -4, 4, 0.3); line(4, 2.5, 4, 4);
  line(-6, -4, -4.7, -4); line(-2.7, -4, 3.4, -4); line(6.6, -4, 11, -4);
  line(-1, -9, -1, -4);
  // 문 (열리면 초록)
  g.strokeStyle = world.door.open ? '#4f9a4a' : '#8a6a4c'; g.lineWidth = 3.2;
  line(5.0, -9, 6.6, -9);
  // 숨기 스팟
  g.fillStyle = 'rgba(138,90,60,0.55)';
  for (const [x, z] of [[-1.7, 2.3], [3.1, -2.4], [4.08, -8.5]]) { g.beginPath(); g.arc(mx(x), mz(z), 3, 0, 7); g.fill(); }
  // NPC
  for (const n of world.npcs) {
    if (n.pos.z < -8.9) continue;
    g.fillStyle = '#2ea7c9'; g.beginPath(); g.arc(mx(n.pos.x), mz(n.pos.z), 2.6, 0, 7); g.fill();
  }
  // 목표
  if (S.obj) {
    const r = 4 + Math.sin(t * 5) * 1.4;
    g.fillStyle = '#ffd54a'; g.strokeStyle = '#c96a1e'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(mx(S.obj.tx), mz(S.obj.tz), r, 0, 7); g.fill(); g.stroke();
  }
  // 집사들
  for (const b of butlers) {
    const bx = mx(b.x), bz = mz(b.z);
    const ang = Math.atan2(-Math.cos(b.yaw), -Math.sin(b.yaw));
    const half = b.state === 'chase' ? 0.95 : b.fovHalf;
    g.fillStyle = b.state === 'chase' ? 'rgba(229,83,61,0.34)' : 'rgba(229,83,61,0.2)';
    g.beginPath(); g.moveTo(bx, bz); g.arc(bx, bz, 22, ang - half, ang + half); g.closePath(); g.fill();
    g.fillStyle = b.state === 'chase' ? '#ff2a1a' : '#d94a3a';
    g.beginPath(); g.arc(bx, bz, 3.6, 0, 7); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 1; g.stroke();
    if (b.state === 'chase' || b.state === 'investigate') {
      g.fillStyle = b.state === 'chase' ? '#ff2a1a' : '#e8a020';
      g.font = 'bold 11px sans-serif'; g.fillText(b.state === 'chase' ? '!' : '?', bx, bz - 8);
    }
  }
  // 플레이어
  if (S.mode === 'playing' || S.mode === 'cutscene') {
    const px = mx(player.x), pz = mz(player.z);
    if (player.x > -6 && player.x < 11 && player.z > -9 && player.z < 4) {
      const fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw);
      const a = Math.atan2(fz, fx);
      g.save(); g.translate(px, pz); g.rotate(a);
      g.fillStyle = S.hidden ? '#9a7b5c' : '#f08a2e'; g.strokeStyle = '#5b3a24'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(6.5, 0); g.lineTo(-4, 4.2); g.lineTo(-2, 0); g.lineTo(-4, -4.2); g.closePath(); g.fill(); g.stroke();
      g.restore();
    } else {
      // 정원에 있으면 상단 화살표
      g.fillStyle = '#4f9a4a'; g.font = '11px "Noto Color Emoji", sans-serif';
      g.fillText('🌳', mx(5.8), mz(-10.2));
    }
  }
}

let fpsEst = 60, fpsAcc = 0, fpsFrames = 0;

// ─────────────────────────────────────────────
// 시각 업데이트 (카메라/애니메이션/HUD)
// ─────────────────────────────────────────────
function visualUpdate(dtReal, t) {
  updateLockChip();
  // fps
  fpsAcc += dtReal; fpsFrames++;
  if (fpsAcc > 0.5) { fpsEst = Math.round(fpsFrames / fpsAcc); fpsAcc = 0; fpsFrames = 0; }

  if (S.mode === 'title') {
    animateTitleCamera(t);
    paws.group.visible = false; catModel.group.visible = false;
  } else if (S.mode === 'playing') {
    // 카메라
    const p = player;
    if (S.thirdPerson) {
      const fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw);
      const camDist = 2.1;
      camera.position.set(p.x - fx * camDist, p.y + 1.05 + Math.sin(S.bobPhase * 2) * 0.015, p.z - fz * camDist);
      camera.lookAt(p.x, p.y + 0.34, p.z);
      catModel.group.visible = true;
      catModel.group.position.set(p.x, p.y, p.z);
      catModel.group.rotation.y = S.yaw;
      catModel.update(dtReal, S.hidden ? 0 : Math.hypot(p.vx, p.vz), p.onGround, t);
      paws.group.visible = false;
    } else {
      catModel.group.visible = false;
      paws.group.visible = !S.hidden && S.mode === 'playing';
      camera.rotation.order = 'YXZ';
      if (S.hidden) {
        const h = world.interact.hidePos[S.hidden];
        const sway = Math.sin(t * 1.4) * 0.008;
        camera.position.set(h.x, h.y + h.eye + sway, h.z);
        camera.rotation.z = 0;
      } else {
        const sp = Math.hypot(p.vx, p.vz);
        const moving = p.onGround && sp > 0.3;
        const bob = moving ? Math.sin(S.bobPhase * 2) * (S.sprinting ? 0.019 : 0.011) * Math.min(1, sp / 2.2) : 0;
        const sway = moving ? Math.sin(S.bobPhase) * 0.006 : 0;
        const sq = S.hidden ? 0 : S.squishP;
        camera.position.set(p.x, p.y + EYE + bob - S.landDip - sq * 0.048, p.z);
        camera.rotation.y = S.yaw;
        camera.rotation.x = S.pitch - S.landDip * 0.5 - sq * 0.03;
        camera.rotation.z = (S.sprinting ? sway * 1.7 : sway) + S.lean + S.turnRoll + (S.squishV * 0.005);
      }
      // FOV (부드러운 보간)
      const targetFov = (S.sprinting && !S.hidden) ? 79 : 71.5;
      camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-dtReal * 8));
      camera.updateProjectionMatrix();
      // 앞발 (걸음 사이클 + 쿠션 눌림 연동)
      paws.update(dtReal, { speed: S.hidden ? 0 : Math.hypot(p.vx, p.vz), sprint: S.sprinting, grounded: p.onGround, vy: p.vy, hidden: !!S.hidden, squish: S.hidden ? 0 : clamp(S.squishP, 0, 1.25), t });
    }
    // 집사 모델
    for (const b of butlers) {
      b.model.group.position.set(b.x, 0, b.z);
      b.model.group.rotation.y = b.yaw;
      b.model.update(dtReal, b.moveAmt > 0.001, b.moveAmt / Math.max(dtReal, 0.0001));
    }
    // HUD
    const tt = fmtTime(S.elapsed);
    if (tt !== lastTimerTxt) { lastTimerTxt = tt; $('timer').textContent = '⏱ ' + tt; }
    // 스태미나
    const sw = $('staminaWrap');
    sw.classList.toggle('on', S.stamina < 99.5 || S.sprinting);
    $('staminaBar').style.width = S.stamina.toFixed(0) + '%';
    // 비네팅 / 추격
    const chased = butlers.some(b => b.state === 'chase');
    $('chaseWarn').classList.toggle('hidden', !chased);
    $('alertVig').style.opacity = chased ? (0.55 + Math.sin(t * 9) * 0.2).toFixed(2) : Math.max(0, S.caughtFlash).toFixed(2);
    $('hideVig').style.opacity = S.hidden ? '1' : '0';
    // 가이드
    guide.visible = true;
    const pulse = 1 + Math.sin(t * 4.2) * 0.12;
    guideRing.scale.set(pulse, pulse, 1);
    guideRing.rotation.z = t * 1.2;
    guideArrow.position.y = S.obj.arrow - 0.6 + Math.sin(t * 3) * 0.07;
    guideArrow.rotation.y = t * 1.5;
    drawMinimap(t);
  } else if (S.mode === 'cutscene') {
    updateCutscene(dtReal, t);
  } else {
    paws.group.visible = false;
    guide.visible = false;
  }

  world.update(dtReal, t);
}

const TITLE_CAM = (() => {
  const q = new URLSearchParams(location.search).get('tcam');
  if (q) { const [x, z, yaw, pitch, fov] = q.split(',').map(Number); return { x, z, yaw, pitch, fov: fov || 66 }; }
  return { x: 5.0, z: 2.95, yaw: -0.85, pitch: 0.012, fov: 70 };
})();
function animateTitleCamera(t) {
  camera.rotation.order = 'YXZ';
  camera.position.set(TITLE_CAM.x + Math.sin(t * 0.22) * 0.07, 0.5 + Math.sin(t * 0.4) * 0.02, TITLE_CAM.z);
  camera.rotation.y = TITLE_CAM.yaw + Math.sin(t * 0.17) * 0.045;
  camera.rotation.x = TITLE_CAM.pitch;
  camera.rotation.z = 0;
  if (camera.fov !== TITLE_CAM.fov) { camera.fov = TITLE_CAM.fov; camera.updateProjectionMatrix(); }
}

// ─────────────────────────────────────────────
// 탈출 컷신
// ─────────────────────────────────────────────
function startCutscene() {
  if (S.mode !== 'playing') return;
  S.mode = 'cutscene';
  S.finishTime = S.elapsed;
  audio.stopAmbience();
  releasePointerLock(); updateLockChip();
  $('hud').classList.add('hidden');
  $('mobile').classList.add('hidden');
  $('dialog').classList.add('hidden');
  $('prompt').classList.add('hidden');
  $('hideVig').style.opacity = '0';
  $('alertVig').style.opacity = '0';
  paws.group.visible = false;
  catModel.group.visible = true;
  S.cutT = 0;
  audio.meow(1.1, 0.25);
  setTimeout(() => { if (S.mode === 'cutscene') audio.meow(1.3, 0.22); }, 700);

  cutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(5.8, 0.45, -8.6),
    new THREE.Vector3(5.8, 0.52, -9.8),
    new THREE.Vector3(5.45, 0.56, -11.4),
    new THREE.Vector3(6.1, 0.62, -13.0),
    new THREE.Vector3(5.8, 0.74, -14.3),
    new THREE.Vector3(5.8, 0.66, -16.3)
  ]);
  // 꽃잎 파티클
  if (petalGroup) { scene.remove(petalGroup); petalGroup = null; petals = []; }
  const c = document.createElement('canvas'); c.width = c.height = 32;
  { const g = c.getContext('2d'); g.fillStyle = '#ffd9e6'; g.beginPath(); g.ellipse(16, 16, 13, 8, 0.6, 0, 7); g.fill(); g.fillStyle = '#ffb3cf'; g.beginPath(); g.ellipse(13, 14, 6, 4, 0.6, 0, 7); g.fill(); }
  const pt = new THREE.CanvasTexture(c); pt.colorSpace = THREE.SRGBColorSpace;
  petalGroup = new THREE.Group(); scene.add(petalGroup);
  for (let i = 0; i < 64; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: pt, transparent: true, opacity: 0.9, depthWrite: false }));
    sp.scale.setScalar(0.05 + Math.random() * 0.05);
    const x = 2.5 + Math.random() * 6.5, z = -10.5 - Math.random() * 7.5;
    sp.position.set(x, 0.3 + Math.random() * 2.4, z);
    sp.userData = { vx: (Math.random() - 0.3) * 0.5, vy: 0.15 + Math.random() * 0.35, vz: (Math.random() - 0.5) * 0.4, ph: Math.random() * 6, sp: 1 + Math.random() * 2 };
    petalGroup.add(sp); petals.push(sp);
  }
}

const _camPos = new THREE.Vector3(), _lookPos = new THREE.Vector3(), _catPos = new THREE.Vector3(), _catNext = new THREE.Vector3();
function updateCutscene(dt, t) {
  S.cutT += dt;
  const dur = 6.6;
  const k = clamp(S.cutT / dur, 0, 1);
  const e = k * k * (3 - 2 * k) * 0.82 + k * 0.18;
  cutCurve.getPointAt(clamp(e, 0, 1), _camPos);
  camera.position.copy(_camPos);
  cutCurve.getPointAt(clamp(e + 0.1, 0, 1), _lookPos);
  _lookPos.y = 0.62;
  camera.lookAt(_lookPos);
  camera.rotation.z = Math.sin(S.cutT * 2.0) * 0.04;
  camera.fov = 68; camera.updateProjectionMatrix();

  // 고양이가 앞서 달린다
  cutCurve.getPointAt(clamp(e + 0.15, 0, 1), _catPos);
  cutCurve.getPointAt(clamp(e + 0.2, 0, 1), _catNext);
  catModel.group.position.set(_catPos.x, 0, _catPos.z);
  catModel.group.rotation.y = Math.atan2(-(_catNext.x - _catPos.x), -(_catNext.z - _catPos.z));
  catModel.update(dt, 4.4, true, t);

  // 꽃잎 바람
  for (const p of petals) {
    const u = p.userData;
    u.ph += dt * u.sp;
    p.position.x += (u.vx + Math.sin(u.ph) * 0.25) * dt;
    p.position.y += u.vy * dt;
    p.position.z += (u.vz + 0.15) * dt;
    p.material.rotation += dt * 1.5;
    if (p.position.y > 2.8) p.position.y = 0.2;
  }
  if (S.cutT > 1.0) $('cutText').classList.remove('hidden');
  if (S.cutT >= dur) finishEscape();
}

function finishEscape() {
  if (S.mode === 'clear') return;
  S.mode = 'clear';
  S.escaped = true;
  $('cutText').classList.add('hidden');
  $('fade').style.opacity = '1';
  audio.fanfare();
  setTimeout(() => { showClear(); }, 480);
}

function computeGrade(t, det) {
  if (t <= 150 && det === 0) return 'S';
  if (t <= 210 && det <= 1) return 'A';
  if (t <= 280 && det <= 2) return 'B';
  return 'C';
}

function showClear() {
  releasePointerLock(); updateLockChip();
  const t = S.finishTime;
  const g = computeGrade(t, S.detections);
  $('rankStamp').textContent = g;
  $('rankStamp').className = 'rankStamp rank-' + g;
  $('stTime').textContent = t.toFixed(1) + '초';
  $('stKnocks').textContent = S.knocks + '번';
  $('stDetect').textContent = S.detections + '번';
  $('stHearts').textContent = '❤️'.repeat(S.hearts);
  $('clear').classList.remove('hidden');
  S.runId = Array.from(crypto.getRandomValues(new Uint8Array(8))).map(b => b.toString(16).padStart(2, '0')).join('');
  $('submitMsg').textContent = '';
  $('btnSubmit').disabled = false;
  submitScore(false);
}

// ─────────────────────────────────────────────
// 리더보드 API
// ─────────────────────────────────────────────
async function loadBoard() {
  try {
    const r = await fetch('/api/leaderboard?limit=50', { cache: 'no-store' });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) { return null; }
}

let boardHighlight = '';
function openBoard() {
  audio.ui();
  releasePointerLock();
  $('board').classList.remove('hidden');
  renderBoard();
}

async function renderBoard() {
  const list = $('boardList');
  list.innerHTML = '<div class="boardEmpty">불러오는 중… 🐾</div>';
  const j = await loadBoard();
  list.innerHTML = '';
  if (!j || !j.ok) { list.innerHTML = '<div class="boardEmpty">순위표를 불러오지 못했어요. 잠시 후 새로고침해 주세요.</div>'; return; }
  if (!j.entries.length) {
    list.innerHTML = '<div class="boardEmpty">아직 기록이 없어요!<br>첫 번째 탈출 고양이가 되어 보세요 🐾</div>';
    return;
  }
  for (const e of j.entries) {
    const row = document.createElement('div');
    row.className = 'boardRow' + (boardHighlight && e.nickname === boardHighlight ? ' me' : '');
    const rk = document.createElement('div'); rk.className = 'rankNo';
    rk.textContent = e.rank === 1 ? '🥇' : e.rank === 2 ? '🥈' : e.rank === 3 ? '🥉' : e.rank;
    const nick = document.createElement('div'); nick.className = 'bNick'; nick.textContent = e.nickname;
    const time = document.createElement('div'); time.className = 'bTime'; time.textContent = e.clearTime.toFixed(1) + '초';
    const gr = document.createElement('div'); gr.className = 'bGrade g-' + e.grade; gr.textContent = e.grade;
    const meta = document.createElement('div'); meta.className = 'bMeta';
    const d = new Date(e.date);
    meta.textContent = `😱 들킴 ${e.detections} · 🐾 장난 ${e.knocks} · ❤️ ${e.heartsLeft}   ${isNaN(d) ? '' : (d.getMonth() + 1) + '/' + d.getDate()}`;
    row.append(rk, nick, time, gr, meta);
    list.appendChild(row);
  }
  $('boardNote').textContent = `총 ${j.total}명 참가`;
}

let submitLock = 0;
async function submitScore(manual) {
  if (S.mode !== 'clear') return;
  if (Date.now() < submitLock) { if (manual) $('submitMsg').textContent = '잠시 후 다시 눌러 주세요!'; return; }
  const nickRaw = ($('nickInput').value || '').replace(/\s+/g, ' ').trim();
  const nickname = (Array.from(nickRaw).slice(0, 16).join('') || '치즈');
  $('nickInput').value = nickname;
  const clearTime = Math.max(5.0, Math.round(S.finishTime * 10) / 10);
  const body = { id: S.runId, nickname, clearTime, detections: S.detections, knocks: S.knocks, heartsLeft: Math.max(0, S.hearts) };
  submitLock = Date.now() + 1400;
  const btn = $('btnSubmit'); btn.disabled = true;
  try {
    const r = await fetch('/api/leaderboard', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json();
    if (r.ok && j.ok) {
      localStorage.setItem('cat_escape_nick', nickname);
      boardHighlight = nickname;
      $('submitMsg').textContent = `🏆 순위표 ${j.rank}위 등록 완료! (총 ${j.total}명 · ${j.entry.grade}등급)`;
    } else {
      $('submitMsg').style.color = '#c0503a';
      $('submitMsg').textContent = '앗, 등록 실패: ' + (j.error || r.status);
    }
  } catch (e) {
    $('submitMsg').style.color = '#c0503a';
    $('submitMsg').textContent = '서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.';
  } finally {
    $('submitMsg').style.color = '';
    setTimeout(() => { btn.disabled = false; }, 1400);
  }
}

// ─────────────────────────────────────────────
// 메인 루프
// ─────────────────────────────────────────────
let lastNow = 0, acc = 0;
function loop(now) {
  requestAnimationFrame(loop);
  if (!lastNow) lastNow = now;
  let dtReal = (now - lastNow) / 1000;
  lastNow = now;
  if (dtReal > 0.12) dtReal = 0.12;
  if (dtReal <= 0) dtReal = 0.016;
  const t = now / 1000;

  if (S.mode === 'playing') {
    acc += dtReal;
    let steps = 0;
    while (acc >= FIXED && steps < 8) { fixedUpdate(FIXED); acc -= FIXED; steps++; if (S.mode !== 'playing') break; }
    if (acc > FIXED * 8) acc = 0;
  } else {
    acc = 0;
  }
  furTime.value = t;
  visualUpdate(dtReal, t);
  // 그림자 갱신: 실기기는 매 프레임(2048), 소프트웨어 GL은 2프레임마다(1024)
  if (IS_SOFTWARE_GL) {
    shadowFrame++;
    if ((shadowFrame & 1) === 0) renderer.shadowMap.needsUpdate = true;
  }
  renderer.render(scene, camera);
}

// ─────────────────────────────────────────────
// 디버그/테스트 API
// ─────────────────────────────────────────────
window.__CAT__ = {
  get S() { return S; },
  get camera() { return camera; },
  get paws() { return paws; },
  get player() { return player; },
  get world() { return world; },
  get butlers() { return butlers; },
  start: startGame,
  lock: () => ({ locked: isPointerLocked(), errorCount: lockErrorCount, unsupported: lockUnsupported, dragging: isDragging, chip: !$('lockChip').classList.contains('hidden') }),
  requestLock: requestMouseLock,
  exitLock: releasePointerLock,
  teleport(x, z, y = 0, yaw = null, pitch = null) {
    player.x = x; player.z = z; player.y = y; player.vx = player.vz = player.vy = 0;
    if (yaw !== null) { S.yaw = yaw; S.tYaw = yaw; }
    if (pitch !== null) { S.pitch = pitch; S.tPitch = pitch; }
  },
  face(x, z) { const y = Math.atan2(-(x - player.x), -(z - player.z)); S.yaw = y; S.tYaw = y; },
  faceNpc(id) { const n = world.npcs.find(n => n.id === id); if (n) this.face(n.pos.x, n.pos.z); },
  action: doAction,
  punch,
  jump() { queueJump(); },
  key(code, down) {
    keys[code] = down;
    if (down && code === 'Space') queueJump();
    if (down && code === 'KeyE') doAction();
  },
  hideDialog,
  exitHide,
  closeCutscene() { $('cutText').classList.add('hidden'); },
  snap() {
    return {
      mode: S.mode, x: +player.x.toFixed(3), y: +player.y.toFixed(3), z: +player.z.toFixed(3),
      yaw: +S.yaw.toFixed(2), pitch: +S.pitch.toFixed(2), onGround: player.onGround,
      hearts: S.hearts, knocks: S.knocks, detections: S.detections,
      hasDrawerKey: S.hasDrawerKey, drawerOpened: S.drawerOpened, hasPin: S.hasPin, hasBalconyKey: S.hasBalconyKey,
      meshOff: S.meshOff, doorOpen: S.doorOpen, hidden: S.hidden, elapsed: +S.elapsed.toFixed(2),
      obj: S.obj ? S.obj.title : null, prompt: S.prompt ? S.prompt.label : null,
      dialog: S.dialog ? S.dialog.text : null,
      thirdPerson: S.thirdPerson,
      butlers: butlers.map(b => ({ id: b.id, state: b.state, x: +b.x.toFixed(2), z: +b.z.toFixed(2) })),
      fps: fpsEst, locked: !!S.locked,
      render: { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }
    };
  },
  npcs() { return world.npcs.map(n => ({ id: n.id, name: n.name, x: +n.group.position.x.toFixed(2), y: +n.group.position.y.toFixed(2), z: +n.group.position.z.toFixed(2) })); },
  knockables() { return world.knockables.map(k => ({ kind: k.kind, x: +k.mesh.position.x.toFixed(2), y: +k.mesh.position.y.toFixed(2), z: +k.mesh.position.z.toFixed(2), moving: k.moving })); },
  setButler(id, x, z, yaw, state = 'patrol') {
    const b = butlers.find(b => b.id === id); if (!b) return;
    b.x = x; b.z = z; b.yaw = yaw; b.state = state; b.wait = 99; b.lostT = 0; b.invDone = false;
    b.model.setIcon(state === 'chase' ? '!' : state === 'investigate' ? '?' : null);
  },
  setInvuln(v) { S.invuln = v; },
  ui: () => ({
    title: !$('title').classList.contains('hidden'),
    hud: !$('hud').classList.contains('hidden'),
    mobile: !$('mobile').classList.contains('hidden'),
    prompt: !$('prompt').classList.contains('hidden'),
    dialog: !$('dialog').classList.contains('hidden'),
    clear: !$('clear').classList.contains('hidden'),
    gameover: !$('gameover').classList.contains('hidden'),
    board: !$('board').classList.contains('hidden'),
    toastCount: $('toastWrap').children.length
  })
};
