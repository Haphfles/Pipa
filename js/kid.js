// The kids. Bodies are modelled as blended volumes, then turned into smooth skins once and shared
import * as THREE from 'three';
import { canvasTex, rnd } from './world.js';
const { sin, cos, abs, max, min, sqrt, floor, hypot, PI, atan2, pow } = Math;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const step = (a, b, x) => {
  x = clamp((x - a) / (b - a));
  return x * x * (3 - 2 * x);
};

// ---- volumes: negative inside, distances in metres
const smin = (a, b, k) => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
};
const smax = (a, b, k) => -smin(-a, -b, k);
const ball = (x, y, z, cx, cy, cz, r) => hypot(x - cx, y - cy, z - cz) - r;
const egg = (x, y, z, cx, cy, cz, a, b, c) => {
  x -= cx;
  y -= cy;
  z -= cz;
  const k0 = hypot(x / a, y / b, z / c),
    k1 = hypot(x / (a * a), y / (b * b), z / (c * c));
  return k1 < 1e-6 ? -min(a, b, c) : (k0 * (k0 - 1)) / k1;
};
// a limb: thick r0 at the first point, r1 at the second
const limb = (x, y, z, ax, ay, az, bx, by, bz, r0, r1) => {
  const vx = bx - ax,
    vy = by - ay,
    vz = bz - az,
    px = x - ax,
    py = y - ay,
    pz = z - az,
    t = clamp((px * vx + py * vy + pz * vz) / (vx * vx + vy * vy + vz * vz));
  return hypot(px - vx * t, py - vy * t, pz - vz * t) - (r0 + (r1 - r0) * t);
};

// surface nets, skipping blocks that are far from the surface
function skin(f, lo, hi, h, paint) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 1),
    [nx, ny, nz] = n,
    D = new Float32Array(nx * ny * nz).fill(1),
    B = 6,
    far = h * B * 0.87 * 1.35;
  for (let bz = 0; bz < nz; bz += B)
    for (let by = 0; by < ny; by += B)
      for (let bx = 0; bx < nx; bx += B) {
        const c = f(lo[0] + (bx + B / 2) * h, lo[1] + (by + B / 2) * h, lo[2] + (bz + B / 2) * h),
          skip = abs(c) > far;
        for (let k = bz; k < min(nz, bz + B); k++)
          for (let j = by; j < min(ny, by + B); j++)
            for (let i = bx, o = (k * ny + j) * nx + bx; i < min(nx, bx + B); i++, o++)
              D[o] = skip ? c : f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
      }
  const id = new Int32Array(nx * ny * nz).fill(-1),
    P = [],
    I = [],
    sx = 1,
    sy = nx,
    sz = nx * ny,
    at = [0, sx, sy, sx + sy, sz, sz + sx, sz + sy, sz + sx + sy],
    E = [0, 1, 0, 2, 0, 4, 1, 3, 1, 5, 2, 3, 2, 6, 3, 7, 4, 5, 4, 6, 5, 7, 6, 7];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const o = (k * ny + j) * nx + i;
        let m = 0;
        for (let q = 0; q < 8; q++) if (D[o + at[q]] < 0) m |= 1 << q;
        if (!m || m === 255) continue;
        let x = 0,
          y = 0,
          z = 0,
          c = 0;
        for (let q = 0; q < 24; q += 2) {
          const a = E[q],
            b = E[q + 1];
          if (((m >> a) & 1) === ((m >> b) & 1)) continue;
          const da = D[o + at[a]],
            t = da / (da - D[o + at[b]]);
          x += (a & 1) + ((b & 1) - (a & 1)) * t;
          y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          z += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
          c++;
        }
        id[o] = P.length / 3;
        P.push(lo[0] + (i + x / c) * h, lo[1] + (j + y / c) * h, lo[2] + (k + z / c) * h);
      }
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    flip ? I.push(a, c, b, a, d, c) : I.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const o = (k * ny + j) * nx + i,
          s = D[o] < 0;
        if (s !== D[o + sx] < 0) quad(id[o - sy - sz], id[o - sz], id[o], id[o - sy], !s);
        if (s !== D[o + sy] < 0) quad(id[o - sx - sz], id[o - sx], id[o], id[o - sz], !s);
        if (s !== D[o + sz] < 0) quad(id[o - sx - sy], id[o - sy], id[o], id[o - sx], !s);
      }
  const N = new Float32Array(P.length),
    C = new Float32Array(P.length).fill(1),
    e = h * 0.7;
  for (let q = 0; q < P.length; q += 3) {
    const x = P[q],
      y = P[q + 1],
      z = P[q + 2],
      a = f(x + e, y, z) - f(x - e, y, z),
      b = f(x, y + e, z) - f(x, y - e, z),
      c = f(x, y, z + e) - f(x, y, z - e),
      l = hypot(a, b, c) || 1;
    N[q] = a / l;
    N[q + 1] = b / l;
    N[q + 2] = c / l;
    if (paint) {
      // folds and corners hold a little shade
      const s = e * 5,
        ao = clamp(0.45 + (0.55 * f(x + N[q] * s, y + N[q + 1] * s, z + N[q + 2] * s)) / s, 0.4, 1),
        k = paint(x, y, z, N[q], N[q + 1], N[q + 2]);
      C[q] = k[0] * ao;
      C[q + 1] = k[1] * ao;
      C[q + 2] = k[2] * ao;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setIndex(I);
  return g;
}

// ---- the head. Origin at the base of the neck, face towards -z
const SKULL = (x, y, z) => egg(x, y, z, 0, 0.17, 0.014, 0.09, 0.098, 0.106);
const FACES = [
  { jaw: 0.064, nose: 0.0165, lip: 1.12, cheek: 1 },
  { jaw: 0.059, nose: 0.0145, lip: 0.92, cheek: 1.06 },
  { jaw: 0.067, nose: 0.0152, lip: 1, cheek: 0.95 },
];
const face = (F) => (x0, y, z) => {
  const x = abs(x0);
  let d = SKULL(x, y, z);
  d = smin(d, egg(x, y, z, 0, 0.094, -0.022, F.jaw, 0.08, 0.074), 0.05);
  d = smin(d, limb(x, y, z, 0.05, 0.075, 0.012, 0.012, 0.036, -0.066, 0.024, 0.02), 0.035); // jaw line
  d = smin(d, ball(x, y, z, 0.041, 0.1, -0.063, 0.029 * F.cheek), 0.03);
  d = smin(d, egg(x, y, z, 0.03, 0.163, -0.085, 0.034, 0.011, 0.014), 0.022); // brow
  d = smax(d, -egg(x, y, z, 0.035, 0.139, -0.106, 0.021, 0.0135, 0.016), 0.014); // sockets
  d = smin(d, limb(x, y, z, 0, 0.146, -0.093, 0, 0.114, -0.111, 0.0075, 0.0115), 0.016);
  d = smin(d, ball(x, y, z, F.nose * 0.82, 0.109, -0.102, 0.0095), 0.011);
  d = smax(d, -ball(x, y, z, 0.0068, 0.1025, -0.1105, 0.0036), 0.004);
  d = smin(d, egg(x, y, z, 0, 0.078, -0.088, 0.027, 0.02, 0.015), 0.02); // muzzle
  d = smin(d, egg(x, y, z, 0.006, 0.0815, -0.1015, 0.0175, 0.0052 * F.lip, 0.0075), 0.005);
  d = smin(d, egg(x, y, z, 0, 0.0705, -0.1, 0.0175, 0.0066 * F.lip, 0.0078), 0.005);
  d = smax(d, -egg(x, y, z, 0, 0.0762 + x * x * 5, -0.108, 0.025, 0.0014, 0.009), 0.004);
  d = smin(d, ball(x, y, z, 0, 0.043, -0.077, 0.015), 0.026);
  let ear = egg(x + (y - 0.13) * -0.14, y, z + (y - 0.13) * -0.25, 0.092, 0.13, 0.016, 0.0095, 0.031, 0.02);
  ear = smax(ear, -egg(x, y, z, 0.104, 0.132, 0.01, 0.008, 0.02, 0.011), 0.006);
  d = smin(d, ear, 0.01);
  d = smin(d, limb(x, y, z, 0, -0.07, 0.018, 0, 0.07, 0.014, 0.05, 0.043), 0.03);
  return d;
};
const flesh = (x0, y, z) => {
  const x = abs(x0),
    blush = 0.8 * Math.exp(-((x - 0.045) ** 2 + (y - 0.1) ** 2 + (z + 0.08) ** 2) / 0.0005) + step(0.086, 0.1, x) + Math.exp(-((x * x + (y - 0.111) ** 2) / 0.00014)) * step(-0.105, -0.115, z),
    lip = step(1.25, 0.8, hypot(x / 0.023, (y - 0.0757) / 0.0125)) * step(-0.094, -0.1, z),
    lid = 0.5 * Math.exp(-(((x - 0.035) / 0.019) ** 2 + ((y - 0.14) / 0.013) ** 2)) * step(-0.07, -0.085, z);
  return [1 + blush * 0.07 - lip * 0.06 - lid * 0.12, 1 - blush * 0.1 - lip * 0.3 - lid * 0.17, 1 - blush * 0.12 - lip * 0.26 - lid * 0.16];
};
// ---- hair
const curl = (x, y, z, f) => sin(x * f + sin(y * f * 0.7) * 1.4) * sin(y * f * 1.07 + sin(z * f * 0.8) * 1.4) * sin(z * f * 0.94 + sin(x * f * 0.75) * 1.4);
// where hair starts: over the forehead, round the ears, down to the nape
const start = (x, z, up = 0) => {
  const front = 0.21 + up - x * x * 1.6,
    q = front + (0.121 - front) * step(-0.068, -0.006, z);
  return q + (0.05 - q) * step(0.016, 0.062, z);
};
const line = (x, y, z, up = 0) => (start(x, z, up) - y) * 0.75;
// thin at the edge, full further in
const grow = (x, y, z, edge, full, over, up = 0) => edge + (full - edge) * step(0, over, y - start(abs(x), z, up)) * (0.72 + 0.28 * step(0.1, 0.22, y));
const HAIR = {
  curls: { f: (x, y, z) => { const t = grow(x, y, z, 0.004, 0.033, 0.075); return smax(SKULL(x, y, z) - t + (curl(x, y, z, 210) * 0.0065 + curl(x, y, z, 95) * 0.004) * clamp(t / 0.02, 0.35, 1), line(abs(x), y, z) + curl(x, y, z, 160) * 0.003, 0.006); }, c: '#1d1310', r: 0.95, hi: 0.35 },
  fade: { f: (x, y, z) => smax(SKULL(x, y, z) - grow(x, y, z, 0.0022, 0.0155, 0.09) + curl(x, y, z, 330) * 0.0022, line(abs(x), y, z, 0.004), 0.004), c: '#1b1411', r: 0.95, hi: 0.2 },
  straight: { f: (x, y, z) => { const a = atan2(x, -z), w = sin(a * 26 + y * 16) * 0.0024 + sin(a * 61 + y * 31) * 0.0011, h = smax(SKULL(x, y, z) - grow(x, y, z, 0.009, 0.0185, 0.05) + w, line(abs(x), y, z, -0.012 + sin(x * 70) * 0.007 + x * 0.12), 0.007); return h; }, c: '#33211a', r: 0.55, hi: 0.5 },
  mullet: { f: (x, y, z) => { const a = atan2(x, -z), w = sin(a * 24 + y * 12) * 0.0028 + sin(a * 57 - y * 30) * 0.0013, h = smax(SKULL(x, y, z) - grow(x, y, z, 0.008, 0.0195, 0.05) + w, line(abs(x), y, z, 0.004), 0.007); return smin(h, max(egg(x, y, z, 0, 0.075, 0.078, 0.074, 0.1, 0.035) + sin(x * 230 + y * 20) * 0.0028, y - 0.16), 0.03); }, c: '#5a3a22', r: 0.55, hi: 0.5 },
  tail: { f: (x, y, z) => { const a = atan2(x, -z), w = sin(a * 30 + y * 18) * 0.0016, h = smax(SKULL(x, y, z) - grow(x, y, z, 0.0025, 0.0085, 0.05) + w, line(abs(x), y, z), 0.006), s = 0.012 * sin((y - 0.1) * 22), t = limb(x, y, z, 0, 0.235, 0.125, 0, 0.262, 0.165, 0.021, 0.03), u = limb(x, y, z + s, 0, 0.255, 0.168, 0.012, 0.055, 0.17, 0.034, 0.011); return smin(h, smin(t, u, 0.03) + sin(x * 260 + y * 40) * 0.0022 + sin(z * 240 + y * 25) * 0.0016, 0.012); }, c: '#271812', r: 0.55, hi: 0.5, band: [0, 0.243, 0.137] },
  puffs: { f: (x0, y, z) => { const x = abs(x0), h = smax(SKULL(x, y, z) - 0.007 + sin(x0 * 260) * 0.0016, line(x, y, z), 0.005), part = abs(x0) < 0.0035 ? 0.004 : 0; return min(h + part, ball(x, y, z, 0.085, 0.255, 0.045, 0.052) + curl(x, y, z, 190) * 0.0075 + curl(x, y, z, 90) * 0.004); }, c: '#1a110e', r: 0.95, hi: 0.35, bands: true },
};

// ---- legs, in his own way of standing: weight on one, the other a step ahead
const LEG = [
  { s: -1, hip: [-0.082, 0.79, 0.004], knee: [-0.098, 0.435, -0.052], foot: [-0.104, 0.075, -0.018], turn: 0.16 },
  { s: 1, hip: [0.082, 0.79, 0.004], knee: [0.105, 0.432, 0.012], foot: [0.122, 0.075, 0.074], turn: -0.3 },
];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const leg = (L) => {
  const { s, hip, knee, foot, turn } = L,
    calf = mix(knee, foot, 0.27),
    low = mix(knee, foot, 0.72),
    C = cos(turn),
    S = sin(turn);
  return (x, y, z) => {
    let d = limb(x, y, z, ...hip, ...knee, 0.075, 0.044);
    d = smin(d, ball(x, y, z, knee[0], knee[1] + 0.004, knee[2] - 0.012, 0.0385), 0.03);
    d = smin(d, limb(x, y, z, ...knee, ...low, 0.036, 0.0245), 0.03);
    d = smin(d, egg(x, y, z, calf[0], calf[1], calf[2] + 0.014, 0.0385, 0.082, 0.038), 0.035);
    d = smin(d, limb(x, y, z, ...low, ...foot, 0.0245, 0.026), 0.02);
    if (y > 0.14) return d;
    // the foot, in its own frame
    const px = (x - foot[0]) * C - (z - foot[2]) * S,
      pz = (x - foot[0]) * S + (z - foot[2]) * C,
      m = px * s;
    let f = egg(m, y, pz, 0, 0.042, 0.032, 0.0275, 0.028, 0.036);
    f = smin(f, limb(m, y, pz, 0, 0.056, 0, 0.002, 0.034, -0.085, 0.03, 0.0195), 0.03);
    f = smin(f, egg(m, y, pz, 0.004, 0.032, -0.098, 0.0385, 0.0125, 0.032), 0.02);
    f = smin(f, ball(abs(m), y, pz, 0.026, 0.075, 0.004, 0.0085), 0.014);
    for (let i = 0; i < 5; i++) f = smin(f, limb(m, y, pz, -0.024 + i * 0.0142, 0.031, -0.118 + i * i * 0.0021, -0.0255 + i * 0.0148, 0.0275, -0.146 + i * i * 0.0028, i ? 0.0085 - i * 0.0005 : 0.0125, i ? 0.0072 - i * 0.0004 : 0.0112), 0.006);
    f = max(f, 0.0205 - y);
    return smin(d, f, 0.022);
  };
};
const legs = LEG.map(leg);
const legPaint = (x, y, z) => {
  let k = 0;
  for (const { knee, foot } of LEG) k += Math.exp(-((x - knee[0]) ** 2 + (y - knee[1]) ** 2) / 0.0011) * 0.8 + Math.exp(-((x - foot[0]) ** 2 + (y - 0.03) ** 2 + (z - foot[2] - 0.03) ** 2) / 0.0012);
  const dust = step(0.09, 0.02, y) * 0.35;
  return [1 - k * 0.1 + dust * 0.1, 1 - k * 0.15 + dust * 0.06, 1 - k * 0.16];
};

// ---- clothes hang off the body with folds of their own
const fold = (x, y, z, k) => sin(x * 31 + y * 44 + sin(z * 23 + y * 12) * 1.5) * 0.5 + sin(x * -47 + y * 29 + z * 38 + k) * 0.35 + sin(y * 71 + x * 13 + z * 19 + k * 2) * 0.2;
const shorts = (x, y, z) => {
  let d = egg(x, y, z, 0, 0.845, 0.006, 0.142, 0.12, 0.108);
  d = smin(d, egg(abs(x), y, z, 0.058, 0.815, 0.056, 0.076, 0.08, 0.066), 0.03);
  for (const { hip, knee, s } of LEG) {
    const h = mix(hip, knee, 0.72);
    d = smin(d, limb(x, y, z, hip[0] * 0.98, hip[1], hip[2] + 0.004, h[0] + s * 0.012, h[1], h[2] + 0.004, 0.094, 0.099), 0.02);
  }
  d += fold(x, y, z, 1) * 0.0042 * step(0.9, 0.7, y) + sin(atan2(z, x) * 14) * 0.002 * step(0.87, 0.91, y);
  d = smax(d, y - 0.935, 0.012);
  const hem = 0.545 + sin(x * 21) * 0.004;
  d = smax(d, hem - y, 0.006);
  // hollow at the leg, so there is a dark opening and not a lid
  for (const { hip, knee } of LEG) d = smax(d, -max(limb(x, y, z, ...mix(hip, knee, 0.5), ...mix(hip, knee, 0.9), 0.075, 0.08), y - 0.6), 0.005);
  return d;
};
const opening = (x, y, z) => limb(x, y, z, 0, 1.352, -0.004, 0, 1.46, -0.006, 0.056, 0.07);
const collar = (x, y, z) => smax(smax(abs(opening(x, y, z) - 0.001) - 0.0065, abs(shirt(x, y, z, true) - 0.0005) - 0.007, 0.004), 1.32 - y, 0.003);
const shirt = (x0, y, z, raw) => {
  const x = abs(x0);
  let d = egg(x, y, z, 0, 1.19, 0.006, 0.148, 0.175, 0.098);
  d = smin(d, egg(x, y, z, 0, 1.0, 0.004, 0.141, 0.2, 0.099), 0.08);
  d = smin(d, limb(x, y, z, 0.035, 1.35, 0.018, 0.153, 1.303, 0.012, 0.042, 0.055), 0.055);
  d = smin(d, egg(x, y, z, 0.062, 1.225, 0.066, 0.062, 0.09, 0.032), 0.05); // shoulder blades
  const flare = step(1.02, 0.84, y);
  d -= flare * 0.012;
  d += fold(x0, y, z, 0) * (0.0028 + 0.0045 * flare) + sin(atan2(z, x0) * 9 + 1) * 0.0055 * flare;
  // drag lines from the armpits
  d += sin((y - x * 0.9) * 78) * 0.0026 * Math.exp(-((x - 0.12) ** 2 + (y - 1.17) ** 2) / 0.006);
  d = smax(d, 0.822 + sin(x0 * 17) * 0.006 - z * 0.12 - y, 0.007);
  if (raw) return d;
  d = smax(d, -opening(x, y, z), 0.006);
  return smax(d, -max(egg(x, y, z, 0, 0.88, 0.004, 0.137, 0.19, 0.097), y - 0.875), 0.006);
};
const sleeve = (x, y, z) => {
  let d = limb(x, y, z, 0, 0.006, 0, 0, 0.15, 0, 0.0475, 0.0585);
  d += fold(x * 1.5, y * 1.6, z * 1.5, 3) * 0.0034 + sin(y * 92 + x * 40) * 0.0016;
  d = smax(d, y - 0.158, 0.005);
  return smax(d, -max(limb(x, y, z, 0, 0.08, 0, 0, 0.2, 0, 0.042, 0.048), 0.095 - y), 0.004);
};

// ---- arms, both 0.26 long and pointing up y, and hands with the wrist at +z
const upper = (x, y, z) => smin(limb(x, y, z, 0, 0, 0, 0, 0.26, 0, 0.041, 0.031), egg(x, y, z, 0, 0.125, -0.008, 0.037, 0.075, 0.036), 0.03);
const fore = (x, y, z) => smin(smin(limb(x, y, z, 0, 0, 0, 0, 0.225, 0, 0.031, 0.0195), egg(x, y, z, 0.005, 0.062, 0, 0.034, 0.065, 0.033), 0.03), egg(x, y, z, 0, 0.238, 0, 0.022, 0.03, 0.0165), 0.02);
// closed round a stick that lies along x
const fist = (x, y, z) => {
  let d = egg(x, y, z, 0, 0.008, 0.032, 0.036, 0.024, 0.032);
  d = smin(d, limb(x, y, z, 0, 0.002, 0.036, 0, -0.002, 0.066, 0.022, 0.0195), 0.02);
  for (let i = 0; i < 4; i++) {
    const u = -0.0285 + i * 0.019,
      r = 0.0098 - abs(i - 1.3) * 0.0006,
      k = i === 1 ? 0.002 : i === 3 ? -0.002 : 0;
    const f = smin(smin(limb(x, y, z, u, 0.026, 0.012, u, 0.026, -0.014 - k, r + 0.0008, r), limb(x, y, z, u, 0.026, -0.014 - k, u, 0.0, -0.0275 - k, r, r - 0.0004), 0.004), limb(x, y, z, u, 0.0, -0.0275 - k, u, -0.02, -0.012, r - 0.0004, r - 0.0012), 0.004);
    d = smin(d, f, i ? 0.0045 : 0.006);
  }
  return smin(d, smin(limb(x, y, z, -0.03, -0.004, 0.036, -0.036, -0.022, 0.008, 0.0125, 0.0105), limb(x, y, z, -0.036, -0.022, 0.008, -0.012, -0.027, -0.012, 0.0105, 0.0088), 0.005), 0.009);
};
// flat, fingers together, palm down
const palm = (x, y, z) => {
  let d = smin(egg(x, y, z, 0, 0, 0.012, 0.0365, 0.0135, 0.042), limb(x, y, z, 0, 0, 0.03, 0, 0, 0.066, 0.02, 0.0195), 0.025);
  for (let i = 0; i < 4; i++) {
    const u = -0.0272 + i * 0.0182,
      l = [0.062, 0.07, 0.066, 0.051][i];
    d = smin(d, smin(limb(x, y, z, u, 0.001, -0.02, u * 1.08, 0.003, -0.02 - l * 0.5, 0.0095, 0.0085), limb(x, y, z, u * 1.08, 0.003, -0.02 - l * 0.5, u * 1.1, -0.003, -0.02 - l, 0.0085, 0.0068), 0.004), 0.0055);
  }
  return smin(d, limb(x, y, z, -0.026, -0.003, 0.024, -0.05, -0.006, -0.018, 0.0125, 0.0085), 0.012);
};
const knuckles = (x, y, z) => {
  const k = step(0.01, -0.02, z) * 0.6;
  return [1 - k * 0.03, 1 - k * 0.09, 1 - k * 0.1];
};

// ---- built once for each level of detail, then shared by every kid
const made = new Map();
const once = (key, f) => {
  if (!made.has(key)) made.set(key, f());
  return made.get(key);
};
const plain = () => [1, 1, 1];
// front and back halves of a print, side by side
function printed(g, x0, y0, w, h, round) {
  const q = g.toNonIndexed(),
    p = q.attributes.position,
    n = q.attributes.normal,
    uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    const back = round ? p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2) > 3 * round(p, i) : n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2) > 0;
    for (let k = i; k < i + 3; k++) {
      const u = clamp(round ? 1 - atan2(back ? max(1e-4, p.getZ(k) - round(p, k)) : max(1e-4, round(p, k) - p.getZ(k)), p.getX(k) - 0.004) / PI : (p.getX(k) - x0) / w, 0.002, 0.998);
      uv[k * 2] = back ? 0.5 + u / 2 : (1 - u) / 2;
      uv[k * 2 + 1] = (p.getY(k) - y0) / h;
    }
  }
  q.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return q;
}
const LAZY = (o) => { const out = {}; for (const k in o) { let v; Object.defineProperty(out, k, { enumerable: true, get: () => (v ??= o[k]()) }); } return out; };
function parts(q) {
  return once(q, () => LAZY({
    legs: () => skin((x, y, z) => min(legs[0](x, y, z), legs[1](x, y, z)), [-0.2, 0.005, -0.22], [0.23, 0.72, 0.18], 0.0058 * q, legPaint),
    shins: () => skin((x, y, z) => max(min(legs[0](x, y, z), legs[1](x, y, z)), 0.1 - y), [-0.2, 0.07, -0.13], [0.23, 0.72, 0.15], 0.0058 * q, legPaint),
    shorts: () => printed(skin(shorts, [-0.23, 0.52, -0.17], [0.24, 0.95, 0.18], 0.0068 * min(q, 1.5), plain), -0.22, 0.53, 0.45, 0.42, (p, i) => 0.006 + step(0.8, 0.55, p.getY(i)) * (p.getX(i) < 0 ? -0.03 : 0.006)),
    shirt: () => printed(skin(shirt, [-0.22, 0.79, -0.15], [0.22, 1.43, 0.16], 0.0072 * q, plain), -0.21, 0.8, 0.42, 0.62),
    collar: () => skin(collar, [-0.1, 1.28, -0.11], [0.1, 1.42, 0.1], 0.0042 * min(q, 1.4), plain),
    sleeve: () => skin(sleeve, [-0.08, -0.08, -0.08], [0.08, 0.2, 0.08], 0.0062 * min(q, 1.15), plain),
    upper: () => skin(upper, [-0.05, -0.05, -0.055], [0.05, 0.3, 0.05], 0.0062 * q, plain),
    fore: () => skin(fore, [-0.045, -0.04, -0.045], [0.05, 0.28, 0.045], 0.0055 * q, plain),
    fist: () => skin(fist, [-0.06, -0.05, -0.055], [0.05, 0.05, 0.095], 0.0031 * q, knuckles),
    palm: () => skin(palm, [-0.07, -0.03, -0.105], [0.05, 0.03, 0.095], 0.0031 * q, knuckles),
  }));
}
const headOf = (i, q) => once(`head${i}/${q}`, () => skin(face(FACES[i]), [-0.115, -0.075, -0.14], [0.115, 0.285, 0.135], 0.0036 * q, flesh));
const hairOf = (k, q) => once(`${k}/${q}`, () => { const H = HAIR[k], tint = (x, y, z, nx, ny) => { const s = 0.72 + 0.4 * clamp(ny) * H.hi * 2 + (H.r > 0.8 ? curl(x, y, z, 210) * -0.22 : sin(atan2(x, -z) * 45 + y * 30) * 0.12); return [s, s, s]; }; return skin(H.f, [-0.16, -0.04, -0.15], [0.16, 0.34, 0.24], 0.0042 * q, tint); });

// ---- cloth: weave, seams, stripes, a number or a print
const weave = (g, w, h, c) => {
  g.fillStyle = c;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${rnd() * 0.05})`;
    rnd() < 0.5 ? g.fillRect(rnd() * w, rnd() * h, 1, 5) : g.fillRect(rnd() * w, rnd() * h, 5, 1);
  }
};
const shirtArt = (o) =>
  canvasTex(1024, 640, (g, w, h) => {
    weave(g, w, h, o.shirt);
    const trim = o.trim ?? '#f4efe2',
      half = w / 2;
    if (o.print === 'stripes') for (let y = 40; y < h; y += 74) { g.fillStyle = trim; g.fillRect(0, y, w, 30); }
    if (o.print === 'hoop') { g.fillStyle = trim; g.fillRect(0, 210, w, 92); g.fillStyle = o.shorts; g.fillRect(0, 242, w, 28); }
    if (o.print === 'sleeves') { g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, 0, w, 120); }
    for (const k of [0, 1]) {
      const cx = half * (k + 0.5);
      g.save();
      g.translate(cx, 0);
      g.textAlign = 'center';
      if (o.num) {
        const T = (t, y, s) => { g.font = `900 ${s}px "Londrina Solid","Arial Narrow",Impact,sans-serif`; g.lineJoin = 'round'; g.lineWidth = s * 0.09; g.strokeStyle = trim; g.strokeText(t, 0, y); g.fillStyle = o.ink ?? '#0c5a34'; g.fillText(t, 0, y); };
        k ? T(o.num, 375, 235) : T(o.num, 270, 84);
        if (!k) { g.fillStyle = o.ink ?? '#0c5a34'; g.beginPath(); for (const [x, y] of [[0, -24], [17, -7], [0, 24], [-17, -7]]) g.lineTo(70 + x, 172 + y); g.fill(); g.strokeStyle = trim; g.lineWidth = 4; g.stroke(); }
      } else if (o.print === 'star') { g.fillStyle = trim; g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * PI) / 5 - PI / 2, r = i % 2 ? 34 : 80; g.lineTo(cos(a) * r, 265 + sin(a) * r); } g.fill(); }
      else if (o.print === 'sun') { g.fillStyle = trim; g.beginPath(); g.arc(0, 280, 74, PI, 0); g.fill(); for (let i = 0; i < 4; i++) g.fillRect(-90 + i * 9, 292 + i * 20, 180 - i * 18, 9); }
      g.restore();
      // seams and hem
      g.strokeStyle = 'rgba(0,0,0,.2)'; g.lineWidth = 2.5; g.setLineDash([7, 5]); g.beginPath(); g.moveTo(half * k, h - 26); g.lineTo(half * (k + 1), h - 26); g.stroke(); g.setLineDash([]);
    }
    const gr = g.createLinearGradient(0, h, 0, h - 130); gr.addColorStop(0, 'rgba(70,44,24,.24)'); gr.addColorStop(1, 'rgba(70,44,24,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
const shortsArt = (o) =>
  canvasTex(1024, 480, (g, w, h) => {
    weave(g, w, h, o.shorts);
    const s = o.stripe ?? '#f4efe2';
    // stripes down the sides, where front meets back
    if (s) for (const x of [0, w / 2, w]) for (const e of [-1, 1]) { g.fillStyle = s; g.fillRect(x + e * 23 - 8, 0, 16, h); g.fillRect(x - 3, 0, 6, h); }
    g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, 42, w, 5); g.fillRect(0, h - 30, w, 3);
    g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(w * 0.25 - 2, 40, 4, h * 0.5); g.fillRect(w * 0.75 - 2, 40, 4, h * 0.5);
    g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 4; for (const e of [-1, 1]) { g.beginPath(); g.moveTo(w * 0.75 + e * 120, 78); g.lineTo(w * 0.75 + e * 52, 78); g.lineTo(w * 0.75 + e * 52, 170); g.lineTo(w * 0.75 + e * 86, 190); g.lineTo(w * 0.75 + e * 120, 170); g.closePath(); g.stroke(); }
  });

export class Kid {
  constructor(sky, scene, o = {}) {
    o = { shirt: '#f3c51b', shorts: '#1c3f8f', skin: '#6b432b', cap: null, hair: 'curls', face: 0, feet: 'thongs', q: 2.3, ...o };
    if (o.num === true) o.num = '10';
    // a little sun through the edges of skin and hair
    const rim = (k) => (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{ vec3 vd=normalize(vHz-cameraPosition); float e=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),3.); outgoingLight+=diffuseColor.rgb*vec3(1.5,.82,.45)*e*(.25+1.6*pow(max(0.,dot(vd,hSun)),2.))*${k.toFixed(2)}; }\n#include <opaque_fragment>`);
    };
    const mat = (p, k = 0) => sky.haze(new THREE.MeshStandardMaterial({ roughness: 0.9, ...p }), k ? rim(k) : undefined),
      P = parts(o.q),
      S = mat({ color: o.skin, vertexColors: true, roughness: 0.52 }, 0.5),
      fabric = { vertexColors: true, roughness: 0.94, side: THREE.DoubleSide },
      top = shirtArt(o),
      T = mat({ ...fabric, color: '#dedede', map: top, bumpMap: top, bumpScale: 0.35 }, 0.12),
      TS = mat({ ...fabric, color: o.print === 'sleeves' ? (o.trim ?? '#f4efe2') : o.shirt }, 0.12),
      low = shortsArt(o),
      H = mat({ ...fabric, color: '#d2d2d2', map: low, bumpMap: low, bumpScale: 0.35 }, 0.1),
      Tr = mat({ color: o.trim ?? '#f4efe2' });
    const g = (this.g = new THREE.Group()),
      add = (geo, m, x = 0, y = 0, z = 0, p = g) => {
        const k = new THREE.Mesh(geo, m);
        k.position.set(x, y, z);
        k.castShadow = k.receiveShadow = true;
        p.add(k);
        return k;
      };
    add(o.feet === 'boots' ? P.shins : P.legs, S);
    add(P.shorts, H);
    this.shoes(o, add, mat);
    const body = (this.body = new THREE.Group());
    g.add(body);
    add(P.shirt, T, 0, 0, 0, body);
    add(P.collar, Tr, 0, 0, 0, body);

    // head
    const hd = (this.head = new THREE.Group());
    hd.position.set(0, 1.396, 0.0);
    hd.scale.setScalar(1.06);
    body.add(hd);
    add(headOf(o.face, o.q), S, 0, 0, 0, hd);
    const Hr = HAIR[o.hair],
      hairM = mat({ color: o.hairColor ?? Hr.c, vertexColors: true, roughness: Hr.r }, 1.1),
      dark = mat({ color: '#140d0b', roughness: 0.8 });
    if (!o.cap || o.hair !== 'curls') add(hairOf(o.cap && o.hair !== 'mullet' && o.hair !== 'tail' ? 'fade' : o.hair, o.q), hairM, 0, 0, 0, hd);
    else add(hairOf('fade', o.q), hairM, 0, 0, 0, hd);
    // eyes that look and blink
    const iris = once('eye', () => canvasTex(128, 64, (c, w, h) => { c.fillStyle = '#efe6dc'; c.fillRect(0, 0, w, h); const r = c.createRadialGradient(64, 32, 2, 64, 32, 15); r.addColorStop(0, '#0a0605'); r.addColorStop(0.42, '#0d0806'); r.addColorStop(0.5, '#4a2a16'); r.addColorStop(0.85, '#2c170c'); r.addColorStop(1, '#120a07'); c.fillStyle = r; c.beginPath(); c.arc(64, 32, 15, 0, 7); c.fill(); })),
      eyeM = mat({ map: iris, roughness: 0.12 }),
      lidM = mat({ color: new THREE.Color(o.skin).multiplyScalar(0.86), roughness: 0.6 }),
      glint = once('glint', () => new THREE.SphereGeometry(0.0021, 8, 6)),
      gm = once('glintM', () => new THREE.MeshBasicMaterial({ color: '#fff' }));
    this.eyes = [];
    this.lids = [];
    for (const s of [-1, 1]) {
      const at = [s * 0.0352, 0.1378, -0.0835],
        e = add(once('ball', () => new THREE.SphereGeometry(0.0163, 22, 16).rotateY(PI / 2)), eyeM, ...at, hd);
      e.castShadow = false;
      const gl = add(glint, gm, s * 0.0352 - 0.004, 0.1432, -0.0992, hd);
      gl.castShadow = false;
      this.eyes.push(e);
      const lid = add(once('lid', () => new THREE.SphereGeometry(0.0176, 22, 10, 0, 7, 0, 1.12)), lidM, ...at, hd),
        lash = add(once('lash', () => new THREE.TorusGeometry(0.0163, 0.0011, 6, 26, PI).rotateX(-PI / 2).translate(0, 0.0075, 0)), dark, 0, 0, 0, lid);
      lash.castShadow = false;
      this.lids.push(lid);
      const under = add(once('under', () => new THREE.SphereGeometry(0.0172, 22, 8, 0, 7, 2.16, 1)), lidM, ...at, hd);
      under.rotation.x = -0.16;
      const brow = add(once('brow', () => { const c = new THREE.CatmullRomCurve3([V(-0.019, -0.001, 0.005), V(-0.009, 0.0045, -0.001), V(0.004, 0.005, -0.001), V(0.019, -0.002, 0.009)]), t = new THREE.TubeGeometry(c, 18, 0.0029, 7), p = t.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i)); return t; }), dark, s * 0.037, 0.1625, -0.0985, hd);
      brow.scale.set(s, 1, 1);
      brow.castShadow = false;
    }
    if (Hr.band) { const b = add(new THREE.TorusGeometry(0.022, 0.009, 8, 20), mat({ color: o.trim ?? '#d8154f' }), ...Hr.band, hd); b.rotation.x = -0.55; }
    if (Hr.bands) for (const s of [-1, 1]) { const b = add(new THREE.TorusGeometry(0.02, 0.0075, 8, 18), mat({ color: '#ffd21f' }), s * 0.066, 0.232, 0.037, hd); b.lookAt(V(s * 2, 1.7, 0.5)); b.rotation.set(0.9, s * 0.9, 0); }
    if (o.cap) this.hat(o, add, mat, hd);

    // arms: shoulder, elbow and wrist are placed every frame
    this.arms = [-1, 1].map((s) => {
      const arm = { s, up: add(P.upper, S), lo: add(P.fore, S), sl: add(P.sleeve, TS), ha: add(P.fist, S) };
      arm.ha.scale.x = -s; // thumbs inwards
      const cuff = add(once('cuff', () => new THREE.TorusGeometry(0.0562, 0.0062, 8, 30).rotateX(PI / 2)), Tr, 0, 0.155, 0, arm.sl);
      cuff.castShadow = false;
      return arm;
    });
    if (o.band) add(new THREE.CylinderGeometry(0.0245, 0.0255, 0.028, 20, 1, true), mat({ color: o.band, side: THREE.DoubleSide }), 0, 0.205, 0, this.arms[0].lo).scale.z = 0.9;
    if (o.watch) { add(new THREE.CylinderGeometry(0.0238, 0.0242, 0.013, 20, 1, true), mat({ color: '#1a1a1b', side: THREE.DoubleSide }), 0, 0.21, 0, this.arms[0].lo); add(new THREE.BoxGeometry(0.022, 0.02, 0.008), mat({ color: '#b9bdc0', roughness: 0.3, metalness: 0.5 }), 0, 0.21, 0.025, this.arms[0].lo); }

    // a tin with the line wound round it, on a stick
    const sp = (this.spool = new THREE.Group()),
      ax = new THREE.Group();
    ax.rotation.z = PI / 2;
    sp.add(ax);
    g.add(sp);
    const W = mat({ color: '#a5713c', roughness: 0.6 }),
      Y = mat({ color: '#f1e9d6', roughness: 0.8, bumpScale: 1.4, bumpMap: once('turns', () => canvasTex(8, 128, (c, w, h) => { for (let i = 0; i < 32; i++) { const r = c.createLinearGradient(0, i * 4, 0, i * 4 + 4); r.addColorStop(0, '#222'); r.addColorStop(0.5, '#fff'); r.addColorStop(1, '#222'); c.fillStyle = r; c.fillRect(0, i * 4, w, 4); } }, false)) }),
      tin = mat({ color: '#c4c6c2', roughness: 0.32, metalness: 0.6 }),
      label = mat({ roughness: 0.5, map: once('label', () => canvasTex(512, 128, (c, w, h) => { c.fillStyle = '#d8154f'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffd21f'; for (let i = 0; i < 5; i++) { const x = (i + 0.5) * (w / 5); c.beginPath(); for (const [a, b] of [[0, 12], [30, 52], [0, 118], [-30, 52]]) c.lineTo(x + a, b); c.fill(); } })) });
    add(new THREE.CylinderGeometry(0.0125, 0.0125, 0.44, 12), W, 0, 0, 0, ax);
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.19, 36, 1, true), label, 0, 0, 0, ax);
    for (const s of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.0512, 0.0512, 0.026, 36), tin, 0, s * 0.082, 0, ax);
      const r = add(new THREE.TorusGeometry(0.052, 0.0036, 8, 36), tin, 0, s * 0.096, 0, ax);
      r.rotation.x = PI / 2;
    }
    this.wound = add(new THREE.CylinderGeometry(1, 1, 0.095, 36), Y, 0, 0, 0, ax);
    scene.add(g);
    this.q = o.q;
    this.hold = V(0, 1.17, -0.36);
    this.spin = 0;
    this.seed = rnd() * 40;
    this.pose = null;
    this.pitch = 0;
  }
  shoes(o, add, mat) {
    for (const { s, foot, turn } of LEG) {
      const f = new THREE.Group();
      f.position.set(foot[0], 0, foot[2]);
      f.rotation.y = -turn;
      this.g.add(f);
      if (o.feet === 'bare') {
        f.position.y = 0;
        continue;
      }
      const sole = (k) => { const p = new THREE.Shape(); [[0, 0.066], [0.03, 0.05], [0.031, 0.005], [0.029, -0.045], [0.044, -0.1], [0.04, -0.138], [0.012, -0.162], [-0.024, -0.164], [-0.04, -0.135], [-0.037, -0.09], [-0.03, -0.04], [-0.031, 0.02], [-0.028, 0.052]].forEach(([x, z], i, a) => { const n = a[(i + 1) % a.length], X = -x * s * k, Z = z * k; if (!i) p.moveTo((X - n[0] * s * k) / 2, (Z + n[1] * k) / 2); else p.quadraticCurveTo(X, Z, (X - n[0] * s * k) / 2, (Z + n[1] * k) / 2); }); p.quadraticCurveTo(0, 0.066 * k, (-0.03 * s * k) / 2, 0.058 * k); return p; };
      const slab = (k, h, y, m) => add(new THREE.ExtrudeGeometry(sole(k), { depth: h, bevelEnabled: true, bevelSize: 0.0016, bevelThickness: 0.0016, bevelSegments: 2, curveSegments: 6 }).rotateX(PI / 2).translate(0, y + h, 0), m, 0, 0, 0, f);
      if (o.feet === 'thongs') {
        slab(1.04, 0.01, 0.0015, mat({ color: o.thong ?? '#2f6fb0', roughness: 0.8 }));
        slab(1.03, 0.0055, 0.0135, mat({ color: '#efe8d8', roughness: 0.85 }));
        const st = mat({ color: o.thong ?? '#2f6fb0', roughness: 0.6 });
        for (const e of [-1, 1]) add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-s * 0.017, 0.022, -0.118), V(-s * 0.017, 0.044, -0.106), V(e * 0.021 - s * 0.005, 0.0565, -0.062), V(e * 0.0365, 0.043, -0.018), V(e * 0.034, 0.019, 0.004)]), 18, 0.0042, 7), st, 0, 0, 0, f);
      } else {
        // canvas football boots, laces round the ankle
        const cv = mat({ color: o.boot ?? '#1d1d20', roughness: 0.85 }), rb = mat({ color: o.boot ? '#efe8d8' : '#121213', roughness: 0.7 }), lace = mat({ color: '#efe8d8' });
        slab(1.1, 0.02, 0.0015, rb);
        add(once(`boot${s}`, () => skin((x, y, z) => { const m = x * s; let d = smin(limb(m, y, z, 0, 0.058, 0.006, 0.002, 0.04, -0.105, 0.043, 0.036), egg(m, y, z, 0.002, 0.036, -0.112, 0.044, 0.028, 0.05), 0.03); d = smin(d, limb(m, y, z, 0, 0.06, 0.008, 0, 0.108, 0.004, 0.041, 0.037), 0.03); d = smax(d, y - 0.105, 0.006); return max(d, 0.02 - y); }, [-0.06, 0.01, -0.18], [0.06, 0.12, 0.07], 0.0058, plain)), mat({ color: o.boot ?? '#1d1d20', vertexColors: true, roughness: 0.88 }), 0, 0, 0, f);
        for (let i = 0; i < 4; i++) { const l = add(new THREE.CylinderGeometry(0.0024, 0.0024, 0.036, 6), lace, 0, 0.074 + i * 0.0085 - 0.004, -0.088 + i * 0.0155, f); l.rotation.z = PI / 2 + (i % 2 ? 0.2 : -0.2); }
        add(new THREE.CylinderGeometry(0.0345, 0.0375, 0.052, 20, 1), mat({ color: '#efe8d8' }), 0, 0.122, 0.004, f);
        const r = add(new THREE.TorusGeometry(0.0365, 0.0026, 6, 24), mat({ color: o.shirt }), 0, 0.138, 0.004, f); r.rotation.x = PI / 2;
      }
    }
  }
  hat(o, add, mat, hd) {
    const c = new THREE.Group();
    c.position.set(0, 0.165, 0.014);
    c.rotation.x = -0.1;
    if (o.capBack) c.rotation.set(0.1, PI, 0);
    hd.add(c);
    const m = mat({ color: o.cap, roughness: 0.9, side: THREE.DoubleSide }), w = mat({ color: o.capFront ?? '#f4efe2', roughness: 0.9 });
    // six panels
    const cr = new THREE.SphereGeometry(0.117, 48, 18, 0, 2 * PI, 0, 1.52), p = cr.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = atan2(z, x), s = 1 - 0.014 * pow(abs(cos(a * 3)), 14); p.setXYZ(i, x * 0.95 * s, y * (1 + 0.12 * clamp(-z / 0.1)) * 0.99, z * 1.06 * s); }
    cr.computeVertexNormals();
    add(cr, m, 0, 0, 0, c);
    const badge = add(new THREE.SphereGeometry(0.1185, 20, 12, PI * 1.32, PI * 0.36, 0.62, 0.68), w, 0, 0, 0, c);
    badge.scale.set(0.96, 1.08, 1.07);
    badge.castShadow = false;
    add(new THREE.SphereGeometry(0.007, 10, 8), m, 0, 0.117, 0, c);
    const br = new THREE.CircleGeometry(0.1, 36, PI, PI).rotateX(-PI / 2), q = br.attributes.position;
    for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = -q.getZ(i); q.setXYZ(i, x * 0.98, -x * x * 2.6 - abs(z) * 0.1, -0.075 - abs(z) * 0.98); }
    br.computeVertexNormals();
    add(br, m, 0, 0.012, 0, c);
    const b2 = add(br.clone().translate(0, -0.0045, 0), m, 0, 0.012, 0, c);
    b2.castShadow = false;
  }
  // world position the line leaves from
  tip(out) {
    return this.g.localToWorld(out.copy(this.hold));
  }
  // friends: 'shade' looks up under a hand, 'point' shows where, 'hips' waits
  stand(pose) {
    this.pose = pose;
    this.spool.visible = false;
    this.spool.traverse((q) => (q.castShadow = false));
    const open = pose === 'shade' ? [1] : pose === 'point' ? [1, -1] : [];
    for (const m of this.arms) if (open.includes(m.s)) m.ha.geometry = parts(this.q).palm;
    return this;
  }
  update(dt, f, t, dir) {
    const rate = f?.rate ?? 0,
      L = f?.L ?? 0,
      T = f?.T ?? 0,
      u = t + this.seed;
    this.spin -= (rate * dt) / 0.06;
    const lean = min(0.14, T * 0.006),
      rl = rate < -0.5 ? 1 : 0,
      ease = min(1, dt * 5);
    if (dir) {
      const y = atan2(-dir.x, -dir.z);
      let d = y * (this.pose ? 0.55 : 0.8) - this.g.rotation.y;
      this.g.rotation.y += d * min(1, dt * 4);
      const up = Math.asin(clamp(dir.y, -1, 1));
      this.pitch += (clamp(up * 0.56, -0.2, 0.56) - this.pitch) * ease;
      this.head.rotation.x = this.pitch + sin(u * 0.7) * 0.015;
      this.head.rotation.y += (clamp(y * 0.2, -0.4, 0.4) + sin(u * 0.43) * 0.05 - this.head.rotation.y) * ease;
      this.head.rotation.z = sin(u * 0.31) * 0.025;
      for (const e of this.eyes) e.rotation.set(clamp((up - this.pitch) * 0.45, -0.2, 0.15), sin(u * 0.5) * 0.08, 0);
    }
    const b0 = u % 3.7,
      shut = b0 < 0.14 ? sin((b0 / 0.14) * PI) : 0;
    for (const l of this.lids) l.rotation.x = -0.3 + this.pitch * 0.2 - shut * 1.05;
    this.body.rotation.x = lean;
    this.body.rotation.z = sin(u * 0.55) * 0.008;
    this.body.position.z = lean * 0.5;
    const br = 1 + sin(u * 1.7) * 0.006;
    this.body.scale.set(1, 1, br);
    const left = 1 - L / 170,
      wr = 0.0525 + 0.034 * left;
    this.wound.scale.set(wr, 0.35 + 0.65 * left, wr);
    this.spool.position.copy(this.hold);
    this.spool.position.y += rl * sin(t * 13) * 0.012;
    this.spool.rotation.x = this.spin;
    for (const m of this.arms) {
      const s = m.s,
        sh = a.set(s * 0.158, 1.302, lean * 0.62 + 0.012),
        h = b.copy(this.spool.position);
      let out = 0.55,
        down = 0.82,
        flat = false;
      if (this.pose === 'shade' && s > 0) {
        h.set(0.075, 1.627, -0.1 + this.pitch * 0.1);
        out = 0.95;
        down = 0.2;
        flat = 'brow';
      } else if (this.pose === 'point' && s > 0) {
        Z.copy(dir ?? UP).applyAxisAngle(UP, -this.g.rotation.y);
        h.copy(sh).addScaledVector(Z.normalize(), 0.49);
        flat = 'aim';
      } else if (this.pose && this.pose !== 'point') {
        h.set(s * 0.178, 0.955, -0.01);
        out = 0.95;
        down = 0.05;
      } else if (this.pose) h.set(s * 0.215, 0.835 + sin(u) * 0.004, -0.03 + sin(u * 0.8) * 0.01);
      else {
        h.x += s * 0.158;
        if (rl) {
          h.y += sin(t * 13 + (s > 0 ? PI : 0)) * 0.05;
          h.z += cos(t * 13 + (s > 0 ? PI : 0)) * 0.05;
        }
      }
      // wrist sits behind the hand
      X.copy(h).sub(sh);
      const l = 0.26,
        W = E.copy(X).normalize().multiplyScalar(0.05),
        w = Q.copy(h);
      if (!this.pose) w.z += 0.05, (w.y -= 0.022);
      else w.sub(W);
      X.copy(w).sub(sh);
      const d = min(0.512, X.length()),
        up = sqrt(max(0.0004, l * l - (d * d) / 4)),
        e = Y.copy(sh).addScaledVector(X, 0.5);
      N.set(s * out, -down, this.pose === 'shade' && s > 0 ? 0.1 : 0.12);
      N.addScaledVector(X, -N.dot(X) / X.lengthSq()).normalize();
      e.addScaledVector(N, up);
      const bone = (o, p, r, turn) => {
        Z.copy(r).sub(p);
        const L = Z.length();
        o.position.copy(p);
        o.scale.y = L / l;
        o.quaternion.setFromUnitVectors(UP, Z.divideScalar(L));
      };
      bone(m.up, sh, e);
      bone(m.lo, e, w);
      bone(m.sl, sh, e);
      m.sl.scale.y = 1;
      m.ha.position.copy(h);
      // knuckles away from the elbow, stick along x
      Z.copy(w).sub(h).normalize();
      if (flat) Z.copy(e).sub(h).normalize();
      const ax = flat === 'brow' ? N.set(0.3, 0.35, -0.9) : N.set(1, 0, 0);
      ax.addScaledVector(Z, -ax.dot(Z)).normalize();
      M.makeBasis(ax, E.crossVectors(Z, ax), Z);
      m.ha.quaternion.setFromRotationMatrix(M);
      m.ha.scale.x = -s;
    }
  }
}
const a = V(),
  b = V(),
  X = V(),
  Y = V(),
  Z = V(),
  N = V(),
  E = V(),
  Q = V(),
  M = new THREE.Matrix4();
