// Kite flight model (metres, seconds, newtons)
import { Vector3 } from 'three';

export const K = {
  mass: 0.12, // paper, bamboo and tail
  area: 0.8, // sail
  cn: 1.2, // flat-plate normal force
  bridle: 0.29, // bridle angle, rad
  cdTail: 0.095, // drag of the rabiola
  cdLine: 0.00011, // drag per metre of line felt at the pipa
  rho: 1.2,
  g: 9.81,
  lineMin: 9,
  lineMax: 170,
  tugSpeed: 9,
  tugTime: 0.12,
  tugRest: 0.2,
  reelSpeed: 6.5,
  reelForce: 26,
  updraft: 0.33,
  sleek: 0.8,
  pull: 0.05,
  fric: 0.15,
  visc: 0.09,
  tight: 1.5,
};

const smooth = (x) => x * x * (3 - 2 * x);
function hash(n) {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}
export function noise1(x) {
  const i = Math.floor(x);
  return (hash(i) + (hash(i + 1) - hash(i)) * smooth(x - i)) * 2 - 1;
}

export class Wind {
  constructor(seed = 0) {
    this.t = seed;
    this.speed = 6;
    this.angle = 0;
    this.fixed = null;
    this.floor = 0;
    this.dir = new Vector3(0, 0, -1);
  }
  step(dt) {
    this.t += dt;
    const t = this.t;
    const u = 6.6 + 2.5 * Math.sin(t * 0.13) + 1.7 * noise1(t * 0.31) + 0.9 * noise1(t * 1.1 + 40);
    this.speed = this.fixed ?? Math.max(2.6, u, this.floor);
    this.angle = 0.2 * noise1(t * 0.05 + 9) + 0.07 * noise1(t * 0.4 + 70);
    this.dir.set(Math.sin(this.angle), 0, -Math.cos(this.angle));
  }
  at(p, out) {
    // wind shear and eddies
    const shear = Math.pow(Math.max(p.y, 6) / 60, 0.14);
    const q = (p.z + this.t * this.speed) * 0.045;
    const e = noise1(q + p.x * 0.013) * 0.09 * this.speed;
    const f = noise1(q * 1.7 + 31 + p.x * 0.02) * 0.06 * this.speed;
    // updraft from the hillside
    const lift = Math.max(0, this.speed - 3.5) * K.updraft;
    return out
      .copy(this.dir)
      .multiplyScalar(this.speed * shear + e)
      .add(_e.set(f, lift + f * 0.5, 0));
  }
}
const _e = new Vector3(),
  UP = new Vector3(0, 1, 0);
const u = new Vector3(),
  h0 = new Vector3(),
  side = new Vector3(),
  w = new Vector3(),
  F = new Vector3(),
  Ff = new Vector3(),
  a = new Vector3();

export class Flyer {
  constructor(hand) {
    this.hand = hand.clone();
    this.pos = new Vector3();
    this.vel = new Vector3();
    this.nose = new Vector3(0, 1, 0);
    this.normal = new Vector3(0, 0, -1);
    this.lean = 1.62;
    this.quick = 1;
    this.bite = 0; // handling
    this.tug = 0; // time left in a quick pull
    this.ext = new Vector3();
    this.phase = Math.random() * 9;
    this.launch();
  }
  launch() {
    this.pos.copy(this.hand).add(a.set(0, 5, -11));
    this.vel.set(0, 1, -1);
    this.L = 12.5;
    this.rate = 0;
    this.T = 2;
    this.hold = 1;
    this.psi = 0;
    this.dpsi = 0;
    this.cut = false;
    this.down = false;
    this.age = 0;
    this.air = 6;
  }
  frame() {
    // unit vectors at the pipa: u to the hand, h0 up the sky dome, side to the right seen from the hand
    u.copy(this.hand).sub(this.pos);
    this.dist = u.length();
    u.divideScalar(this.dist || 1);
    h0.copy(UP).addScaledVector(u, -u.y);
    if (h0.lengthSq() < 1e-4) h0.set(0, 0, 1);
    h0.normalize();
    side.crossVectors(h0, u).normalize();
    return { u, h0, side };
  }
  // let out by hand: climbs a set path from the hand to `full` metres. true once it is up
  release(dt, full, az, wind) {
    const r = this.rise,
      path = (k, out) => {
        const e = k * k * (3 - 2 * k),
          el = 0.42 + 0.5 * smooth(Math.min(1, k * 1.25)),
          z = az * e + Math.sin(k * 7) * 0.09 * (1 - k);
        r.L = 1.5 + (full - 1.5) * (0.12 * k + 0.88 * e);
        return out
          .set(Math.sin(z) * Math.cos(el), Math.sin(el), -Math.cos(z) * Math.cos(el))
          .multiplyScalar(r.L)
          .add(this.hand);
      },
      was = this.L;
    r.k = Math.min(r.cap, r.k + dt / r.secs);
    this.age += dt;
    this.phase += dt;
    path(r.k, F);
    if (r.k > 0) this.vel.copy(F).sub(this.pos).divideScalar(dt).clampLength(0, 40);
    this.pos.copy(F);
    this.L = this.dist = r.L;
    this.rate = r.on ? (r.L - was) / dt : 0;
    r.on = true;
    this.T = 4;
    this.hold = 1;
    this.psi = this.dpsi = 0;
    wind.at(this.pos, w);
    this.air = w.length();
    this.frame();
    const wag = Math.sin(this.phase * 3.1) * 0.1;
    this.nose.copy(h0).addScaledVector(side, wag).normalize();
    this.normal
      .copy(u)
      .multiplyScalar(-Math.cos(K.bridle))
      .addScaledVector(this.nose, Math.sin(K.bridle))
      .normalize();
    this.ext.set(0, 0, 0);
    if (r.k < 1) return false;
    this.vel.multiplyScalar(0.3);
    this.rate = 0;
    this.rise = null;
    this.up = true;
    return true;
  }
  yank() {
    if (this.tug > -K.tugRest) return false;
    this.tug = K.tugTime;
    return true;
  }
  // steer -1..1 (or any lean in rad through lean), spool -1 let go .. 0 hold .. 1 wind in
  step(dt, steer, spool, wind) {
    this.age += dt;
    this.phase += dt;
    this.tug -= dt;
    if (this.tug > 0) spool = 1;
    this.frame();
    wind.at(this.pos, w).sub(this.vel);
    const va = w.length();
    this.air = va;
    const q = 0.5 * K.rho * K.area;
    // turning
    const grip = Math.min(1.5, 0.25 + va / 8);
    const target = this.cut ? this.psi + 2 : steer * this.lean;
    this.dpsi +=
      ((target - this.psi) * 26 * grip * this.quick -
        this.dpsi * 8.5 * Math.sqrt(grip * this.quick)) *
      dt;
    this.psi += this.dpsi * dt;
    // sail holds its angle only on a tight line
    const tight = this.cut ? 0 : Math.min(1, this.T / K.tight);
    this.hold += (tight - this.hold) * Math.min(1, dt * (tight > this.hold ? 9 : 3.2));
    const c = Math.cos(this.psi),
      s = Math.sin(this.psi);
    const nose = a.copy(h0).multiplyScalar(c).addScaledVector(side, s);
    const pull = Math.min(1, Math.max(0, -this.rate / K.reelSpeed));
    const br = K.bridle + K.pull * pull; // pulling raises the nose
    const cb = Math.cos(br),
      sb = Math.sin(br);
    F.copy(u).multiplyScalar(-cb).addScaledVector(nose, sb); // sail normal, leeward
    if (this.hold > 0.02) {
      const k = 1 - Math.exp(-dt * 14 * this.hold);
      this.nose.lerp(nose, k);
      this.normal.lerp(F, k);
    }
    const wn = F.dot(w);
    F.multiplyScalar(
      q * (1 + this.bite * Math.min(1, Math.abs(this.psi))) * K.cn * wn * va * (wn < 0 ? 0.5 : 1),
    );
    F.addScaledVector(w, q * K.cdTail * (1 - K.sleek * pull) * va);
    const fl = this.phase;
    Ff.copy(w).multiplyScalar(q * 0.3 * va);
    Ff.x += Math.sin(fl * 2.6) * 0.42;
    Ff.z += Math.cos(fl * 1.9) * 0.3;
    Ff.y += Math.sin(fl * 5.2) * 0.25;
    F.lerp(Ff, 1 - this.hold);
    if (this.hold < 0.98) {
      const k = (1 - this.hold) * dt * 5;
      a.set(Math.sin(fl * 2.6) * 0.8, 1, Math.cos(fl * 1.9) * 0.9 - 0.2).normalize();
      this.normal.lerp(a, k);
      a.set(Math.cos(fl * 0.9), Math.sin(fl * 2.1) * 0.5, Math.sin(fl * 0.9));
      this.nose.lerp(a, k);
    }
    if (!this.cut) F.addScaledVector(w, K.cdLine * this.L * va);
    F.y -= K.mass * K.g;
    F.add(this.ext);
    this.vel.addScaledVector(F, dt / K.mass);

    if (!this.cut) {
      const out = -this.vel.dot(u); // speed away from the hand
      const taut = this.dist >= this.L - 1e-3;
      let T = 0;
      if (spool < 0) {
        // free spool: only its own friction resists
        const r = -spool,
          T0 = 3.4 + (K.fric - 3.4) * r,
          k = K.visc * Math.max(1, this.rate); // friction grows with speed

        if (this.L >= K.lineMax) this.rate = 0;
        else if (taut) {
          const o = Math.max(0, (out - (T0 * dt) / K.mass) / (1 + (k * dt) / K.mass));
          this.rate += (o - this.rate) * Math.min(1, dt * 30);
        } else this.rate *= 1 - dt * 1.2; // overrun
        if (this.L > this.dist * 1.07) this.rate = 0;
      } else {
        let want =
          -spool * K.reelSpeed * Math.max(0.6, 1 - Math.max(0, this.T - 16) / (K.reelForce * 2));
        if (this.tug > 0) want = -K.tugSpeed;
        if (this.L <= K.lineMin) want = Math.max(0, want);
        this.rate += (want - this.rate) * Math.min(1, dt * (this.tug > 0 ? 30 : 11));
        if (spool === 0 && Math.abs(this.rate) < 0.05) this.rate = 0;
      }
      this.L = Math.min(K.lineMax, Math.max(K.lineMin, this.L + this.rate * dt));
      if (taut && out > this.rate) {
        T = (K.mass * (out - this.rate)) / dt;
        this.vel.addScaledVector(u, out - this.rate);
      }
      this.T += (T - this.T) * Math.min(1, dt * 22);
      this.pos.addScaledVector(this.vel, dt);
      u.copy(this.pos).sub(this.hand);
      const d = u.length();
      if (d > this.L) this.pos.copy(this.hand).addScaledVector(u, this.L / d);
      this.dist = Math.min(d, this.L);
    } else {
      this.T = 0;
      this.pos.addScaledVector(this.vel, dt);
    }
    this.nose
      .addScaledVector(this.normal, -this.nose.dot(this.normal) / this.normal.lengthSq())
      .normalize();
    this.normal.normalize();
    this.ext.set(0, 0, 0);
  }
  elevation() {
    return Math.asin((this.pos.y - this.hand.y) / Math.max(1, this.pos.distanceTo(this.hand)));
  }
  // lean needed to head for a point in the sky
  leanTo(target) {
    this.frame();
    a.copy(target).sub(this.hand).normalize();
    a.addScaledVector(u, -a.dot(u));
    return { lean: Math.atan2(a.dot(side), a.dot(h0)), off: a.length() };
  }
}

// closest approach of two lines (hand to pipa): fraction along each, gap, and the two points
const d1 = new Vector3(),
  d2 = new Vector3(),
  r = new Vector3();
export function crossing(A, B, out) {
  d1.copy(A.pos).sub(A.hand);
  d2.copy(B.pos).sub(B.hand);
  r.copy(A.hand).sub(B.hand);
  const aa = d1.dot(d1),
    e = d2.dot(d2),
    f = d2.dot(r),
    c = d1.dot(r),
    b = d1.dot(d2),
    den = aa * e - b * b;
  let s = den > 1e-6 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0.5;
  let t = (b * s + f) / e;
  if (t < 0) {
    t = 0;
    s = Math.min(1, Math.max(0, -c / aa));
  } else if (t > 1) {
    t = 1;
    s = Math.min(1, Math.max(0, (b - c) / aa));
  }
  out.s = s;
  out.t = t;
  out.p.copy(A.hand).addScaledVector(d1, s);
  out.q.copy(B.hand).addScaledVector(d2, t);
  out.gap = out.p.distanceTo(out.q);
  return out;
}

// loose string: tails and cut lines
export class Rope {
  constructor(n, seg) {
    this.n = n;
    this.seg = seg;
    this.p = Array.from({ length: n }, () => new Vector3());
    this.o = this.p.map((v) => v.clone());
  }
  reset(from, dir) {
    this.p.forEach((v, i) => {
      v.copy(from).addScaledVector(dir, i * this.seg);
      this.o[i].copy(v);
    });
  }
  step(dt, head, wind, drag, ground, grav = 9.81) {
    wind.at(head, w);
    const k = Math.min(0.9, drag * dt);
    for (let i = 1; i < this.n; i++) {
      const p = this.p[i],
        o = this.o[i];
      const fl = Math.sin(wind.t * 9 - i * 0.7) * 0.5,
        fx = Math.cos(wind.t * 7.3 - i * 0.55) * 0.7;
      let vx = (p.x - o.x) / dt,
        vy = (p.y - o.y) / dt,
        vz = (p.z - o.z) / dt;
      vx += (w.x + fx - vx) * k;
      vy += (w.y + fl - vy) * k - grav * dt;
      vz += (w.z - vz) * k;
      o.copy(p);
      p.x += vx * dt;
      p.y += vy * dt;
      p.z += vz * dt;
      if (ground) {
        const g = ground(p.x, p.z);
        if (p.y < g) {
          p.y = g;
          o.copy(p);
        }
      }
    }
    this.p[0].copy(head);
    for (let it = 0; it < 5; it++)
      for (let i = 1; i < this.n; i++) {
        const A = this.p[i - 1],
          B = this.p[i];
        r.copy(B).sub(A);
        const d = r.length() || 1e-6;
        if (d <= this.seg) continue;
        const m = (d - this.seg) / d;
        if (i === 1) B.addScaledVector(r, -m);
        else {
          A.addScaledVector(r, m * 0.4);
          B.addScaledVector(r, -m * 0.6);
        }
      }
  }
}
