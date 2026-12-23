// Sound effects (Web Audio)
export class Sound {
  constructor() {
    this.on = true;
  }
  start() {
    if (this.c) {
      this.c.resume();
      return;
    }
    const c = (this.c = new (window.AudioContext || window.webkitAudioContext)());
    this.out = c.createGain();
    this.out.gain.value = this.on ? 0.8 : 0;
    const glue = c.createDynamicsCompressor();
    glue.threshold.value = -8;
    glue.ratio.value = 3;
    glue.attack.value = 0.012;
    glue.release.value = 0.14;
    // soft ceiling, so loud hits never clip
    const cap = c.createWaveShaper();
    cap.curve = Float32Array.from(
      { length: 2049 },
      (_, i) => Math.tanh((i / 1024 - 1) * 1.3) * 0.98,
    );
    this.out.connect(glue).connect(cap).connect(c.destination);
    // ambience sits on its own bus so a snap can duck it
    this.air = c.createGain();
    this.air.connect(this.out);
    // slap off the hillside
    this.hill = c.createGain();
    this.hill.gain.value = 0.2;
    const delay = c.createDelay(1),
      dull = c.createBiquadFilter(),
      back = c.createGain();
    delay.delayTime.value = 0.21;
    dull.type = 'lowpass';
    dull.frequency.value = 1500;
    back.gain.value = 0.36;
    this.hill.connect(delay).connect(dull).connect(this.out);
    dull.connect(back).connect(delay);
    const n = c.createBuffer(1, c.sampleRate * 3, c.sampleRate),
      d = n.getChannelData(0);
    let b = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      b = b * 0.97 + w * 0.03;
      d[i] = b * 5 + w * 0.12;
    }
    this.noise = n;
    const w = (this.white = c.createBuffer(1, c.sampleRate, c.sampleRate)).getChannelData(0);
    for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;
    const loop = (f, q, type) => {
      const s = c.createBufferSource();
      s.buffer = n;
      s.loop = true;
      const F = c.createBiquadFilter();
      F.type = type;
      F.frequency.value = f;
      F.Q.value = q;
      const g = c.createGain();
      g.gain.value = 0;
      s.connect(F).connect(g).connect(this.air);
      s.start(0, Math.random() * 2);
      return { F, g };
    };
    this.wind = loop(420, 0.6, 'lowpass');
    this.whistle = loop(900, 6, 'bandpass');
    this.flap = loop(1700, 1.2, 'bandpass');
    this.rasp = loop(3200, 3, 'bandpass');
    this.tick = 0;
  }
  mute(v) {
    this.on = !v;
    if (this.c) this.out.gain.setTargetAtTime(v ? 0 : 0.8, this.c.currentTime, 0.05);
  }
  frame(dt, W, f, fight) {
    if (!this.c) return;
    const t = this.c.currentTime,
      s = (p, v) => p.setTargetAtTime(v, t, 0.12),
      k = W / 12;
    s(this.wind.g.gain, 0.05 + k * k * 0.5);
    s(this.wind.F.frequency, 260 + W * 60);
    const T = f?.T ?? 0;
    s(this.whistle.g.gain, Math.min(0.12, T * 0.0035));
    s(this.whistle.F.frequency, 480 + Math.sqrt(T) * 170);
    s(
      this.flap.g.gain,
      f ? 0.02 * (1 - f.hold) + Math.min(0.05, f.air * 0.0022) * (0.6 + 0.4 * Math.sin(t * 60)) : 0,
    );
    s(this.rasp.g.gain, fight ? 0.1 + fight.heat * 0.3 : 0);
    // the scrape climbs as either line gets thin
    const thin = fight ? 1 - Math.max(0, Math.min(f?.line ?? 1, fight.r.line)) : 0;
    s(this.rasp.F.frequency, 2700 + thin * thin * 2900);
    const r = Math.abs(f?.rate ?? 0);
    this.tick += r * dt * 2.2;
    if (this.tick > 1) {
      this.tick %= 1;
      this.hit(f.rate < 0 ? 1500 : 2300, 0.018, 0.1);
    }
  }
  hit(f, l, v) {
    const c = this.c,
      t = c.currentTime,
      s = c.createBufferSource(),
      F = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.noise;
    F.type = 'bandpass';
    F.frequency.value = f;
    F.Q.value = 4;
    g.gain.setValueAtTime(v * 3, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + l);
    s.connect(F).connect(g).connect(this.out);
    s.start(t, Math.random() * 2, l + 0.02);
  }
  pluck(f, when = 0, v = 0.3, bend = 0) {
    if (!this.c) return;
    const c = this.c,
      t = c.currentTime + when;
    [
      [1, 1],
      [2.01, 0.5],
      [3.02, 0.32],
      [4.6, 0.16],
      [6.1, 0.08],
    ].forEach(([m, a]) => {
      const o = c.createOscillator(),
        g = c.createGain();
      o.frequency.setValueAtTime(f * m, t);
      if (bend) o.frequency.linearRampToValueAtTime(f * m * bend, t + 0.12);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v * a, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 1.3 / Math.sqrt(m));
      o.connect(g).connect(this.out);
      o.start(t);
      o.stop(t + 1.4);
    });
  }
  tug() {
    if (this.c) this.hit(1100, 0.12, 0.45);
  }
  dive() {
    if (this.c) this.sweep('bandpass', 1.4, 500, 1900, 0.7, 0.32, 0, 0.25);
  }
  // filtered noise with a moving centre
  sweep(type, q, f0, f1, len, v, when = 0, attack = 0.001) {
    const c = this.c,
      t = c.currentTime + when,
      s = c.createBufferSource(),
      F = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.white;
    F.type = type;
    F.Q.value = q;
    F.frequency.setValueAtTime(f0, t);
    F.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    s.connect(F).connect(g);
    g.connect(this.out);
    g.connect(this.hill);
    s.start(t, Math.random() * 0.4, len + 0.02);
  }
  drop(type, f0, f1, fall, len, v, when = 0) {
    const c = this.c,
      t = c.currentTime + when,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + fall);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.0015);
    g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    o.connect(g);
    g.connect(this.out);
    g.connect(this.hill);
    o.start(t);
    o.stop(t + len + 0.02);
  }
  // a tight line letting go: crack, thump, twang, then the loose end whipping away
  snap(k = 1) {
    if (!this.c) return;
    const t = this.c.currentTime,
      a = this.air.gain;
    a.cancelScheduledValues(t);
    a.setTargetAtTime(0.12, t, 0.004);
    a.setTargetAtTime(1, t + 0.28, 0.25);
    this.sweep('highpass', 0.7, 2400 * k, 5200 * k, 0.04, 2.6);
    this.sweep('bandpass', 1.1, 1900 * k, 750 * k, 0.1, 2.6, 0.001);
    this.drop('sine', 210 * k, 48, 0.11, 0.24, 1);
    this.drop('triangle', 1250 * k, 170 * k, 0.07, 0.2, 0.42, 0.003);
    this.sweep('bandpass', 2.6, 5200 * k, 650 * k, 0.36, 0.55, 0.03, 0.03);
    for (let i = 0, d = 0.12; i < 5; i++, d += 0.045 + i * 0.012)
      this.sweep('bandpass', 5, 2300 * k, 1500 * k, 0.022, 0.4 * 0.68 ** i, d);
  }
  win(earned) {
    this.snap();
    this.pluck(196, 0.42);
    this.pluck(196, 0.57);
    this.pluck(220, 0.72, 0.32, 1.0);
    this.pluck(196, 1.02, 0.3, 1.12);
    if (earned) [294, 392, 440, 588].forEach((f, i) => this.pluck(f, 1.5 + i * 0.12, 0.26));
  }
  bad() {
    this.snap(0.7);
    this.pluck(196, 0.45, 0.3, 0.84);
    this.pluck(147, 0.75, 0.3, 0.9);
  }
  paper() {
    if (!this.c) return;
    this.sweep('bandpass', 0.8, 2600, 4200, 0.07, 0.16, 0, 0.02);
    this.sweep('bandpass', 0.8, 3800, 1900, 0.12, 0.13, 0.07, 0.03);
  }
  good() {
    this.pluck(220);
    this.pluck(294, 0.12);
  }
}
