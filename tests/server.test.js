// 리더보드 서버 API 테스트 — node tests/server.test.js
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

const PORT = 3517 + (process.pid % 50);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; console.log('  ✓', name); }
  else { fail++; console.log('  ✗', name); }
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-lb-'));
  const DATA = path.join(dir, 'leaderboard.json');
  const srv = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(PORT), DATA_FILE: DATA }, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stderr.on('data', d => process.stderr.write('[srv] ' + d));
  try {
    for (let i = 0; i < 100; i++) { try { const r = await fetch(BASE + '/healthz'); if (r.ok) break; } catch (e) {} await sleep(100); }

    let r = await fetch(BASE + '/healthz');
    ok(r.status === 200 && (await r.text()) === 'ok', 'GET /healthz → 200 ok');

    r = await fetch(BASE + '/status');
    let j = await r.json();
    ok(r.status === 200 && j.ok === true && /치즈의 대탈출/.test(j.game), 'GET /status → 게임 정보');

    r = await fetch(BASE + '/');
    const html = await r.text();
    ok(r.status === 200 && /치즈의 대탈출/.test(html), 'GET / → index.html');

    r = await fetch(BASE + '/vendor/three/build/three.module.js');
    ok(r.status === 200, 'GET /vendor/three/build/three.module.js → 200');

    r = await fetch(BASE + '/api/leaderboard');
    j = await r.json();
    ok(r.status === 200 && j.ok === true && j.total === 0, 'GET /api/leaderboard → 빈 순위표');

    r = await fetch(BASE + '/api/leaderboard', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nickname: '', clearTime: 100 }) });
    ok(r.status === 400, 'POST 빈 닉네임 → 400');

    r = await fetch(BASE + '/api/leaderboard', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nickname: '치즈', clearTime: 2 }) });
    ok(r.status === 400, 'POST 너무 짧은 시간 → 400');

    await sleep(1300);
    r = await fetch(BASE + '/api/leaderboard', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nickname: '자몽이', clearTime: 128.4, detections: 0, knocks: 2, heartsLeft: 3, grade: 'C' }) });
    j = await r.json();
    ok(r.status === 201 && j.ok && j.entry.grade === 'S' && j.rank === 1 && j.entry.knocks === 2, 'POST 기록 → 201, 랭크 서버 재계산(S), 1위');

    await sleep(1300);
    r = await fetch(BASE + '/api/leaderboard', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nickname: '망고', clearTime: 240, detections: 1, knocks: 1, heartsLeft: 2 }) });
    j = await r.json();
    ok(r.status === 201 && j.entry.grade === 'B' && j.rank === 2, 'POST 두 번째 기록 → B, 2위');

    await sleep(1300);
    r = await fetch(BASE + '/api/leaderboard', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nickname: '자몽이', clearTime: 160, detections: 1, knocks: 4, heartsLeft: 2 }) });
    j = await r.json();
    ok(r.status === 201 && j.entry.grade === 'A' && j.rank === 1 && j.total === 2, '같은 닉네임 더 나쁜 기록 → 최고 기록 유지(128.4) 순위표 2명');

    r = await fetch(BASE + '/api/leaderboard');
    j = await r.json();
    ok(j.entries.length === 2 && j.entries[0].nickname === '자몽이' && j.entries[0].clearTime === 128.4, 'GET 순위 정렬 확인');

    await sleep(1300);
    r = await fetch(BASE + '/api/leaderboard', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nickname: '빠름', clearTime: 50 }) });
    const r2 = await fetch(BASE + '/api/leaderboard', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nickname: '빠름2', clearTime: 50 }) });
    ok(r2.status === 429, '연속 제출 → 429 레이트리밋');

    r = await fetch(BASE + '/api/unknown');
    ok(r.status === 404, '없는 API → 404');

    // 재시작 후 파일에서 복원되는지
    srv.kill('SIGTERM');
    await sleep(600);
    const srv2 = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(PORT), DATA_FILE: DATA }, stdio: ['ignore', 'pipe', 'pipe'] });
    try {
      for (let i = 0; i < 100; i++) { try { const x = await fetch(BASE + '/healthz'); if (x.ok) break; } catch (e) {} await sleep(100); }
      const rr = await fetch(BASE + '/api/leaderboard');
      const jj = await rr.json();
      ok(jj.total >= 2 && jj.entries[0].nickname === '빠름', '서버 재시작 후 파일에서 순위표 복원 (' + jj.total + '명)');
    } finally { srv2.kill('SIGKILL'); }
  } catch (e) {
    fail++;
    console.error('FAIL', e);
  } finally {
    try { srv.kill('SIGKILL'); } catch (e) {}
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
