// Web Audio 레이어드 합성 — 현실적인 고양이·발소리·물리음·공간 앰비언스 (외부 파일 0)
export class CatAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.noiseBuf = null;
    this.amb = null;
    this._birdTimer = null;
    this._bubbleTimer = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.6;
      // 살짝 따뜻하게: 마스터 컴프레서
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.18;
      this.master.connect(comp).connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 1.5);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    } catch (e) { this.ctx = null; }
    return this.ctx;
  }

  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.6; }
  toggleMute() { this.setMuted(!this.muted); return this.muted; }

  // ── 기본 신스 블록 ──────────────────────────
  tone(freq, dur, { type = 'sine', vol = 0.2, delay = 0, slide = null, attack = 0.006, hold = 0.0, filter = null } = {}) {
    const c = this.ensure(); if (!c) return;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator(); const g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    if (hold > 0) g.gain.setValueAtTime(vol, t0 + Math.min(dur * 0.85, attack + hold));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node = o;
    if (filter) {
      const f = c.createBiquadFilter(); f.type = filter.type || 'lowpass'; f.frequency.value = filter.freq || 800; f.Q.value = filter.q || 0.8;
      node.connect(f); node = f;
    }
    node.connect(g).connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }

  noise(dur, { vol = 0.2, freq = 1200, q = 1, delay = 0, type = 'bandpass', slide = null, attack = 0.006, hold = 0 } = {}) {
    const c = this.ensure(); if (!c || !this.noiseBuf) return;
    const t0 = c.currentTime + delay;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
    if (slide) f.frequency.exponentialRampToValueAtTime(Math.max(40, slide), t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    if (hold > 0) g.gain.setValueAtTime(vol, t0 + Math.min(dur * 0.9, attack + hold));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0, Math.random()); src.stop(t0 + dur + 0.04);
  }

  // ── 고양이 발소리 (바닥 재질별) ──────────────
  footstep(run = false, surf = 'wood') {
    const v = run ? 0.2 : 0.12;
    const rnd = 0.92 + Math.random() * 0.16;
    if (surf === 'tile') {
      // 또각! 단단한 유약 타일
      this.tone(430 * rnd, 0.045, { type: 'sine', vol: v * 0.9, slide: 250 });
      this.noise(0.028, { vol: v * 0.8, freq: 2600 * rnd, q: 2.2, type: 'bandpass' });
      this.tone(1350 * rnd, 0.03, { type: 'triangle', vol: v * 0.22, slide: 900 });
    } else if (surf === 'rug' || surf === 'sofa' || surf === 'bed' || surf === 'fabric') {
      // 푸슥… 푹신한 패브릭
      this.noise(run ? 0.085 : 0.1, { vol: v * 0.85, freq: 380 * rnd, q: 0.6, type: 'lowpass', attack: 0.015 });
      this.tone(run ? 92 : 78, 0.09, { type: 'sine', vol: v * 0.75, slide: 48 });
      this.noise(0.05, { vol: v * 0.22, freq: 1700, q: 0.8, type: 'bandpass', attack: 0.02 });
    } else if (surf === 'stone') {
      this.tone(300 * rnd, 0.05, { type: 'sine', vol: v * 0.8, slide: 170 });
      this.noise(0.035, { vol: v * 0.55, freq: 1500 * rnd, q: 1.1, type: 'bandpass' });
    } else {
      // 원목 마루: 가벼운 톡톡 (울림 + 나무 결 노크)
      this.tone(run ? 132 : 112, 0.075, { type: 'sine', vol: v * 1.0, slide: run ? 68 : 58 });
      this.tone(330 * rnd, 0.035, { type: 'triangle', vol: v * 0.3, slide: 210 });
      this.noise(0.03, { vol: v * 0.42, freq: 1100 * rnd, q: 1.6, type: 'bandpass' });
    }
  }

  land(surf = 'wood') {
    const soft = surf === 'rug' || surf === 'sofa' || surf === 'bed' || surf === 'fabric';
    if (soft) {
      // 푹— 폭신한 쿠션 착지
      this.tone(66, 0.2, { type: 'sine', vol: 0.3, slide: 38, attack: 0.012 });
      this.noise(0.2, { vol: 0.24, freq: 420, q: 0.55, type: 'lowpass', attack: 0.02 });
      this.noise(0.12, { vol: 0.1, freq: 1600, q: 0.7, type: 'bandpass', attack: 0.03 });
    } else {
      this.tone(84, 0.13, { type: 'sine', vol: 0.26, slide: 44 });
      this.noise(0.07, { vol: 0.14, freq: surf === 'tile' ? 1900 : 650, q: 1.0, type: 'bandpass' });
      this.tone(190, 0.05, { type: 'triangle', vol: 0.09, slide: 110 });
    }
  }

  jump() {
    this.tone(280, 0.15, { type: 'sine', vol: 0.13, slide: 640 });
    this.noise(0.09, { vol: 0.06, freq: 1400, q: 0.8, slide: 2600 });
  }

  // ── 현실적인 고양이 야옹 (다중 포먼트 + 피치 벤드 + 숨결) ──
  meow(pitch = 1, vol = 0.22) {
    const c = this.ensure(); if (!c) return;
    const t0 = c.currentTime;
    const dur = 0.52 + Math.random() * 0.1;
    const base = 470 * pitch * (0.96 + Math.random() * 0.08);
    const out = c.createGain();
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.exponentialRampToValueAtTime(vol, t0 + 0.07);
    out.gain.setValueAtTime(vol * 0.92, t0 + dur * 0.45);
    out.gain.exponentialRampToValueAtTime(vol * 0.5, t0 + dur * 0.8);
    out.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.06);
    out.connect(this.master);

    // 배음 소스 2개 (톱니 + 삼각, 살짝 디튠)
    const o1 = c.createOscillator(); o1.type = 'sawtooth';
    const o2 = c.createOscillator(); o2.type = 'triangle';
    for (const o of [o1, o2]) {
      const k = o === o1 ? 1 : 1.006;
      o.frequency.setValueAtTime(base * 0.78 * k, t0);
      o.frequency.linearRampToValueAtTime(base * 1.28 * k, t0 + dur * 0.22);
      o.frequency.linearRampToValueAtTime(base * 1.1 * k, t0 + dur * 0.5);
      o.frequency.linearRampToValueAtTime(base * 0.72 * k, t0 + dur);
    }
    // 비브라토
    const lfo = c.createOscillator(); lfo.frequency.value = 5.6 + Math.random() * 1.2;
    const lg = c.createGain(); lg.gain.value = base * 0.018;
    lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);

    // 포먼트 밴드 3개 (고양이 '야-옹' 모음)
    const mkFormant = (freq, q, gainVal) => {
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(freq * (0.85 + pitch * 0.12), t0); f.Q.value = q;
      f.frequency.linearRampToValueAtTime(freq * 1.12, t0 + dur * 0.3);
      f.frequency.linearRampToValueAtTime(freq * 0.86, t0 + dur);
      const g = c.createGain(); g.gain.value = gainVal;
      f.connect(g).connect(out);
      return f;
    };
    const f1 = mkFormant(760, 4.5, 1.0);
    const f2 = mkFormant(1750, 6.0, 0.62);
    const f3 = mkFormant(2950, 7.0, 0.3);
    const srcGain = c.createGain(); srcGain.gain.value = 0.55;
    o1.connect(srcGain); o2.connect(srcGain);
    srcGain.connect(f1); srcGain.connect(f2); srcGain.connect(f3);
    // 숨결 노이즈 (고음역, 부드럽게)
    const br = c.createBufferSource(); br.buffer = this.noiseBuf; br.loop = true;
    const bf = c.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 3200; bf.Q.value = 0.9;
    const bg = c.createGain(); bg.gain.setValueAtTime(0.0001, t0); bg.gain.exponentialRampToValueAtTime(vol * 0.14, t0 + 0.1); bg.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    br.connect(bf).connect(bg).connect(this.master);

    o1.start(t0); o2.start(t0); lfo.start(t0); br.start(t0, Math.random());
    o1.stop(t0 + dur + 0.1); o2.stop(t0 + dur + 0.1); lfo.stop(t0 + dur + 0.1); br.stop(t0 + dur + 0.1);
  }

  // ── 골골송 (낮은 맥동 + 부드러운 배음) ──
  purr(vol = 0.18, dur = 1.5) {
    const c = this.ensure(); if (!c) return;
    const t0 = c.currentTime;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 49;
    const o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 98;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320; lp.Q.value = 1.2;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.18); g.gain.setValueAtTime(vol, t0 + dur - 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    // 호흡 맥동 (들숨/날숨)
    const lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 23;
    const lg = c.createGain(); lg.gain.value = vol * 0.55;
    lfo.connect(lg); lg.connect(g.gain);
    const o2g = c.createGain(); o2g.gain.value = 0.4;
    o.connect(lp); o2.connect(o2g).connect(lp); lp.connect(g).connect(this.master);
    o.start(t0); o2.start(t0); lfo.start(t0); o.stop(t0 + dur + 0.1); o2.stop(t0 + dur + 0.1); lfo.stop(t0 + dur + 0.1);
  }

  // ── 냥펀치 스위시 ──
  punch() {
    this.noise(0.17, { vol: 0.32, freq: 2900, q: 1.6, slide: 380, type: 'bandpass', attack: 0.03 });
    this.noise(0.12, { vol: 0.14, freq: 900, q: 0.7, slide: 300, type: 'lowpass', delay: 0.01 });
    this.tone(140, 0.12, { type: 'sine', vol: 0.14, slide: 70, delay: 0.03 });
  }

  // ── 도자기/유리 쨍그랑 + 잔여 바운스 ──
  crash(kind = 'glass') {
    if (kind === 'soft') {
      this.tone(105, 0.11, { type: 'sine', vol: 0.14, slide: 55 });
      this.noise(0.09, { vol: 0.14, freq: 650, q: 0.8, type: 'lowpass' });
      return;
    }
    if (kind === 'metal') {
      this.tone(690, 0.34, { type: 'square', vol: 0.05 });
      this.tone(1030, 0.3, { type: 'triangle', vol: 0.09 });
      this.tone(1730, 0.22, { type: 'sine', vol: 0.05 });
      this.noise(0.12, { vol: 0.13, freq: 2800, q: 2.2 });
      this.tone(210, 0.1, { type: 'sine', vol: 0.1, slide: 120, delay: 0.08 });
      this.tone(660, 0.14, { type: 'triangle', vol: 0.05, delay: 0.2 });
      this.tone(700, 0.1, { type: 'triangle', vol: 0.03, delay: 0.34 });
      return;
    }
    // 세라믹/유리: 비조화 배음 여러 개 + 노이즈 파열 + 데구루루 바운스
    const partials = [1650, 2130, 2740, 3380, 4120, 4980];
    for (let i = 0; i < partials.length; i++) {
      const f = partials[i] * (0.94 + Math.random() * 0.12);
      this.tone(f, 0.22 + Math.random() * 0.25, { type: 'sine', vol: 0.075 + Math.random() * 0.035, delay: i * 0.008, slide: f * (0.82 + Math.random() * 0.1) });
    }
    this.noise(0.2, { vol: 0.24, freq: 3800, q: 1.8, slide: 1500 });
    this.tone(120, 0.12, { type: 'sine', vol: 0.16, slide: 55 });
    // 잔여 바운스 (다닥-다닥)
    for (let b = 0; b < 3; b++) {
      const d = 0.13 + b * 0.13 + Math.random() * 0.03;
      this.tone(2600 + Math.random() * 1600, 0.09, { type: 'sine', vol: 0.045 - b * 0.012, delay: d, slide: 1700 });
      this.noise(0.04, { vol: 0.05 - b * 0.013, freq: 4300, q: 2.2, delay: d });
    }
  }

  pickup() {
    this.tone(660, 0.11, { type: 'triangle', vol: 0.14 });
    this.tone(880, 0.13, { type: 'triangle', vol: 0.14, delay: 0.08 });
    this.tone(1320, 0.24, { type: 'triangle', vol: 0.13, delay: 0.16 });
    this.tone(2640, 0.3, { type: 'sine', vol: 0.05, delay: 0.16 });
  }

  denied() {
    this.tone(190, 0.1, { type: 'square', vol: 0.06, filter: { type: 'lowpass', freq: 600 } });
    this.tone(150, 0.16, { type: 'square', vol: 0.06, delay: 0.11, filter: { type: 'lowpass', freq: 500 } });
  }

  ui() { this.tone(640, 0.06, { type: 'triangle', vol: 0.1 }); }
  blip(pitch = 1) { this.tone(520 * pitch, 0.055, { type: 'triangle', vol: 0.065, slide: 690 * pitch }); }

  // ── 집사: 놀람 / 추격 긴장 / 잡힘 ──
  alert() {
    // "어?!" 숨 들이쉬는 소리 + 상승 경고
    this.noise(0.16, { vol: 0.16, freq: 1600, q: 1.4, slide: 3200, attack: 0.03 });
    this.tone(330, 0.16, { type: 'sawtooth', vol: 0.08, slide: 760, filter: { type: 'bandpass', freq: 900, q: 2 } });
    this.tone(880, 0.22, { type: 'square', vol: 0.05, delay: 0.13, slide: 560, filter: { type: 'lowpass', freq: 1400 } });
  }
  chase() {
    // 심장 박동 + 단조 긴장 스팅
    for (let i = 0; i < 2; i++) {
      this.tone(62, 0.16, { type: 'sine', vol: 0.26, delay: i * 0.26, slide: 40 });
      this.tone(52, 0.1, { type: 'sine', vol: 0.16, delay: i * 0.26 + 0.13, slide: 36 });
    }
    [392, 466, 392, 311].forEach((f, i) => this.tone(f, 0.14, { type: 'sawtooth', vol: 0.06, delay: 0.1 + i * 0.12, filter: { type: 'bandpass', freq: f * 2.2, q: 3 } }));
  }
  caught() {
    this.tone(70, 0.4, { type: 'sine', vol: 0.32, slide: 38 });
    this.noise(0.25, { vol: 0.2, freq: 500, q: 0.7, type: 'lowpass' });
    this.tone(420, 0.2, { type: 'sawtooth', vol: 0.1, slide: 180, delay: 0.05, filter: { type: 'bandpass', freq: 850, q: 2 } });
    this.tone(260, 0.34, { type: 'sawtooth', vol: 0.09, delay: 0.24, slide: 90 });
  }
  butlerStep(vol = 0.2) {
    this.tone(58, 0.11, { type: 'sine', vol: 0.22 * vol, slide: 38 });
    this.noise(0.08, { vol: 0.12 * vol, freq: 360, q: 0.6, type: 'lowpass' });
    this.noise(0.05, { vol: 0.06 * vol, freq: 1900, q: 1.2, type: 'bandpass' });
  }

  // ── 문/서랍/방충망 마찰 + 철컥 ──
  slide() {
    this.noise(0.55, { vol: 0.13, freq: 520, q: 0.7, slide: 2200, type: 'bandpass', attack: 0.05 });
    this.tone(180, 0.5, { type: 'sawtooth', vol: 0.025, slide: 260, filter: { type: 'bandpass', freq: 900, q: 4 } });
    this.tone(310, 0.14, { type: 'sine', vol: 0.08, delay: 0.5, slide: 440 });
  }
  unlock() {
    this.noise(0.04, { vol: 0.14, freq: 2500, q: 2.5 });
    this.tone(880, 0.05, { type: 'square', vol: 0.05 });
    this.tone(494, 0.16, { type: 'triangle', vol: 0.12, delay: 0.07 });
    this.tone(180, 0.08, { type: 'sine', vol: 0.12, delay: 0.07, slide: 110 });
  }

  bird() {
    const base = 1800 + Math.random() * 700;
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const b = base * (0.92 + Math.random() * 0.2);
      this.tone(b, 0.06, { type: 'sine', vol: 0.06, delay: i * 0.085, slide: b * 1.32, attack: 0.01 });
      this.tone(b * 1.1, 0.05, { type: 'sine', vol: 0.045, delay: i * 0.085 + 0.055, slide: b * 0.82, attack: 0.01 });
    }
  }
  bubble() {
    const f = 360 + Math.random() * 420;
    this.tone(f, 0.06, { type: 'sine', vol: 0.035, slide: f * 2.2, attack: 0.004 });
  }

  fanfare() {
    const notes = [523, 659, 784, 1047, 1319, 1047, 1319, 1568, 2093];
    notes.forEach((f, i) => {
      this.tone(f, 0.3, { type: 'triangle', vol: 0.15, delay: i * 0.13 });
      this.tone(f / 2, 0.34, { type: 'sine', vol: 0.1, delay: i * 0.13 });
      this.tone(f * 2, 0.2, { type: 'sine', vol: 0.035, delay: i * 0.13 });
    });
    this.noise(1.0, { vol: 0.045, freq: 6200, q: 0.7, delay: 0.2, attack: 0.2 });
  }

  // ── 공간 앰비언스 (바람·새소리·어항 기포·냉장고 험) ──
  startAmbience() {
    const c = this.ensure(); if (!c || this.amb) return;
    const g = c.createGain(); g.gain.value = 0.0001; g.connect(this.master);
    g.gain.exponentialRampToValueAtTime(0.9, c.currentTime + 1.2);

    // 1) 바람 (저역 노이즈 + 느린 LFO)
    const wind = c.createBufferSource(); wind.buffer = this.noiseBuf; wind.loop = true;
    const wf = c.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 420; wf.Q.value = 0.45;
    const wg = c.createGain(); wg.gain.value = 0.035;
    const wl = c.createOscillator(); wl.frequency.value = 0.13; const wlg = c.createGain(); wlg.gain.value = 0.02;
    wl.connect(wlg); wlg.connect(wg.gain);
    wind.connect(wf).connect(wg).connect(g); wind.start();
    // 2) 나뭇잎 바스락 (고역 노이즈, 느린 변조)
    const leaf = c.createBufferSource(); leaf.buffer = this.noiseBuf; leaf.loop = true; leaf.playbackRate.value = 1.4;
    const lf = c.createBiquadFilter(); lf.type = 'bandpass'; lf.frequency.value = 2400; lf.Q.value = 0.5;
    const lg = c.createGain(); lg.gain.value = 0.008;
    const ll = c.createOscillator(); ll.frequency.value = 0.21; const llg = c.createGain(); llg.gain.value = 0.006;
    ll.connect(llg); llg.connect(lg.gain);
    leaf.connect(lf).connect(lg).connect(g); leaf.start();
    // 3) 냉장고 험 (50Hz + 100Hz, 아주 낮게)
    const hum = c.createOscillator(); hum.type = 'sine'; hum.frequency.value = 50;
    const hum2 = c.createOscillator(); hum2.type = 'sine'; hum2.frequency.value = 100;
    const hg = c.createGain(); hg.gain.value = 0.012; const hg2 = c.createGain(); hg2.gain.value = 0.005;
    hum.connect(hg).connect(g); hum2.connect(hg2).connect(g); hum.start(); hum2.start();

    this.amb = { g, nodes: [wind, wl, leaf, ll, hum, hum2] };
    // 4) 산발적 새소리 / 어항 기포
    this._birdTimer = setInterval(() => {
      if (this.ctx && this.ctx.state === 'running') { this.bird(); if (Math.random() < 0.5) setTimeout(() => this.bird(), 260 + Math.random() * 200); }
    }, 5200);
    this._bubbleTimer = setInterval(() => {
      if (this.ctx && this.ctx.state === 'running') { this.bubble(); if (Math.random() < 0.6) setTimeout(() => this.bubble(), 130 + Math.random() * 120); }
    }, 1150);
  }

  stopAmbience() {
    if (this._birdTimer) { clearInterval(this._birdTimer); this._birdTimer = null; }
    if (this._bubbleTimer) { clearInterval(this._bubbleTimer); this._bubbleTimer = null; }
    if (this.amb && this.ctx) {
      const { g, nodes } = this.amb; this.amb = null;
      try {
        g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.4);
        setTimeout(() => { try { nodes.forEach(n => { try { n.stop(); } catch (e) {} }); g.disconnect(); } catch (e) {} }, 500);
      } catch (e) {}
    }
  }
}
