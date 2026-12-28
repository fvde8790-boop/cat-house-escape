// 프로시저럴 CanvasTexture 모음 — CDN 없이 로컬에서 고퀄 텍스처를 그려요.
import * as THREE from '/vendor/three/build/three.module.js';

function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  return c;
}

function tex(w, h, draw, opts = {}) {
  const t = new THREE.CanvasTexture(makeCanvas(w, h, draw));
  t.wrapS = t.wrapT = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  const r = opts.repeat || [1, 1];
  t.repeat.set(r[0], r[1]);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (opts.offset) t.offset.set(opts.offset[0], opts.offset[1]);
  return t;
}

export function cloneTex(t, rx, ry) {
  const c = t.clone();
  c.needsUpdate = true;
  c.repeat.set(rx, ry);
  return c;
}

// 재현 가능한 난수
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function makeTextures() {
  const T = {};

  // ── 원목 마루 (거실)
  T.woodFloor = tex(512, 512, (g, w, h) => {
    const r = rng(11);
    const rows = 6, ph = h / rows;
    for (let i = 0; i < rows; i++) {
      const base = 172 + Math.floor(r() * 26) - 13;
      const grad = g.createLinearGradient(0, i * ph, w, i * ph + ph);
      grad.addColorStop(0, `rgb(${base + 20},${base - 46},${base - 100})`);
      grad.addColorStop(0.5, `rgb(${base + 8},${base - 58},${base - 112})`);
      grad.addColorStop(1, `rgb(${base + 22},${base - 44},${base - 96})`);
      g.fillStyle = grad;
      g.fillRect(0, i * ph, w, ph);
      // 나뭇결
      g.strokeStyle = 'rgba(112,70,34,0.22)';
      g.lineWidth = 1.2;
      for (let k = 0; k < 9; k++) {
        const y0 = i * ph + 4 + r() * (ph - 8);
        g.beginPath();
        for (let x = 0; x <= w; x += 24) {
          const y = y0 + Math.sin((x + k * 41 + i * 17) * 0.028) * 3.2 + Math.sin(x * 0.011 + k) * 2.4;
          if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
      // 마루 이음새
      g.fillStyle = 'rgba(86,50,24,0.5)';
      g.fillRect(0, i * ph - 1, w, 2.4);
      const seam = r() * w;
      g.fillStyle = 'rgba(86,50,24,0.38)';
      g.fillRect(seam, i * ph, 2, ph);
      // 못 자국
      g.fillStyle = 'rgba(70,40,20,0.35)';
      g.beginPath(); g.arc(((seam + 14) % w), i * ph + ph * 0.5, 1.7, 0, 7); g.fill();
    }
    // 광택 하이라이트
    const sheen = g.createLinearGradient(0, 0, w, h);
    sheen.addColorStop(0, 'rgba(255,238,200,0.16)');
    sheen.addColorStop(0.5, 'rgba(255,238,200,0.02)');
    sheen.addColorStop(1, 'rgba(255,238,200,0.12)');
    g.fillStyle = sheen; g.fillRect(0, 0, w, h);
  });

  // ── 부엌 타일 바닥
  T.tileFloor = tex(512, 512, (g, w, h) => {
    const r = rng(23);
    const n = 4, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const warm = (i + j) % 2 === 0;
      g.fillStyle = warm ? '#f1dcb8' : '#dfb388';
      g.fillRect(i * s, j * s, s, s);
      // 타일 내부 음영
      const gr = g.createRadialGradient(i * s + s / 2, j * s + s / 2, 4, i * s + s / 2, j * s + s / 2, s * 0.7);
      gr.addColorStop(0, 'rgba(255,250,235,0.3)');
      gr.addColorStop(1, 'rgba(140,90,50,0.12)');
      g.fillStyle = gr; g.fillRect(i * s, j * s, s, s);
      // 점 무늬
      for (let k = 0; k < 26; k++) {
        g.fillStyle = `rgba(${warm ? '150,105,60' : '120,80,45'},${0.05 + r() * 0.08})`;
        g.beginPath(); g.arc(i * s + r() * s, j * s + r() * s, 0.7 + r() * 1.4, 0, 7); g.fill();
      }
      g.strokeStyle = '#b7926a'; g.lineWidth = 5;
      g.strokeRect(i * s, j * s, s, s);
      g.strokeStyle = 'rgba(255,246,225,0.5)'; g.lineWidth = 1.5;
      g.strokeRect(i * s + 4, j * s + 4, s - 8, s - 8);
    }
  });

  // ── 베란다 바닥 (밝은 석재)
  T.verandaFloor = tex(512, 512, (g, w, h) => {
    const r = rng(31);
    g.fillStyle = '#e9dcc8'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const s = w / 3;
      g.fillStyle = (i + j) % 2 ? '#efe4d2' : '#e3d3ba';
      g.fillRect(i * s + 3, j * s + 3, s - 6, s - 6);
      for (let k = 0; k < 30; k++) {
        g.fillStyle = `rgba(150,130,105,${0.04 + r() * 0.06})`;
        g.beginPath(); g.arc(i * s + r() * s, j * s + r() * s, 0.8 + r() * 2.4, 0, 7); g.fill();
      }
    }
    g.strokeStyle = 'rgba(150,130,105,0.55)'; g.lineWidth = 3;
    for (let i = 0; i <= 3; i++) { g.beginPath(); g.moveTo(i * w / 3, 0); g.lineTo(i * w / 3, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 3); g.lineTo(w, i * h / 3); g.stroke(); }
  });

  // ── 벽지 (따뜻한 크림/살구)
  T.wallCream = tex(256, 256, (g, w, h) => {
    const r = rng(41);
    g.fillStyle = '#f0d5b0'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${r() > 0.5 ? '255,255,250' : '190,160,120'},${0.03 + r() * 0.05})`;
      g.fillRect(r() * w, r() * h, 1.5 + r() * 2, 1.5 + r() * 2);
    }
    // 은은한 세로 줄무늬
    g.fillStyle = 'rgba(255,252,242,0.28)';
    for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 12, h);
  });
  T.wallPeach = tex(256, 256, (g, w, h) => {
    const r = rng(43);
    g.fillStyle = '#f2c39c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 800; i++) {
      g.fillStyle = `rgba(${r() > 0.5 ? '255,245,230' : '200,150,110'},${0.03 + r() * 0.05})`;
      g.fillRect(r() * w, r() * h, 2, 2);
    }
  });
  T.wallSage = tex(256, 256, (g, w, h) => {
    const r = rng(47);
    g.fillStyle = '#c9d6b4'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 800; i++) {
      g.fillStyle = `rgba(${r() > 0.5 ? '250,252,240' : '140,155,110'},${0.03 + r() * 0.05})`;
      g.fillRect(r() * w, r() * h, 2, 2);
    }
  });

  // ── 거실 러그
  T.rug = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#e9c9a3'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c96f45'; g.lineWidth = 22; g.strokeRect(18, 18, w - 36, h - 36);
    g.strokeStyle = '#fff3df'; g.lineWidth = 8; g.strokeRect(44, 44, w - 88, h - 88);
    g.strokeStyle = '#7d8f62'; g.lineWidth = 6; g.strokeRect(58, 58, w - 116, h - 116);
    // 마름모 패턴
    g.save(); g.translate(w / 2, h / 2);
    for (let i = 0; i < 5; i++) {
      g.rotate(Math.PI / 4); g.strokeStyle = i % 2 ? '#c96f45' : '#7d8f62'; g.lineWidth = 6;
      const s = 70 + i * 30; g.strokeRect(-s, -s, s * 2, s * 2);
    }
    g.restore();
    // 발바닥 무늬
    const paw = (x, y, s, c) => {
      g.fillStyle = c;
      g.beginPath(); g.ellipse(x, y + s * 0.25, s * 0.42, s * 0.34, 0, 0, 7); g.fill();
      for (let k = 0; k < 4; k++) {
        const a = -0.9 + k * 0.6;
        g.beginPath(); g.ellipse(x + Math.sin(a) * s * 0.55, y - Math.cos(a) * s * 0.42 + s * 0.1, s * 0.16, s * 0.2, a, 0, 7); g.fill();
      }
    };
    paw(w * 0.26, h * 0.27, 24, 'rgba(201,111,69,0.55)');
    paw(w * 0.74, h * 0.72, 24, 'rgba(201,111,69,0.55)');
    paw(w * 0.72, h * 0.26, 18, 'rgba(125,143,98,0.55)');
    paw(w * 0.28, h * 0.73, 18, 'rgba(125,143,98,0.55)');
    // 섬유 질감
    const r = rng(55);
    for (let i = 0; i < 4000; i++) {
      g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '90,60,30'},${0.03 + r() * 0.05})`;
      g.fillRect(r() * w, r() * h, 2.5, 1);
    }
  });

  // ── 서재 러그 (청록)
  T.rugStudy = tex(256, 256, (g, w, h) => {
    g.fillStyle = '#6f9a94'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#f3e4c8'; g.lineWidth = 10; g.strokeRect(10, 10, w - 20, h - 20);
    g.strokeStyle = '#d9b56b'; g.lineWidth = 4; g.strokeRect(24, 24, w - 48, h - 48);
    for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) {
      if ((i + j) % 2) continue;
      g.fillStyle = 'rgba(243,228,200,0.5)';
      g.save(); g.translate(40 + i * 22, 40 + j * 22); g.rotate(Math.PI / 4); g.fillRect(-4, -4, 8, 8); g.restore();
    }
  });

  // ── 소파 패브릭
  T.fabric = tex(256, 256, (g, w, h) => {
    const r = rng(61);
    g.fillStyle = '#e8d7bd'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) { g.fillStyle = `rgba(120,95,65,${0.03 + r() * 0.05})`; g.fillRect(0, y, w, 1.4); }
    for (let x = 0; x < w; x += 3) { g.fillStyle = `rgba(255,255,245,${0.04 + r() * 0.05})`; g.fillRect(x, 0, 1.4, h); }
  });

  // ── 골판지 택배 상자
  T.cardboard = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#c6935b'; g.fillRect(0, 0, w, h);
    const r = rng(71);
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '230,190,140' : '120,80,40'},${0.05 + r() * 0.05})`; g.fillRect(r() * w, r() * h, 22 + r() * 40, 2); }
    // 테이프
    g.fillStyle = 'rgba(222,196,150,0.85)'; g.fillRect(0, h * 0.44, w, h * 0.12);
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, h * 0.45, w, 5);
    // 인쇄
    g.fillStyle = '#5d3a1c';
    g.font = 'bold 54px "Noto Sans CJK KR", sans-serif'; g.textAlign = 'center';
    g.fillText('치즈 취급주의', w / 2, h * 0.34);
    g.font = 'bold 26px "Noto Sans CJK KR", sans-serif';
    g.fillText('▲ 이쪽이 위예요 · 고양이 조심 ▼', w / 2, h * 0.72);
    // 발바닥 로고
    g.fillStyle = '#8a5a2b';
    g.beginPath(); g.ellipse(w * 0.82, h * 0.24, 22, 17, 0, 0, 7); g.fill();
    for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(w * 0.82 + Math.sin(-0.9 + k * 0.6) * 26, h * 0.24 - 24, 8, 10, 0, 0, 7); g.fill(); }
  });

  // ── 책등 (책장)
  T.books = tex(512, 256, (g, w, h) => {
    const r = rng(83);
    const cols = ['#c0503a', '#3f6f8a', '#d9a441', '#5d7a4a', '#8a5a7a', '#e07a3f', '#4a5a7a', '#b08a5a', '#6b8e8a'];
    let x = 0;
    while (x < w) {
      const bw = 16 + r() * 26;
      const bh = h * (0.72 + r() * 0.26);
      g.fillStyle = cols[Math.floor(r() * cols.length)];
      g.fillRect(x, h - bh, bw - 2, bh);
      g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(x + bw - 6, h - bh, 4, bh);
      g.fillStyle = 'rgba(255,240,210,0.75)'; g.fillRect(x + 3, h - bh * 0.75, bw - 8, 4);
      g.fillRect(x + 3, h - bh * 0.5, bw - 8, 3);
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x + 1, h - bh, 3, bh);
      x += bw;
    }
    g.fillStyle = '#7a5230'; g.fillRect(0, h - 8, w, 8);
  });

  // ── 냉장고 문 (자석·메모)
  T.fridge = tex(512, 768, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#eef1f2'); gr.addColorStop(0.45, '#d9dfe2'); gr.addColorStop(1, '#c4ccd1');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, i * 20, w, 2); }
    // 자석 메모
    g.save(); g.translate(w * 0.5, h * 0.56); g.rotate(-0.05);
    g.fillStyle = '#fffdf0'; g.fillRect(-130, -90, 260, 180);
    g.strokeStyle = '#e0d7b8'; g.lineWidth = 3; g.strokeRect(-130, -90, 260, 180);
    g.fillStyle = '#e5533d'; g.beginPath(); g.arc(0, -86, 16, 0, 7); g.fill();
    g.fillStyle = '#5b3a24'; g.font = 'bold 34px "Noto Sans CJK KR", sans-serif'; g.textAlign = 'center';
    g.fillText('치즈 밥 주는 날!', 0, -26);
    g.font = '24px "Noto Sans CJK KR", sans-serif';
    g.fillText('오늘 16:30 참치캔 🐟', 0, 14);
    g.fillText('간식 사다 놓기', 0, 48);
    g.restore();
    // 아이 그림
    g.save(); g.translate(w * 0.28, h * 0.36); g.rotate(0.07);
    g.fillStyle = '#fff'; g.fillRect(-70, -56, 140, 112);
    g.fillStyle = '#8fd3f4'; g.fillRect(-64, -50, 128, 60);
    g.fillStyle = '#ffd166'; g.beginPath(); g.arc(20, -34, 18, 0, 7); g.fill();
    g.fillStyle = '#f0913a'; g.beginPath(); g.ellipse(-16, 2, 30, 16, 0, 0, 7); g.fill();
    g.beginPath(); g.arc(10, -10, 14, 0, 7); g.fill();
    g.beginPath(); g.moveTo(0, -20); g.lineTo(4, -34); g.lineTo(10, -22); g.fill();
    g.beginPath(); g.moveTo(14, -22); g.lineTo(22, -32); g.lineTo(22, -16); g.fill();
    g.fillStyle = '#5b3a24'; g.fillRect(-64, 34, 128, 3);
    g.restore();
    // 자석들
    const mag = (x, y, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, 15, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.4)'; g.beginPath(); g.arc(x - 5, y - 5, 5, 0, 7); g.fill(); };
    mag(w * 0.68, h * 0.3, '#e5533d'); mag(w * 0.78, h * 0.33, '#3f8f7a'); mag(w * 0.22, h * 0.62, '#f0b93a'); mag(w * 0.6, h * 0.75, '#7b6fc9');
    // 손잡이 그림자
    g.fillStyle = 'rgba(70,80,90,0.25)'; g.fillRect(w - 70, h * 0.28, 12, h * 0.4);
  });

  // ── 대리석 조리대
  T.marble = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#f5f1ea'; g.fillRect(0, 0, w, h);
    const r = rng(97);
    g.strokeStyle = 'rgba(160,155,150,0.4)';
    for (let k = 0; k < 12; k++) {
      g.lineWidth = 1 + r() * 2.5;
      g.beginPath();
      let x = r() * w, y = r() * h;
      g.moveTo(x, y);
      for (let s = 0; s < 6; s++) { x += 30 + r() * 60; y += (r() - 0.5) * 70; g.lineTo(x, y); }
      g.stroke();
    }
    g.fillStyle = 'rgba(220,210,195,0.25)';
    for (let i = 0; i < 20; i++) { g.beginPath(); g.ellipse(r() * w, r() * h, 40 + r() * 70, 20 + r() * 30, r() * 3, 0, 7); g.fill(); }
  });

  // ── 잔디
  T.grass = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#7fb24a'; g.fillRect(0, 0, w, h);
    const r = rng(101);
    for (let i = 0; i < 7000; i++) {
      const x = r() * w, y = r() * h;
      const c = ['#6a9e3a', '#93c65a', '#5d8f34', '#a6d46c', '#86b84e'][Math.floor(r() * 5)];
      g.strokeStyle = c; g.lineWidth = 1.5 + r();
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y - 4 - r() * 6); g.stroke();
    }
    // 클로버/들꽃
    for (let i = 0; i < 40; i++) {
      g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.75)' : 'rgba(255,220,90,0.8)';
      g.beginPath(); g.arc(r() * w, r() * h, 2 + r() * 2, 0, 7); g.fill();
    }
  });

  // ── 하늘 (따스한 오후)
  T.sky = tex(1024, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#6fa8e8');
    gr.addColorStop(0.35, '#9cc6f2');
    gr.addColorStop(0.62, '#ffe3b3');
    gr.addColorStop(0.8, '#ffc987');
    gr.addColorStop(1, '#ffb877');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // 구름
    const cloud = (cx, cy, s, a) => {
      g.fillStyle = `rgba(255,250,240,${a})`;
      for (let k = 0; k < 7; k++) {
        g.beginPath();
        g.ellipse(cx + (k - 3) * s * 0.34, cy + Math.sin(k * 1.7) * s * 0.12, s * (0.3 + (k % 3) * 0.08), s * 0.2, 0, 0, 7);
        g.fill();
      }
    };
    cloud(w * 0.16, h * 0.34, 110, 0.8); cloud(w * 0.52, h * 0.26, 140, 0.7); cloud(w * 0.82, h * 0.4, 100, 0.85);
    cloud(w * 0.34, h * 0.5, 80, 0.55); cloud(w * 0.7, h * 0.55, 90, 0.5);
  }, { clamp: true });

  // ── 베란다 밖 / 서쪽 창문 풍경 (밝은 정원 보케)
  T.windowView = tex(512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#bfe0ff'); gr.addColorStop(0.5, '#ffe7bd'); gr.addColorStop(1, '#ffcf8e');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const r = rng(113);
    // 나뭇잎 실루엣
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(${80 + r() * 40},${130 + r() * 50},${50 + r() * 30},${0.45 + r() * 0.3})`;
      g.beginPath(); g.ellipse(r() * w, h * 0.45 + r() * h * 0.5, 30 + r() * 60, 22 + r() * 40, r() * 3, 0, 7); g.fill();
    }
    for (let i = 0; i < 16; i++) {
      g.fillStyle = `rgba(255,244,200,${0.35 + r() * 0.4})`;
      g.beginPath(); g.arc(r() * w, r() * h * 0.7, 4 + r() * 16, 0, 7); g.fill();
    }
  }, { clamp: true });

  // ── 커튼 (살구빛 쉬폰 줄무늬 — 벽과 구분되게)
  T.curtain = tex(256, 512, (g, w, h) => {
    g.fillStyle = '#ffdcc0'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      const gr = g.createLinearGradient(x, 0, x + 32, 0);
      gr.addColorStop(0, 'rgba(255,245,232,0.85)'); gr.addColorStop(0.45, 'rgba(244,170,120,0.55)'); gr.addColorStop(0.7, 'rgba(255,235,215,0.7)'); gr.addColorStop(1, 'rgba(232,150,105,0.5)');
      g.fillStyle = gr; g.fillRect(x, 0, 32, h);
    }
    // 작은 꽃점 무늬
    for (let y = 36; y < h; y += 84) for (let x = 16; x < w; x += 64) {
      g.fillStyle = 'rgba(255,255,245,0.85)'; g.beginPath(); g.arc(x + (y % 168 ? 16 : 0), y, 5, 0, 7); g.fill();
      g.fillStyle = 'rgba(240,138,46,0.55)'; g.beginPath(); g.arc(x + (y % 168 ? 16 : 0), y, 2.2, 0, 7); g.fill();
    }
    g.fillStyle = 'rgba(214,120,80,0.35)'; g.fillRect(0, 0, w, 14);
  });

  // ── TV 화면 (냥냥 채널 — 노을 풍경)
  T.tvScreen = tex(512, 288, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#ff9a5c'); gr.addColorStop(0.55, '#ffd28a'); gr.addColorStop(1, '#7a4b8a');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(w * 0.7, h * 0.52, 52, 0, 7); g.fill();
    g.fillStyle = '#5b3a5e';
    g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.72); g.lineTo(w * 0.2, h * 0.6); g.lineTo(w * 0.42, h * 0.76); g.lineTo(w * 0.62, h * 0.64); g.lineTo(w, h * 0.78); g.lineTo(w, h); g.fill();
    // 고양이 실루엣
    g.fillStyle = '#3a2430';
    g.beginPath(); g.ellipse(w * 0.42, h * 0.82, 34, 22, 0, 0, 7); g.fill();
    g.beginPath(); g.arc(w * 0.38, h * 0.72, 16, 0, 7); g.fill();
    g.beginPath(); g.moveTo(w * 0.355, h * 0.71); g.lineTo(w * 0.35, h * 0.65); g.lineTo(w * 0.38, h * 0.7); g.fill();
    g.beginPath(); g.moveTo(w * 0.39, h * 0.7); g.lineTo(w * 0.41, h * 0.65); g.lineTo(w * 0.41, h * 0.72); g.fill();
    g.beginPath(); g.ellipse(w * 0.46, h * 0.86, 6, 26, 0.6, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 26px "Noto Sans CJK KR", sans-serif'; g.textAlign = 'left';
    g.fillText('🐾 냥냥 TV · 노을 산책', 18, 38);
  }, { clamp: true });

  // ── 노트북 화면 (집사 일정)
  T.laptopScreen = tex(512, 320, (g, w, h) => {
    g.fillStyle = '#f7f4ec'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#3f6f8a'; g.fillRect(0, 0, w, 44);
    g.fillStyle = '#fff'; g.font = 'bold 22px "Noto Sans CJK KR", sans-serif'; g.fillText('📋 오늘의 집사 일정', 16, 30);
    g.fillStyle = '#3b2416'; g.font = '20px "Noto Sans CJK KR", sans-serif';
    const lines = ['09:00 치즈 밥 주기 (참치캔!)', '11:00 거실 청소', '14:00 택배 받기 📦', '15:30 화분 물 주기 🪴', '16:30 치즈 간식 + 산책?', '18:00 저녁 준비'];
    lines.forEach((l, i) => { g.fillText(l, 22, 86 + i * 38); g.strokeStyle = '#ddd'; g.beginPath(); g.moveTo(22, 96 + i * 38); g.lineTo(w - 22, 96 + i * 38); g.stroke(); });
    g.save(); g.translate(w - 86, h - 66); g.rotate(-0.12);
    g.fillStyle = '#ffe08a'; g.fillRect(-60, -40, 120, 80);
    g.fillStyle = '#a0662b'; g.font = 'bold 18px "Noto Sans CJK KR", sans-serif'; g.textAlign = 'center';
    g.fillText('냉장고 위', 0, -8); g.fillText('비밀 간식!', 0, 16);
    g.restore();
  }, { clamp: true });

  // ── 액자 그림 3종
  const painting = (draw) => tex(256, 200, draw, { clamp: true });
  T.painting1 = painting((g, w, h) => {
    g.fillStyle = '#bfe0f5'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffe08a'; g.beginPath(); g.arc(w * 0.75, h * 0.3, 32, 0, 7); g.fill();
    g.fillStyle = '#8fbf6a'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.62); g.quadraticCurveTo(w * 0.3, h * 0.42, w * 0.55, h * 0.66); g.quadraticCurveTo(w * 0.8, h * 0.5, w, h * 0.68); g.lineTo(w, h); g.fill();
    g.fillStyle = '#fff'; g.fillRect(w * 0.38, h * 0.52, 46, 38); g.fillStyle = '#e5533d'; g.beginPath(); g.moveTo(w * 0.36, h * 0.52); g.lineTo(w * 0.47, h * 0.38); g.lineTo(w * 0.58, h * 0.52); g.fill();
  });
  T.painting2 = painting((g, w, h) => {
    g.fillStyle = '#f7e3c8'; g.fillRect(0, 0, w, h);
    // 고양이 초상화
    g.fillStyle = '#f0913a'; g.beginPath(); g.ellipse(w * 0.5, h * 0.7, 56, 42, 0, 0, 7); g.fill();
    g.beginPath(); g.arc(w * 0.5, h * 0.42, 44, 0, 7); g.fill();
    g.beginPath(); g.moveTo(w * 0.4, h * 0.36); g.lineTo(w * 0.42, h * 0.14); g.lineTo(w * 0.52, h * 0.3); g.fill();
    g.beginPath(); g.moveTo(w * 0.6, h * 0.36); g.lineTo(w * 0.58, h * 0.14); g.lineTo(w * 0.48, h * 0.3); g.fill();
    g.fillStyle = '#c76a1e'; for (let i = 0; i < 3; i++) g.fillRect(w * 0.47, h * 0.26 + i * 9, w * 0.08, 4);
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(w * 0.5, h * 0.52, 17, 12, 0, 0, 7); g.fill();
    g.fillStyle = '#3b7a4a'; g.beginPath(); g.arc(w * 0.43, h * 0.4, 7, 0, 7); g.fill(); g.beginPath(); g.arc(w * 0.57, h * 0.4, 7, 0, 7); g.fill();
    g.fillStyle = '#f28ca0'; g.beginPath(); g.moveTo(w * 0.47, h * 0.48); g.lineTo(w * 0.53, h * 0.48); g.lineTo(w * 0.5, h * 0.52); g.fill();
    g.strokeStyle = '#5b3a24'; g.lineWidth = 3; g.beginPath(); g.moveTo(w * 0.44, h * 0.55); g.quadraticCurveTo(w * 0.5, h * 0.6, w * 0.56, h * 0.55); g.stroke();
  });
  T.painting3 = painting((g, w, h) => {
    g.fillStyle = '#2e4a6a'; g.fillRect(0, 0, w, h);
    const r = rng(131);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,${220 + r() * 30},${160 + r() * 60},${0.4 + r() * 0.6})`; g.beginPath(); g.arc(r() * w, r() * h * 0.7, 1 + r() * 2.4, 0, 7); g.fill(); }
    g.fillStyle = '#ffd28a'; g.beginPath(); g.arc(w * 0.5, h * 0.68, 34, 0, 7); g.fill();
    g.fillStyle = '#203650'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.72); g.lineTo(w * 0.3, h * 0.8); g.lineTo(w * 0.55, h * 0.7); g.lineTo(w, h * 0.82); g.lineTo(w, h); g.fill();
  });

  // ── 고양이 줄무늬 (주황 태비)
  T.catStripe = tex(256, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#f6a04a'); gr.addColorStop(0.5, '#ef8c32'); gr.addColorStop(1, '#e07c26');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // 부드러운 털 결
    const r = rng(139);
    for (let i = 0; i < 900; i++) { g.strokeStyle = `rgba(${r() > 0.5 ? '255,205,140' : '180,90,30'},${0.1 + r() * 0.1})`; g.lineWidth = 1; const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 2, y + 6); g.stroke(); }
    // 진한 줄무늬 밴드 (v 방향 반복)
    g.fillStyle = 'rgba(178,86,22,0.85)';
    for (let y = 16; y < h; y += 64) {
      g.beginPath();
      g.moveTo(0, y + 12);
      for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.05) * 5 + Math.sin(x * 0.11) * 3);
      g.lineTo(w, y + 30);
      for (let x = w; x >= 0; x -= 16) g.lineTo(x, y + 18 + Math.sin(x * 0.05) * 5);
      g.closePath(); g.fill();
    }
  });

  // ── 금붕어 비늘
  T.fishScales = tex(256, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#ffb347'); gr.addColorStop(0.5, '#ff8a1f'); gr.addColorStop(1, '#f26a10');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,240,200,0.5)'; g.lineWidth = 2;
    for (let y = 8; y < h; y += 18) for (let x = (y / 18 % 2) * 12; x < w; x += 24) { g.beginPath(); g.arc(x, y, 11, 0.1, Math.PI - 0.1); g.stroke(); }
    g.fillStyle = 'rgba(255,255,220,0.35)'; g.beginPath(); g.ellipse(w * 0.4, h * 0.25, 70, 12, 0, 0, 7); g.fill();
  });

  // ── 방충망
  T.mesh = tex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = 'rgba(70,80,90,0.75)'; g.lineWidth = 2;
    for (let i = 0; i <= w; i += 8) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke();
    }
  });

  // ── 강아지 인형 패브릭
  T.plush = tex(128, 128, (g, w, h) => {
    g.fillStyle = '#f2dfc2'; g.fillRect(0, 0, w, h);
    const r = rng(149);
    for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '255,250,235' : '180,150,110'},${0.08 + r() * 0.08})`; g.fillRect(r() * w, r() * h, 3, 1.5); }
  });

  // ── 가구용 원목 결 (색은 material.color 로 틴트)
  T.woodGrain = tex(256, 256, (g, w, h) => {
    g.fillStyle = '#e8d2b4'; g.fillRect(0, 0, w, h);
    const r = rng(151);
    for (let i = 0; i < 46; i++) {
      const x0 = r() * w;
      g.strokeStyle = `rgba(120,80,40,${0.08 + r() * 0.16})`; g.lineWidth = 1 + r() * 2.6;
      g.beginPath();
      for (let y = 0; y <= h; y += 16) { const x = x0 + Math.sin(y * 0.035 + i * 1.7) * 7 + Math.sin(y * 0.011 + i) * 3; if (y === 0) g.moveTo(x, y); else g.lineTo(x, y); }
      g.stroke();
    }
    for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(150,105,60,0.12)'; g.beginPath(); g.ellipse(r() * w, r() * h, 10 + r() * 14, 4 + r() * 6, 0.7, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(255,245,225,0.22)'; g.fillRect(0, 0, w, 22);
  });

  // ── 원목 마루 roughnessMap (판자는 윤기, 이음새는 매트)
  T.woodFloorRough = tex(512, 512, (g, w, h) => {
    const r = rng(157);
    const rows = 6, ph = h / rows;
    for (let i = 0; i < rows; i++) {
      const v = 105 + Math.floor(r() * 46);
      g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, i * ph, w, ph);
      for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(180,180,180,${0.1 + r() * 0.15})`; g.fillRect(0, i * ph + r() * ph, w, 1.4); }
      g.fillStyle = 'rgb(242,242,242)'; g.fillRect(0, i * ph - 1, w, 3);
      const seam = r() * w; g.fillRect(seam, i * ph, 2.6, ph);
    }
  });

  // ── 타일 roughnessMap (줄눈은 매트, 타일은 유약 광택)
  T.tileRough = tex(512, 512, (g, w, h) => {
    const r = rng(163);
    const n = 4, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = 62 + Math.floor(r() * 34);
      g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(i * s, j * s, s, s);
      for (let k = 0; k < 24; k++) { g.fillStyle = `rgba(140,140,140,${0.08 + r() * 0.12})`; g.fillRect(i * s + r() * s, j * s + r() * s, 2, 2); }
      g.fillStyle = 'rgb(235,235,235)'; g.fillRect(i * s, j * s, s, 7); g.fillRect(i * s, j * s, 7, s);
    }
  });

  // ── 대리석 roughnessMap
  T.marbleRough = tex(256, 256, (g, w, h) => {
    const r = rng(167);
    g.fillStyle = 'rgb(58,58,58)'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgb(150,150,150)';
    for (let k = 0; k < 9; k++) { g.lineWidth = 1 + r() * 2; g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y); for (let s = 0; s < 5; s++) { x += 18 + r() * 30; y += (r() - 0.5) * 34; g.lineTo(x, y); } g.stroke(); }
  });

  // ── 수박/과일 그림 그릇용, 라벨
  T.tuna = tex(128, 128, (g, w, h) => {
    g.fillStyle = '#3f7fb5'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(w / 2, h * 0.5, 34, 20, 0, 0, 7); g.fill();
    g.fillStyle = '#e5533d'; g.beginPath(); g.ellipse(w / 2, h * 0.5, 22, 10, 0, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 18px "Noto Sans CJK KR", sans-serif'; g.textAlign = 'center';
    g.fillText('참치', w / 2, 30);
  });

  return T;
}
