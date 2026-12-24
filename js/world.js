// Terrain, houses, trees, sea and lights
import * as THREE from 'three';
import { SUN, PANO_GLSL, HAZE } from './sky.js';
const { sin, cos, abs, max, min, floor, hypot, PI, exp } = Math;

let sd = 11;
export const seed = (n) => (sd = n);
export const rnd = () => (sd = (sd * 48271) % 2147483647) / 2147483647;
export const rr = (a, b) => a + (b - a) * rnd(),
  pick = (a) => a[floor(rnd() * a.length)];
export const h2 = (x, y) => {
  const s = sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - floor(s);
};
export const sm = (a, b, x) => {
  x = min(1, max(0, (x - a) / (b - a)));
  return x * x * (3 - 2 * x);
};
const vn = (x, y) => {
  const X = floor(x),
    Y = floor(y),
    u = sm(0, 1, x - X),
    v = sm(0, 1, y - Y);
  return (
    (h2(X, Y) * (1 - u) + h2(X + 1, Y) * u) * (1 - v) +
    (h2(X, Y + 1) * (1 - u) + h2(X + 1, Y + 1) * u) * v
  );
};
export const fbm = (x, y, o = 4) => {
  let a = 0.5,
    s = 0;
  for (let i = 0; i < o; i++) {
    s += a * vn(x, y);
    x = x * 2.03 + 17;
    y = y * 2.03 + 5;
    a *= 0.5;
  }
  return s;
};

export function ground(x, z) {
  const shore = -390 + sin(x * 0.008) * 26;
  const t = max(0, min(1.3, (z - shore) / 390));
  let h = 20 * Math.pow(t, 1.5) + 9 * sm(-34, 26, z) + sm(shore + 12, shore + 40, z) * 3;
  h +=
    exp(-((x + 250) ** 2) / 9000 - (z + 130) ** 2 / 16000) * 62 +
    exp(-((x - 285) ** 2) / 11000 - (z + 200) ** 2 / 20000) * 74;
  h += (fbm(x * 0.022, z * 0.022) - 0.47) * 9 * sm(shore + 15, shore + 90, z);
  const d = hypot(x, z);
  h = h + (28 - h) * (1 - sm(6, 22, d)); // the player's own plot
  return h - (z < shore ? min(14, (shore - z) * 0.09) : 0) - 0.5;
}

export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const speck = (g, w, h, n, a, dark = '0,0,0', light = '255,255,255') => {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${rnd() < 0.5 ? dark : light},${rnd() * a})`;
    const s = 1 + rnd() * 3;
    g.fillRect(rnd() * w, rnd() * h, s, s);
  }
};
export const streaks = (g, w, h, n) => {
  for (let i = 0; i < n; i++) {
    const x = rnd() * w,
      l = h * rr(0.2, 0.9),
      gr = g.createLinearGradient(0, 0, 0, l);
    gr.addColorStop(0, `rgba(40,30,22,${rr(0.05, 0.2)})`);
    gr.addColorStop(1, 'rgba(40,30,22,0)');
    g.fillStyle = gr;
    g.fillRect(x, 0, rr(3, 26), l);
  }
};

export class Buf {
  constructor() {
    this.p = [];
    this.n = [];
    this.u = [];
    this.c = [];
  }
  quad(a, b, c, d, n, uv, col) {
    for (const [v, t] of [
      [a, 0],
      [b, 1],
      [c, 2],
      [a, 0],
      [c, 2],
      [d, 3],
    ]) {
      this.p.push(...v);
      this.n.push(...n);
      this.u.push(uv[t][0], uv[t][1]);
      this.c.push(col.r, col.g, col.b);
    }
  }
  // box on its base, turned by rot; us = texture repeats per metre
  box(x, y, z, w, h, d, rot, col, us = 0.5, faces = 'nsewt') {
    const C = cos(rot),
      S = sin(rot),
      P = (a, b, c) => [x + a * C + c * S, y + b, z - a * S + c * C],
      N = (a, c) => [a * C + c * S, 0, -a * S + c * C];
    const W = w / 2,
      D = d / 2,
      o = floor(h2(x, z) * 7) / 7,
      f = (l, k) => [
        [o, o],
        [o + l * us, o],
        [o + l * us, o + k * us],
        [o, o + k * us],
      ];
    if (faces.includes('s'))
      this.quad(P(-W, 0, D), P(W, 0, D), P(W, h, D), P(-W, h, D), N(0, 1), f(w, h), col);
    if (faces.includes('n'))
      this.quad(P(W, 0, -D), P(-W, 0, -D), P(-W, h, -D), P(W, h, -D), N(0, -1), f(w, h), col);
    if (faces.includes('e'))
      this.quad(P(W, 0, D), P(W, 0, -D), P(W, h, -D), P(W, h, D), N(1, 0), f(d, h), col);
    if (faces.includes('w'))
      this.quad(P(-W, 0, -D), P(-W, 0, D), P(-W, h, D), P(-W, h, -D), N(-1, 0), f(d, h), col);
    if (faces.includes('t'))
      this.quad(P(-W, h, D), P(W, h, D), P(W, h, -D), P(-W, h, -D), [0, 1, 0], f(w, d), col);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    for (const [k, a, s] of [
      ['position', this.p, 3],
      ['normal', this.n, 3],
      ['uv', this.u, 2],
      ['color', this.c, 3],
    ])
      g.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
    return g;
  }
}
const col = (h) => new THREE.Color(h);
const PAINT = [
  '#e8c15a',
  '#5fa7b8',
  '#d9785a',
  '#9bbf8a',
  '#e7ddc8',
  '#c9d6dc',
  '#d98fa0',
  '#4d86a8',
  '#efe6d2',
  '#c25b45',
  '#7fb7a4',
  '#e3a35e',
].map(col);

export function buildWorld(scene, sky) {
  seed(11);
  const std = (o) =>
    sky.haze(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, ...o }));
  const add = (g, m, sh = true) => {
    const k = new THREE.Mesh(g, m);
    k.castShadow = sh;
    k.receiveShadow = true;
    k.frustumCulled = false;
    scene.add(k);
    return k;
  };

  // Textures
  const brickT = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#8d7f70';
    g.fillRect(0, 0, w, h);
    const R = 10,
      C = 5,
      bh = h / R,
      bw = w / C;
    for (let j = 0; j < R; j++)
      for (let i = -1; i <= C; i++) {
        const x = i * bw + ((j % 2) * bw) / 2 + 2,
          y = j * bh + 2.5,
          k = h2(((i + C) % C) + j * 9, 3);
        g.fillStyle = `hsl(${15 + k * 9},${36 + k * 14}%,${42 + h2(((i + C) % C) * 3, j) * 14}%)`;
        g.fillRect(x, y, bw - 5, bh - 5);
        g.fillStyle = 'rgba(60,20,8,.22)';
        for (let q = 1; q < 6; q++) g.fillRect(x, y + (q * (bh - 5)) / 6, bw - 5, 2);
      }
    speck(g, w, h, 5000, 0.12);
    streaks(g, w, h, 14);
  });
  const plasterT = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#dedad3';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(${rnd() < 0.5 ? '90,80,66' : '255,255,255'},.05)`;
      g.beginPath();
      g.ellipse(rnd() * w, rnd() * h, rr(20, 120), rr(10, 60), 0, 0, 7);
      g.fill();
    }
    speck(g, w, h, 6000, 0.08);
    streaks(g, w, h, 26);
  });
  const concT = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#a19a90';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(${rnd() < 0.6 ? '50,46,40' : '210,205,195'},.07)`;
      g.beginPath();
      g.ellipse(rnd() * w, rnd() * h, rr(8, 110), rr(8, 70), rnd() * 3, 0, 7);
      g.fill();
    }
    speck(g, w, h, 9000, 0.13);
    g.strokeStyle = 'rgba(40,34,28,.35)';
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      let x = rnd() * w,
        y = rnd() * h;
      g.moveTo(x, y);
      for (let k = 0; k < 9; k++) g.lineTo((x += rr(-24, 24)), (y += rr(-6, 26)));
      g.stroke();
    }
  });
  const winT = canvasTex(512, 256, (g, w, h) => {
    const cell = (i, f) => {
      g.save();
      g.translate(i * 128, 0);
      f();
      g.restore();
    };
    for (let i = 0; i < 4; i++)
      cell(i, () => {
        g.fillStyle = i === 3 ? '#6b4a34' : '#d8d2c6';
        g.fillRect(0, 0, 128, 256);
        if (i < 3) {
          const gr = g.createLinearGradient(0, 0, 0, 256);
          gr.addColorStop(0, i === 2 ? '#ffca78' : '#2c3a44');
          gr.addColorStop(1, i === 2 ? '#d98432' : '#12181c');
          g.fillStyle = gr;
          g.fillRect(9, 9, 110, 238);
          g.fillStyle = '#c9c3b8';
          g.fillRect(60, 9, 7, 238);
          if (i === 1) for (let k = 0; k < 9; k++) g.fillRect(12 + k * 13, 9, 3, 238);
          if (i === 0) {
            g.fillStyle = 'rgba(220,200,180,.35)';
            g.fillRect(9, 9, 50, 238);
          }
        } else {
          g.fillStyle = '#52382a';
          g.fillRect(14, 12, 100, 110);
          g.fillRect(14, 134, 100, 110);
        }
      });
  });
  const winE = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffb65a';
    g.fillRect(256 + 9, 9, 50, 238);
    g.fillRect(256 + 68, 9, 50, 238);
  });

  // Terrain
  {
    const N = 220,
      S = 1000,
      g = new THREE.PlaneGeometry(S, S, N, N);
    g.rotateX(-PI / 2);
    g.translate(0, 0, -280);
    const p = g.attributes.position,
      c = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        y = ground(x, z);
      p.setY(i, y);
      const n = fbm(x * 0.07, z * 0.07),
        b = sm(2.6, 5, y);
      const a = col('#cdb58a')
        .lerp(col('#6d5f45'), b)
        .lerp(col('#46552a'), b * sm(0.36, 0.56, n));
      if (y < 0.3) a.lerp(col('#7a6a4c'), 0.6);
      c.push(a.r, a.g, a.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    g.computeVertexNormals();
    add(g, std({ map: concT, roughness: 1 }));
    g.attributes.uv.array.forEach((v, i, a) => (a[i] = v * 160));
  }

  // Houses
  const B = new Buf(),
    Pl = new Buf(),
    Co = new Buf(),
    Wi = new Buf(),
    white = col('#ffffff'),
    tanks = [],
    roofs = [],
    trees = [],
    lamps = [];
  const slab = col('#b9b2a7');
  function house(x, z, w, d, rot, floors, opt = {}) {
    const C = cos(rot),
      S = sin(rot);
    let lo = 1e9;
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ])
      lo = min(
        lo,
        ground(
          x + ((a * w) / 2) * C + ((b * d) / 2) * S,
          z - ((a * w) / 2) * S + ((b * d) / 2) * C,
        ),
      );
    const top0 = opt.top !== undefined ? opt.top - floors * 2.9 : max(lo, ground(x, z)) + 0.2;
    let y = top0;
    Co.box(x, lo - 2, z, w + 0.3, y - lo + 2, d + 0.3, rot, slab, 0.25);
    const raw = rnd() < 0.52,
      paint = pick(PAINT).clone().offsetHSL(rr(-0.02, 0.02), rr(-0.12, 0.02), rr(-0.08, 0.04));
    for (let f = 0; f < floors; f++) {
      const r = raw || (f > 0 && f === floors - 1 && rnd() < 0.35),
        T = r ? B : Pl,
        c = r ? white.clone().multiplyScalar(rr(0.75, 1.05)) : paint;
      T.box(x, y, z, w, 2.7, d, rot, c, 0.5, 'nsew');
      Co.box(x, y + 2.7, z, w + 0.22, 0.2, d + 0.22, rot, slab, 0.25);
      if (r)
        for (const [a, b] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ])
          Co.box(
            x + a * (w / 2 - 0.06) * C + b * (d / 2 - 0.06) * S,
            y,
            z - a * (w / 2 - 0.06) * S + b * (d / 2 - 0.06) * C,
            0.24,
            2.7,
            0.24,
            rot,
            slab,
            0.3,
            'nsew',
          );
      for (const [side, len, dep] of [
        [0, w, d],
        [1, d, w],
        [2, w, d],
        [3, d, w],
      ]) {
        const A = rot + (side * PI) / 2,
          cA = cos(A),
          sA = sin(A),
          k = len > 6 ? 2 : 1;
        for (let q = 0; q < k; q++) {
          if (rnd() < 0.16) continue;
          const door = f === 0 && q === 0 && side === 2,
            i = door ? 3 : rnd() < 0.16 ? 2 : rnd() < 0.5 ? 0 : 1,
            ww = door ? 0.95 : rr(1, 1.5),
            wh = door ? 2.1 : rr(0.95, 1.25),
            yb = y + (door ? 0.02 : 0.95),
            off = ((q - (k - 1) / 2) * len) / 2 + rr(-0.4, 0.4);
          const P = (a, b) => [
            x + a * cA + (dep / 2 + 0.035) * sA,
            yb + b,
            z - a * sA + (dep / 2 + 0.035) * cA,
          ];
          Wi.quad(
            P(off - ww / 2, 0),
            P(off + ww / 2, 0),
            P(off + ww / 2, wh),
            P(off - ww / 2, wh),
            [sA, 0, cA],
            [
              [i / 4, 0],
              [(i + 1) / 4, 0],
              [(i + 1) / 4, 1],
              [i / 4, 1],
            ],
            white,
          );
          if (!door)
            Co.box(
              x + off * cA + (dep / 2 + 0.07) * sA,
              yb - 0.09,
              z - off * sA + (dep / 2 + 0.07) * cA,
              ww + 0.24,
              0.08,
              0.2,
              A,
              slab,
              0.3,
            );
          if (!door && rnd() < 0.12)
            Co.box(
              x + (off + 1.2) * cA + (dep / 2 + 0.22) * sA,
              yb + 0.1,
              z - (off + 1.2) * sA + (dep / 2 + 0.22) * cA,
              0.75,
              0.5,
              0.42,
              A,
              white,
              0.2,
            );
        }
      }
      y += 2.9;
    }
    const ph = opt.parapet ?? (rnd() < 0.75 ? rr(0.5, 1) : 0);
    if (ph) {
      const T = raw ? B : Pl,
        c = raw ? white : paint;
      for (const [a, b, l] of [
        [0, 1, w],
        [0, -1, w],
        [1, 0, d],
        [-1, 0, d],
      ])
        T.box(
          x + a * (w / 2 - 0.07) * C + b * (d / 2 - 0.07) * S,
          y,
          z - a * (w / 2 - 0.07) * S + b * (d / 2 - 0.07) * C,
          a ? 0.14 : l,
          ph,
          a ? l : 0.14,
          rot,
          c,
          0.5,
        );
    } else
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ])
        Co.box(
          x + a * (w / 2 - 0.15) * C + b * (d / 2 - 0.15) * S,
          y,
          z - a * (w / 2 - 0.15) * S + b * (d / 2 - 0.15) * C,
          0.2,
          rr(0.4, 1.1),
          0.2,
          rot,
          slab,
          0.3,
        );
    if (!opt.clear) {
      if (rnd() < 0.7)
        tanks.push([
          x + rr(-0.28, 0.28) * w,
          y,
          z + rr(-0.28, 0.28) * d,
          rr(0.8, 1.15),
          rnd() < 0.8,
        ]);
      if (rnd() < 0.22) {
        (raw ? B : Pl).box(
          x + w * 0.2 * C,
          y,
          z - w * 0.2 * S,
          w * 0.5,
          2.3,
          d * 0.55,
          rot,
          raw ? white : paint,
          0.5,
          'nsew',
        );
        Co.box(
          x + w * 0.2 * C,
          y + 2.3,
          z - w * 0.2 * S,
          w * 0.56,
          0.1,
          d * 0.62,
          rot,
          col('#b0654a'),
          0.25,
        );
      }
      if (rnd() < 0.3) {
        const X = x + rr(-0.3, 0.3) * w,
          Z = z + rr(-0.3, 0.3) * d,
          H = rr(1.6, 3.2),
          k = col('#77736c');
        Co.box(X, y, Z, 0.05, H, 0.05, 0, k);
        for (let i = 0; i < 4; i++)
          Co.box(X, y + H - 0.1 - i * 0.17, Z, 1 - i * 0.14, 0.03, 0.03, rot, k);
      }
      if (rnd() < 0.2) line(x, y, z, w * 0.7, rot);
    }
    if (rnd() < 0.1) lamps.push(x, y + 0.3, z);
    roofs.push({ x, y, z, w, d });
    return y;
  }
  function line(x, y, z, w, rot) {
    const C = cos(rot),
      S = sin(rot),
      k = col('#8a857c');
    for (const s of [-1, 1])
      Co.box(x + ((s * w) / 2) * C, y, z - ((s * w) / 2) * S, 0.06, 1.9, 0.06, rot, k);
    Co.box(x, y + 1.8, z, w, 0.015, 0.015, rot, k);
    for (let a = -w / 2 + 0.5; a < w / 2 - 0.4; a += rr(0.7, 1.1)) {
      const h = rr(0.6, 1.1);
      Pl.box(
        x + a * C,
        y + 1.8 - h,
        z - a * S,
        rr(0.45, 0.75),
        h,
        0.025,
        rot + rr(-0.12, 0.12),
        pick([...PAINT, white, white]),
        0.8,
      );
    }
  }

  // the player's laje, then the rest of the hillside
  const LAJE = 34;
  Co.box(0, LAJE - 6.2, 0, 11.3, 0.3, 10.3, 0, slab);
  house(0, 0, 11, 10, 0, 2, { top: LAJE, parapet: 0.75, clear: true });
  roofs.pop();
  tanks.push([-3.9, LAJE, -1.6, 1.15, true]);
  line(-4.4, LAJE, 1.6, 4.6, PI / 2);
  Co.box(4.7, LAJE, 2.8, 1.2, 0.45, 0.5, 0.4, col('#c9a27a'));
  for (const [x, z, c, h] of [
    [-4.6, -4.1, '#a5583c', 0.34],
    [-4.05, -4.3, '#d8d0c0', 0.26],
    [4.7, -4.3, '#a5583c', 0.4],
  ]) {
    Co.box(x, LAJE, z, 0.4, h, 0.4, 0.2, col(c), 0.4);
    trees.push([x, LAJE + h + 0.28, z, 0.42]);
  }
  const spots = [
      [-21, -17],
      [20, -14],
      [-33, 2],
      [36, 0],
      [-45, -20],
      [48, -22],
    ],
    homes = [];
  for (const [x, z] of spots) {
    const top = max(ground(x, z) + 6.2, 31.5);
    const y = house(x, z, 9, 9, rr(-0.2, 0.2), 2, { top, parapet: 0.7, clear: true });
    homes.push(new THREE.Vector3(x, y, z));
    roofs.pop();
  }
  const near = (x, z) => hypot(x, z) < 12 || spots.some((s) => hypot(x - s[0], z - s[1]) < 9.5);
  for (let gz = 40; gz > -345; gz -= 9.2)
    for (let gx = -290; gx < 300; gx += 9.4) {
      const x = gx + rr(-1.4, 1.4) + (floor(gz / 9.2) % 2) * 4,
        z = gz + rr(-1.4, 1.4),
        y = ground(x, z);
      if (y < 4.2 || near(x, z)) continue;
      const steep =
          abs(ground(x + 4, z) - ground(x - 4, z)) + abs(ground(x, z + 4) - ground(x, z - 4)),
        g = fbm(x * 0.016 + 40, z * 0.016),
        hill = sm(48, 66, y);
      if (steep > 9 || g > 0.62 || rnd() < 0.07 + hill) {
        for (let k = 0; k < 3; k++) {
          const a = x + rr(-5, 5),
            b = z + rr(-5, 5);
          if (!near(a, b)) trees.push([a, ground(a, b) + rr(2.2, 4), b, rr(2.2, 4.2)]);
        }
        continue;
      }
      const front = z < 0 && abs(x) < 36 && z > -50; // keep the view over the edge open
      house(
        x,
        z,
        rr(5.6, 8.6),
        rr(5.6, 8.4),
        rr(-0.24, 0.24) + (rnd() < 0.2 ? 0.5 : 0),
        front ? 1 : 1 + floor(rnd() * 2.7),
      );
    }
  const bump = (t, s) => ({ map: t, bumpMap: t, bumpScale: s });
  add(B.geo(), std(bump(brickT, 2.2)));
  add(Pl.geo(), std(bump(plasterT, 0.8)));
  add(Co.geo(), std(bump(concT, 1.2)));
  add(
    Wi.geo(),
    std({
      map: winT,
      emissiveMap: winE,
      emissive: 0xffffff,
      emissiveIntensity: 2.4,
      roughness: 0.25,
      metalness: 0.1,
    }),
    false,
  );

  // Water tanks
  {
    const pts = [
        [0, 0],
        [0.62, 0],
        [0.7, 0.75],
        [0.74, 0.77],
        [0.74, 0.84],
        [0.6, 0.9],
        [0.25, 1.02],
        [0, 1.03],
      ].map((p) => new THREE.Vector2(...p)),
      g = new THREE.LatheGeometry(pts, 20),
      m = sky.haze(new THREE.MeshStandardMaterial({ roughness: 0.45 })),
      I = new THREE.InstancedMesh(g, m, tanks.length),
      M = new THREE.Matrix4();
    tanks.forEach(([x, y, z, s, blue], i) => {
      M.makeScale(s, s, s).setPosition(x, y, z);
      I.setMatrixAt(i, M);
      I.setColorAt(i, blue ? col('#1f66ad').offsetHSL(0, 0, rr(-0.05, 0.06)) : col('#b9b6ae'));
    });
    I.castShadow = I.receiveShadow = true;
    I.frustumCulled = false;
    scene.add(I);
  }

  // Trees
  {
    const p = [],
      n = [],
      u = [],
      v = new THREE.Vector3(),
      t = new THREE.Vector3(),
      b = new THREE.Vector3();
    for (let i = 0; i < 150; i++) {
      v.set(rr(-1, 1), rr(-0.75, 1), rr(-1, 1)).normalize();
      const r = rr(0.62, 1) * (0.8 + 0.3 * sin(v.x * 5 + v.z * 4));
      t.set(rr(-1, 1), rr(-1, 1), rr(-1, 1)).cross(v).normalize();
      b.crossVectors(v, t).addScaledVector(v, rr(-0.6, 0.6)).normalize();
      const s = rr(0.2, 0.36),
        q = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, -1],
          [1, 1],
          [-1, 1],
        ];
      for (const [x, y] of q) {
        p.push(
          v.x * r + (t.x * x + b.x * y) * s,
          v.y * r * 0.8 + (t.y * x + b.y * y) * s,
          v.z * r + (t.z * x + b.z * y) * s,
        );
        n.push(v.x, v.y * 0.8 + 0.3, v.z);
        u.push((x + 1) / 2, (y + 1) / 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    const leaf = canvasTex(256, 256, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) {
        c.save();
        const a = rnd() * 7,
          r = Math.sqrt(rnd()) * 100;
        c.translate(128 + cos(a) * r, 128 + sin(a) * r);
        c.rotate(rnd() * 7);
        c.fillStyle = `hsl(${rr(74, 108)},${rr(28, 46)}%,${rr(24, 44)}%)`;
        c.beginPath();
        c.ellipse(0, 0, rr(10, 20), rr(4, 8), 0, 0, 7);
        c.fill();
        c.restore();
      }
    });
    const m = sky.haze(
      new THREE.MeshStandardMaterial({
        map: leaf,
        alphaTest: 0.45,
        side: THREE.DoubleSide,
        roughness: 0.8,
      }),
      (sh) => {
        sh.fragmentShader = sh.fragmentShader
          .replace(
            '#include <normal_fragment_begin>',
            'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;',
          )
          .replace(
            '#include <opaque_fragment>',
            'outgoingLight+=diffuseColor.rgb*vec3(1.6,1.15,.45)*pow(max(0.,dot(normalize(vHz-cameraPosition),hSun)),4.)*.5;\n#include <opaque_fragment>',
          );
      },
    );
    const I = new THREE.InstancedMesh(g, m, trees.length),
      M = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      e = new THREE.Euler();
    trees.forEach(([x, y, z, s], i) => {
      M.compose(
        v.set(x, y, z),
        q.setFromEuler(e.set(0, rnd() * 6, 0)),
        t.set(s, s * rr(0.8, 1.15), s),
      );
      I.setMatrixAt(i, M);
      I.setColorAt(i, col('#ffffff').multiplyScalar(rr(0.7, 1.1)));
    });
    I.castShadow = I.receiveShadow = true;
    I.frustumCulled = false;
    scene.add(I);
  }

  // Palms
  {
    const P = new Buf(),
      br = col('#7b6a55'),
      gr = col('#4f6a2c');
    for (let i = 0; i < 9; i++) {
      const y = i * 0.95,
        o = 0.012 * i * i;
      P.box(o, y, 0, 0.3 - i * 0.015, 1, 0.3 - i * 0.015, i * 0.3, br, 0.5);
    }
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * PI * 2 + rr(-0.15, 0.15),
        L = rr(2.7, 3.5),
        up = rr(0.2, 0.9);
      let px = 0.8,
        py = 8.6,
        pz = 0;
      for (let k = 0; k < 7; k++) {
        const t0 = k / 7,
          t1 = (k + 1) / 7,
          f = (t) => [0.8 + cos(a) * L * t, 8.6 + up * t * 2 - 3 * t * t, sin(a) * L * t],
          A = f(t0),
          Q = f(t1),
          wA = 0.5 * (1 - t0 * 0.75),
          wQ = 0.5 * (1 - t1 * 0.75),
          sx = -sin(a),
          sz = cos(a);
        for (const s of [-1, 1])
          P.quad(
            A,
            Q,
            [Q[0] + sx * wQ * s, Q[1] - 0.28, Q[2] + sz * wQ * s],
            [A[0] + sx * wA * s + cos(a) * 0.1, A[1] - 0.28, A[2] + sz * wA * s],
            [0, 1, 0],
            [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 1],
            ],
            gr,
          );
      }
    }
    const L = [];
    for (let x = -420; x < 430; x += rr(9, 22)) {
      const z = -390 + sin(x * 0.008) * 26 + rr(26, 38);
      L.push([x, ground(x, z) - 0.2, z]);
    }
    const I = new THREE.InstancedMesh(P.geo(), std({ side: THREE.DoubleSide }), L.length),
      M = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      Y = new THREE.Vector3(0, 1, 0),
      v = new THREE.Vector3(),
      s = new THREE.Vector3();
    L.forEach(([x, y, z], i) => {
      const k = rr(0.8, 1.25);
      M.compose(v.set(x, y, z), q.setFromAxisAngle(Y, rnd() * 6), s.set(k, k, k));
      I.setMatrixAt(i, M);
    });
    I.frustumCulled = false;
    scene.add(I);
  }

  // Peaks
  {
    const peaks = [
      [-1250, -3300, 330, 396, 0.5],
      [-900, -3150, 330, 200, 0.6],
      [1500, -3900, 560, 520, 0.55],
      [2050, -4100, 620, 640, 0.5],
      [-2900, -4300, 1300, 560, 0.9],
      [3600, -4300, 1400, 700, 0.9],
      [420, -6100, 900, 190, 0.8],
      [-300, -6400, 700, 130, 0.8],
      [-4300, -5300, 1700, 820, 1],
    ];
    const mt = (x, z) => {
      let h = -30;
      for (const [a, b, r, H, e] of peaks) {
        const d = hypot((x - a) * (1 + 0.12 * sin(z * 0.004)), (z - b) * 0.8) / r;
        if (d < 1.5)
          h = max(
            h,
            H * Math.pow(max(0, 1 - d * d), e) -
              25 +
              (d < 1
                ? (fbm(x * 0.004 + a, z * 0.004) - 0.5) * H * 0.5 * (e > 0.7 ? 1.6 : 0.35) * (1 - d)
                : 0),
          );
      }
      return h + (h > -20 ? (fbm(x * 0.02, z * 0.02) - 0.5) * 34 : 0);
    };
    const g = new THREE.PlaneGeometry(12000, 5200, 420, 180);
    g.rotateX(-PI / 2);
    g.translate(0, 0, -5000);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, mt(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    const n = g.attributes.normal,
      c = [],
      G = col('#33421f'),
      R = col('#6b6258');
    for (let i = 0; i < p.count; i++) {
      const k = R.clone().lerp(
        G,
        sm(0.45, 0.8, n.getY(i) + (fbm(p.getX(i) * 0.01, p.getZ(i) * 0.01) - 0.5) * 0.5),
      );
      c.push(k.r, k.g, k.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    add(g, std({ roughness: 1 }), false).receiveShadow = false;
  }

  // Sea
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(24000, 14000),
    new THREE.ShaderMaterial({
      uniforms: { ...sky.u, hSun: { value: SUN }, time: { value: 0 } },
      vertexShader:
        'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
      fragmentShader: `varying vec3 w; uniform sampler2D panoA; uniform vec3 hSun; uniform float time; ${PANO_GLSL} ${HAZE}
      float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      vec3 nz(vec2 p){ vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f),d=6.*f*(1.-f); float a=h1(i),b=h1(i+vec2(1,0)),c=h1(i+vec2(0,1)),e=h1(i+1.); return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+e)*u.x*u.y, d*(vec2(b-a,c-a)+(a-b-c+e)*u.yx)); }
      void main(){ vec3 v=w-cameraPosition; float d=length(v); v/=d; vec2 g=vec2(0); float a=1.,f=.05,k=1./(1.+d*.0011); vec2 q=w.xz; mat2 m=mat2(.8,.6,-.6,.8);
        for(int i=0;i<6;i++){ vec3 n=nz(q*f+vec2(time*.35*float(i+1)*.5,time*.55)); g+=n.yz*a*.115*mix(1.,k,float(i)/5.); q=m*q; f*=2.05; a*=.86; }
        vec3 N=normalize(vec3(-g.x,1.,-g.y)); vec3 r=reflect(v,N); r.y=abs(r.y)+.01; float F=.02+.98*pow(1.-max(0.,dot(-v,N)),5.); F=min(F,.75);
        vec3 s=textureLod(panoA,panoUV(normalize(r)),0.).rgb; float shore=-390.+sin(w.x*.008)*26., dep=clamp((shore-w.z)/150.,0.,1.);
        vec3 deep=mix(vec3(.10,.34,.32),vec3(.012,.075,.115),pow(dep,.5))*1.5; vec3 c=mix(deep,s,F);
        float sp=pow(max(0.,dot(normalize(r),hSun)),420.)*60.+pow(max(0.,dot(normalize(r),hSun)),60.)*1.2; c+=vec3(1.,.66,.34)*sp;
        float wv=sin((shore-w.z)*.16+time*.55+nz(w.xz*.03).x*4.); float foam=smoothstep(.86,.99,wv)*smoothstep(70.,4.,shore-w.z)*smoothstep(.35,.6,nz(w.xz*.45).x+.2); foam=max(foam,smoothstep(5.,0.,shore-w.z+sin(w.x*.1+time*.5)*2.)*.7);
        c=mix(c,vec3(1.5,1.3,1.1),foam*.8); gl_FragColor=vec4(haze(c,w),1.); }`,
    }),
  );
  sea.rotation.x = -PI / 2;
  sea.position.set(0, -0.55, -7200);
  scene.add(sea);

  // Light
  const sun = new THREE.DirectionalLight(new THREE.Color(1, 0.66, 0.36), 9);
  sun.position
    .copy(SUN)
    .multiplyScalar(500)
    .add(new THREE.Vector3(0, 0, -150));
  sun.target.position.set(0, 10, -150);
  sun.castShadow = true;
  const c = sun.shadow.camera;
  c.left = -240;
  c.right = 240;
  c.top = 90;
  c.bottom = -70;
  c.near = 100;
  c.far = 900;
  sun.shadow.mapSize.set(4096, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.25;
  scene.add(sun, sun.target);
  roofs.sort((a, b) => a.z - b.z);
  const roofAt = (x, z) => {
    let y = ground(x, z);
    for (const r of roofs) if (abs(r.x - x) < r.w / 2 && abs(r.z - z) < r.d / 2) y = max(y, r.y);
    return y;
  };
  return { LAJE, homes, sun, roofAt, tick: (t) => (sea.material.uniforms.time.value = t) };
}
