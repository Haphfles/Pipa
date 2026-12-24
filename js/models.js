// Kite, line and character models
import * as THREE from 'three';
import { Rope } from './physics.js';
import { SUN } from './sky.js';
import { MODELS, SIZES, TAILS, drawArt, halfWidth } from './design.js';
const { sin, cos, abs, PI } = Math;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const LOOKS = [
  { a: '#d8154f', b: '#ffd21f', c: '#ffffff', d: 'star' },
  { a: '#1560c8', b: '#ffffff', c: '#ffb300', d: 'split' },
  { a: '#0d9a55', b: '#f7e04a', c: '#0b3f8a', d: 'diamond' },
  { a: '#f26a12', b: '#2a1450', c: '#ffe9c9', d: 'bands' },
  { a: '#6a2bb8', b: '#46d3d9', c: '#ffffff', d: 'split' },
  { a: '#e9e4d8', b: '#d11f26', c: '#161616', d: 'diamond' },
];
// fibres and folds in the paper
function creases(g, S) {
  for (let i = 0; i < 1500; i++) {
    g.strokeStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '40,10,0'},${Math.random() * 0.07})`;
    g.lineWidth = 1;
    const x = Math.random() * S,
      y = Math.random() * S,
      a = Math.random() * 7,
      l = 8 + Math.random() * 26;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + cos(a) * l, y + sin(a) * l);
    g.stroke();
  }
  for (let i = 0; i < 7; i++) {
    g.strokeStyle = 'rgba(40,10,0,.1)';
    g.lineWidth = 2;
    g.beginPath();
    let x = Math.random() * S,
      y = Math.random() * S;
    g.moveTo(x, y);
    for (let k = 0; k < 4; k++)
      g.lineTo((x += Math.random() * 90 - 45), (y += Math.random() * 90 - 45));
    g.stroke();
  }
}
function paper(L) {
  const S = 512,
    c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'),
    X = (x) => (x / 2.3 + 0.5) * S,
    Y = (y) => (0.5 - y / 2.3) * S;
  const poly = (p, f) => {
    g.fillStyle = f;
    g.beginPath();
    p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](X(x), Y(y)));
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(30,10,10,.28)';
    g.lineWidth = 5;
    g.stroke();
  };
  g.fillStyle = L.a;
  g.fillRect(0, 0, S, S);
  if (L.d === 'star') {
    poly(
      [
        [0, 0.8],
        [0.5, 0.1],
        [0, -0.6],
        [-0.5, 0.1],
      ],
      L.b,
    );
    poly(
      [
        [0, 0.42],
        [0.24, 0.1],
        [0, -0.22],
        [-0.24, 0.1],
      ],
      L.c,
    );
    poly(
      [
        [-1, -0.62],
        [1, -0.62],
        [1, -1.2],
        [-1, -1.2],
      ],
      L.b,
    );
  }
  if (L.d === 'split') {
    poly(
      [
        [0, 1.2],
        [1.2, 1.2],
        [1.2, 0.06],
        [0, 0.06],
      ],
      L.b,
    );
    poly(
      [
        [0, 0.06],
        [-1.2, 0.06],
        [-1.2, -1.2],
        [0, -1.2],
      ],
      L.b,
    );
    poly(
      [
        [0, 0.5],
        [0.4, 0.06],
        [0, -0.38],
        [-0.4, 0.06],
      ],
      L.c,
    );
  }
  if (L.d === 'diamond') {
    poly(
      [
        [0, 0.95],
        [0.72, 0.1],
        [0, -0.85],
        [-0.72, 0.1],
      ],
      L.b,
    );
    g.beginPath();
    g.fillStyle = L.c;
    g.arc(X(0), Y(0.08), 64, 0, 7);
    g.fill();
  }
  if (L.d === 'bands') {
    poly(
      [
        [-1, 0.62],
        [1, 0.62],
        [1, 0.2],
        [-1, 0.2],
      ],
      L.b,
    );
    poly(
      [
        [-1, -0.2],
        [1, -0.2],
        [1, -0.55],
        [-1, -0.55],
      ],
      L.b,
    );
    poly(
      [
        [-1, 0.2],
        [1, 0.2],
        [1, -0.2],
        [-1, -0.2],
      ],
      L.c,
    );
  }
  creases(g, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const glow = (sh) => {
  sh.fragmentShader = sh.fragmentShader.replace(
    '#include <opaque_fragment>',
    `
  { float bk=max(0.,dot(-normal,normalize((viewMatrix*vec4(hSun,0.)).xyz))); float fr=max(0.,dot(normalize(vHz-cameraPosition),hSun));
    vec3 th=diffuseColor.rgb*sqrt(diffuseColor.rgb+.02); outgoingLight+=th*vec3(1.,.74,.46)*bk*(1.5+2.6*pow(fr,5.)); }
  #include <opaque_fragment>`,
  );
};

const bowZ = (x, y) =>
  (-0.24 * x * x) / 0.74 + 0.05 * sin((x * PI) / 0.8) * sin((x * PI) / 0.8) * cos(y * 3);
function sail(model = 'pipa') {
  const p = [],
    u = [],
    C = 14;
  // rows land on every corner of the outline
  const rows = [];
  MODELS[model].side.forEach(([y], i, side) => {
    if (!i) return rows.push(y);
    const y0 = side[i - 1][0],
      n = Math.ceil((y0 - y) / 0.1);
    for (let k = 1; k <= n; k++) rows.push(y0 + ((y - y0) * k) / n);
  });
  rows.reverse();
  const R = rows.length - 1;
  const P = (i, j) => [((j / C) * 2 - 1) * halfWidth(model, rows[i]), rows[i]];
  for (let i = 0; i < R; i++)
    for (let j = 0; j < C; j++)
      for (const [a, b] of [
        [0, 0],
        [0, 1],
        [1, 1],
        [0, 0],
        [1, 1],
        [1, 0],
      ]) {
        const [x, y] = P(i + a, j + b);
        p.push(x, y, bowZ(x, y));
        u.push(x / 2.3 + 0.5, y / 2.3 + 0.5);
      }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  const n = [];
  for (let i = 0; i < p.length; i += 3) {
    const e = 0.01,
      x = p[i],
      y = p[i + 1],
      z = bowZ(x, y);
    const v = V(-(bowZ(x + e, y) - z) / e, -(bowZ(x, y + e) - z) / e, 1).normalize();
    n.push(v.x, v.y, v.z);
  }
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  return g;
}
const tube = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, r, 5);
const TS = 0.36; // tail segment length

export class PipaKit {
  constructor(sky) {
    this.wood = sky.haze(new THREE.MeshStandardMaterial({ color: '#b98d52', roughness: 0.6 }));
    this.sky = sky;
    this.standard = this.frame('pipa');
    this.own = null;
    this.mats = LOOKS.map((L) =>
      sky.haze(
        new THREE.MeshStandardMaterial({ map: paper(L), side: THREE.DoubleSide, roughness: 0.7 }),
        glow,
      ),
    );
    const s = new THREE.PlaneGeometry(1, 1, 1, 3);
    this.strip = s;
    this.tailM = sky.haze(
      new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6 }),
      glow,
    );
  }
  frame(model) {
    const spar = (y) =>
      tube(
        [-1, -0.5, 0, 0.5, 1].map((t) => {
          const x = t * halfWidth(model, y);
          return V(x, y, bowZ(x, y) + 0.018);
        }),
        0.013,
      );
    const { side, spars } = MODELS[model],
      top = side[0][0] + 0.04,
      end = side.at(-1)[0];
    return {
      sail: sail(model),
      sticks: spars.length
        ? [
            tube([V(0, top, 0.02), V(0, 0, 0.02), V(0, end - 0.04, 0.02)], 0.016),
            ...spars.map(spar),
          ]
        : [],
      end,
      scale: 1,
      tail: TAILS.medium,
    };
  }
  // build the player's kite
  setDesign(d, ink) {
    for (const o of [this.own?.sail, ...(this.own?.sticks ?? [])]) o?.dispose();
    this.own = { ...this.frame(d.model), scale: SIZES[d.size].scale, tail: TAILS[d.tail] };
    this.paintDesign(d, ink);
  }
  // draw a design with its ink and creases
  sheet(c, d, ink) {
    if (!this.wrinkle) {
      this.wrinkle = document.createElement('canvas');
      this.wrinkle.width = this.wrinkle.height = 512;
      creases(this.wrinkle.getContext('2d'), 512);
    }
    const g = c.getContext('2d'),
      S = c.width;
    drawArt(g, S, d);
    if (ink) g.drawImage(ink, 0, 0, S, S);
    g.drawImage(this.wrinkle, 0, 0, S, S);
  }
  paintDesign(d, ink) {
    if (!this.art) {
      const c = document.createElement('canvas');
      c.width = c.height = 1024;
      this.art = new THREE.CanvasTexture(c);
      this.art.colorSpace = THREE.SRGBColorSpace;
      this.art.anisotropy = 8;
      this.mats[0].map.dispose();
      this.mats[0].map = this.art;
    }
    this.sheet(this.art.image, d, ink);
    this.art.needsUpdate = true;
    this.tails = d.tails;
    Object.assign(LOOKS[0], { a: d.a, b: d.b, c: d.c });
  }
}
const M = new THREE.Matrix4(),
  X = V(),
  Y = V(),
  Z = V(),
  a = V(),
  b = V(),
  q = new THREE.Quaternion();

export class Pipa {
  constructor(kit, scene, lines, f) {
    this.f = f;
    this.scene = scene;
    this.g = new THREE.Group();
    this.kit = kit;
    const L = LOOKS[f.look],
      k = (this.k = (f.look === 0 && kit.own) || kit.standard);
    this.g.scale.setScalar(k.scale);
    this.g.add(
      new THREE.Mesh(k.sail, kit.mats[f.look]),
      ...k.sticks.map((s) => new THREE.Mesh(s, kit.wood)),
    );
    this.tail = new Rope(k.tail.n, TS);
    this.tail.reset(f.pos, V(0, -1, 0));
    this.tailTip = V();
    this.strips = new THREE.InstancedMesh(kit.strip, kit.tailM, Math.max(1, k.tail.strips * 6));
    this.strips.visible = k.tail.strips > 0;
    this.strips.frustumCulled = false;
    this.paintTail(f.look === 0 && kit.tails ? kit.tails : [L.a, L.b, L.c]);
    this.main = new Line(40, f.look === 0 ? [1.9, 1.75, 1.5] : [1.25, 1.05, 0.95]);
    this.stub = null;
    scene.add(this.g, this.strips);
    lines.add(this.main.mesh);
    this.lines = lines;
    this.g.traverse((o) => (o.frustumCulled = false));
  }
  paintTail(colors) {
    const cs = colors.map((h) => new THREE.Color(h));
    for (let i = 0; i < this.strips.count; i++) this.strips.setColorAt(i, cs[((i / 6) | 0) % 3]);
    this.strips.instanceColor.needsUpdate = true;
  }
  update(dt, wind, hand, contact, ground) {
    const f = this.f;
    Y.copy(f.nose);
    Z.copy(f.normal).negate();
    if (!f.cut) {
      const y = Z.y;
      a.set(Z.x, 0, Z.z).normalize();
      b.copy(hand).sub(f.pos).setY(0).normalize();
      a.lerp(b, 0.5).normalize();
      a.multiplyScalar(Math.sqrt(1 - y * y * 0.2)).y = y * 0.45;
      Z.lerp(a, f.hold).normalize();
      Y.addScaledVector(Z, -Y.dot(Z)).normalize();
    }
    X.crossVectors(Y, Z).normalize();
    Z.crossVectors(X, Y);
    M.makeBasis(X, Y, Z);
    this.g.quaternion.setFromRotationMatrix(M);
    this.g.position.copy(f.pos);
    this.g.rotateY(sin(wind.t * 21 + f.id) * 0.012 * Math.min(2, f.air / 5));
    a.copy(f.pos).addScaledVector(Y, this.k.end * this.k.scale);
    this.tail.step(Math.min(dt, 0.033), a, wind, 5, f.landed ? ground : null);
    let k = 0;
    const w = wind.t;
    for (let i = 1; i <= this.k.tail.strips; i++) {
      const A = this.tail.p[i - 1],
        B = this.tail.p[i];
      a.copy(B).sub(A);
      const len = a.length() || 0.01;
      a.divideScalar(len);
      for (let j = 0; j < 6; j++) {
        const an = (j * PI) / 3 + i * 1.1 + sin(w * 11 + i * 0.8 + j) * 0.45;
        X.set(cos(an), sin(an) * 0.3, sin(an));
        X.addScaledVector(a, -X.dot(a)).normalize();
        b.copy(X)
          .addScaledVector(a, 0.55 + 0.25 * sin(w * 13 + i + j * 2))
          .normalize();
        Z.crossVectors(b, a).normalize();
        Y.crossVectors(b, Z);
        const L = 0.3;
        M.makeBasis(a.clone().multiplyScalar(0.055), b.multiplyScalar(L), Z);
        X.copy(A)
          .addScaledVector(a, (len * j) / 6)
          .addScaledVector(b, 0.5);
        M.setPosition(X);
        this.strips.setMatrixAt(k++, M);
      }
    }
    this.strips.instanceMatrix.needsUpdate = true;
    const n = this.main.n,
      pts = this.main.pts;
    if (!f.cut) {
      const d = hand.distanceTo(f.pos),
        slack = Math.max(0, f.L - d),
        sag = Math.max(
          Math.min((0.02 * f.L * 3.5) / (f.T + 2.5), 5),
          slack > 0.15 ? Math.sqrt(0.375 * d * slack) * (1 - Math.min(1, f.T / 3)) : 0,
        );
      this.sag = (this.sag ?? sag) + (sag - (this.sag ?? sag)) * Math.min(1, dt * 7);
      const c = contact && (contact.me === f || contact.r === f) ? contact : null,
        s0 = c ? (contact.r === f ? c.t : c.s) : 0,
        own = c ? (contact.r === f ? c.q : c.p) : null;
      if (c) b.copy(c.p).add(c.q).multiplyScalar(0.5).sub(own);
      this.hook = (this.hook ?? 0) + ((c ? 1 : 0) - (this.hook ?? 0)) * Math.min(1, dt * 14);
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1),
          h = 4 * t * (1 - t),
          hum = sin(t * PI * 3) * sin(w * 38 + f.id) * 0.012 * Math.min(4, f.T * 0.2);
        pts[i].lerpVectors(hand, f.pos, t);
        pts[i].y -= this.sag * h;
        pts[i].z -= this.sag * h * 0.45;
        pts[i].x += hum;
        if (c)
          pts[i].addScaledVector(
            b,
            this.hook * Math.min(t / Math.max(0.03, s0), (1 - t) / Math.max(0.03, 1 - s0)),
          ).y += this.sag * h * this.hook * 0.8;
      }
      a.copy(f.nose)
        .multiplyScalar(0.3)
        .addScaledVector(f.normal, -0.12)
        .multiplyScalar(this.k.scale);
      for (let i = 0; i < n; i++) pts[i].addScaledVector(a, i / (n - 1));
    } else {
      if (!this.rope) {
        const cutAt = f.at,
          m = 16,
          top = Math.max(1, Math.round(n * cutAt));
        this.rope = new Rope(m, Math.max(0.4, f.trail / (m - 1)));
        this.rope.p.forEach((p, i) => {
          p.copy(pts[Math.max(0, Math.round((n - 1) * (1 - ((1 - cutAt) * i) / (m - 1))))]);
          this.rope.o[i].copy(p);
        });
        this.stub = new Line(18, [1.4, 1.25, 1.1]);
        this.lines.add(this.stub.mesh);
        this.srope = new Rope(18, Math.max(0.4, (f.L * cutAt) / 17));
        this.srope.p.forEach((p, i) => {
          p.copy(pts[Math.round(((n - 1) * cutAt * i) / 17)]);
          this.srope.o[i].copy(p);
        });
        this.age = 0;
      }
      this.age += dt;
      const h = Math.min(dt, 0.033);
      this.rope.step(h, f.pos, wind, 1.6, ground, 6);
      for (let i = 0; i < n; i++) {
        const t = (i / (n - 1)) * (this.rope.n - 1),
          k = Math.min(this.rope.n - 2, t | 0);
        pts[i].lerpVectors(this.rope.p[k], this.rope.p[k + 1], t - k);
      }
      if (this.stub) {
        this.srope.seg = Math.max(0.02, this.srope.seg - dt * 0.5);
        this.srope.step(h, f.hand, wind, 1.4, ground, 7);
        this.stub.pts.forEach((p, i) => p.copy(this.srope.p[i]));
        this.stub.commit();
        if (this.age > 7) {
          this.lines.remove(this.stub.mesh);
          this.stub.dispose();
          this.stub = null;
        }
      }
    }
    this.main.commit();
  }
  dispose() {
    this.scene.remove(this.g, this.strips);
    this.strips.dispose();
    this.lines.remove(this.main.mesh);
    this.main.dispose();
    if (this.stub) {
      this.lines.remove(this.stub.mesh);
      this.stub.dispose();
    }
  }
}

// screen-space ribbon with a minimum width
export const lineU = { res: { value: new THREE.Vector2(1, 1) }, px: { value: 1.7 } };
class Line {
  constructor(n, color) {
    this.n = n;
    this.pts = Array.from({ length: n }, () => V());
    const g = new THREE.BufferGeometry(),
      N = n * 2;
    this.P = new THREE.BufferAttribute(new Float32Array(N * 3), 3);
    this.Q = new THREE.BufferAttribute(new Float32Array(N * 3), 3);
    const s = new Float32Array(N),
      ix = [];
    for (let i = 0; i < n; i++) {
      s[i * 2] = 1;
      s[i * 2 + 1] = -1;
      if (i < n - 1) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    g.setAttribute('position', this.P);
    g.setAttribute('dirp', this.Q);
    g.setAttribute('sd', new THREE.BufferAttribute(s, 1));
    g.setIndex(ix);
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { ...lineU, col: { value: V(...color) }, hSun: { value: SUN } },
      vertexShader: `attribute vec3 dirp; attribute float sd; uniform vec2 res; uniform float px; varying float e,al,gl; varying vec3 w; uniform vec3 hSun;
        void main(){ w=position; vec4 v=viewMatrix*vec4(position,1.), v2=viewMatrix*vec4(position+dirp*.05,1.); vec4 c=projectionMatrix*v, c2=projectionMatrix*v2; vec2 d=(c2.xy/max(.01,c2.w)-c.xy/max(.01,c.w))*res; d=length(d)>1e-6?normalize(d):vec2(1,0);
        float wpx=.011*projectionMatrix[1][1]*res.y*.5/max(.1,-v.z), k=max(wpx,px); al=clamp(.45+wpx*.9,.0,1.)*smoothstep(.15,1.2,-v.z); e=sd; gl=pow(max(0.,1.-abs(dot(dirp,normalize(hSun+normalize(cameraPosition-position))))),14.); c.xy+=vec2(-d.y,d.x)*sd*(k*.5+.6)/res*2.*c.w; gl_Position=c; }`,
      fragmentShader: `varying float e,al,gl; varying vec3 w; uniform vec3 col; void main(){ float s=fract(sin(dot(floor(w*7.),vec3(12.9,78.2,37.7)))*43758.5); gl_FragColor=vec4(col*(.7+gl*1.6*(.4+s)),al*smoothstep(1.,.45,abs(e))); }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }
  commit() {
    const p = this.P.array,
      q = this.Q.array,
      t = this.pts;
    for (let i = 0; i < this.n; i++) {
      const A = t[Math.max(0, i - 1)],
        B = t[Math.min(this.n - 1, i + 1)],
        C = t[i];
      let x = B.x - A.x,
        y = B.y - A.y,
        z = B.z - A.z;
      const l = Math.hypot(x, y, z) || 1;
      for (let k = 0; k < 2; k++) {
        const o = (i * 2 + k) * 3;
        p[o] = C.x;
        p[o + 1] = C.y;
        p[o + 2] = C.z;
        q[o] = x / l;
        q[o + 1] = y / l;
        q[o + 2] = z / l;
      }
    }
    this.P.needsUpdate = this.Q.needsUpdate = true;
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

