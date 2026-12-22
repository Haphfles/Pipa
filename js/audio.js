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
    this.out.connect(c.destination);
    const n = c.createBuffer(1, c.sampleRate * 3, c.sampleRate),
      d = n.getChannelData(0);
    let b = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      b = b * 0.97 + w * 0.03;
      d[i] = b * 5 + w * 0.12;
    }
    this.noise = n;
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
      s.connect(F).connect(g).connect(this.out);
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
    if (this.c) this.hit(1100, 0.12, 0.22);
  }
  snap() {
    if (!this.c) return;
    this.hit(2600, 0.09, 0.5);
    this.hit(700, 0.16, 0.4);
  }
  win() {
    this.snap();
    this.pluck(196, 0.1);
    this.pluck(196, 0.25);
    this.pluck(220, 0.4, 0.32, 1.0);
    this.pluck(196, 0.7, 0.3, 1.12);
  }
  bad() {
    this.snap();
    this.pluck(196, 0.1, 0.3, 0.84);
    this.pluck(147, 0.4, 0.3, 0.9);
  }
  good() {
    this.pluck(220);
    this.pluck(294, 0.12);
  }
}
