// Brick wall where the player's pipas hang
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MODELS, SIZES, SPAN, outline } from './design.js';
import { PRICE } from './collection.js';
const { sin, cos, PI, random, floor, ceil, min, max } = Math;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rr = (a, b) => a + (b - a) * random();

const BW = 0.39,
  BH = 0.19,
  GAP = 0.022,
  COLS = 44,
  ROWS = 62;
const CW = 1.14, // room for one pipa
  CH = 2.12,
  SCALE = 0.36;
const TUFTS = { none: 0, short: 7, medium: 11, long: 16 };

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}
const texture = (c, srgb = true) => {
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const grain = (g, w, h, n, a) => {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${random() < 0.5 ? '30,12,4' : '255,225,195'},${random() * a})`;
    const s = rr(1, 3.5);
    g.fillRect(random() * w, random() * h, s, s);
  }
};

// hollow clay brick: ridged face, or laid sideways with the holes showing
function brickMaps(holes) {
  const w = 384,
    h = 192;
  const cement = Array.from({ length: holes ? 4 : 8 }, () => [
    random() * w,
    random() < 0.5 ? rr(-10, 14) : h + rr(-14, 10),
    rr(20, 90),
    rr(6, 22),
  ]);
  const face = (g, base, line, lit, hole) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    if (holes) {
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 2; j++) {
          g.fillStyle = hole;
          g.beginPath();
          g.roundRect(22 + i * 88, 18 + j * 82, 74, 72, 12);
          g.fill();
        }
      return;
    }
    for (let y = 13; y < h - 8; y += 21) {
      g.fillStyle = line;
      g.fillRect(0, y, w, 7);
      g.fillStyle = lit;
      g.fillRect(0, y + 7, w, 3);
    }
  };
  const smear = (g, color) => {
    g.fillStyle = color;
    for (const [x, y, a, b] of cement) {
      g.beginPath();
      g.ellipse(x, y, a, b, 0, 0, 7);
      g.fill();
    }
  };
  const color = canvas(w, h, (g) => {
    face(g, '#d58f66', 'rgba(120,58,30,.34)', 'rgba(255,220,185,.25)', '#2a120a');
    for (let i = 0; i < 14; i++) {
      g.fillStyle = `rgba(${random() < 0.5 ? '90,34,14' : '240,170,120'},.08)`;
      g.beginPath();
      g.ellipse(random() * w, random() * h, rr(20, 90), rr(10, 40), 0, 0, 7);
      g.fill();
    }
    smear(g, 'rgba(186,176,160,.7)');
    grain(g, w, h, 2600, 0.2);
  });
  const bump = canvas(w, h, (g) => {
    face(g, '#999', '#555', '#a4a4a4', '#000');
    smear(g, 'rgba(210,210,210,.6)');
    grain(g, w, h, 2600, 0.22);
  });
  return { map: texture(color), bumpMap: texture(bump, false), bumpScale: 3, roughness: 0.95 };
}
function mortar() {
  const draw = (base, dark, light) =>
    canvas(1024, 1024, (g, w, h) => {
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        g.fillStyle = `rgba(${random() < 0.5 ? dark : light},.12)`;
        g.beginPath();
        g.ellipse(random() * w, random() * h, rr(4, 40), rr(3, 18), random() * 3, 0, 7);
        g.fill();
      }
      grain(g, w, h, 16000, 0.22);
    });
  const maps = [
    texture(draw('#b3a998', '84,76,64', '226,218,204')),
    texture(draw('#888', '20,20,20', '240,240,240'), false),
  ];
  for (const t of maps) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(7, 5);
  }
  return new THREE.MeshStandardMaterial({
    map: maps[0],
    bumpMap: maps[1],
    bumpScale: 5,
    roughness: 1,
  });
}

export class Wall {
  constructor(kit, environment, still) {
    this.kit = kit;
    this.still = still;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#5a3a28');
    this.scene.environment = environment;
    this.scene.environmentIntensity = 0.85;
    this.cam = new THREE.PerspectiveCamera(28, 1, 0.5, 80);
    this.items = [];
    this.frames = {};
    this.hover = -1;
    this.t = 0;
    this.look = { x: 0, y: 0 };
    this.bricks();
    this.lights();
    this.paperM = { side: THREE.DoubleSide, roughness: 0.78 };
    this.wood = new THREE.MeshStandardMaterial({ color: '#a97f49', roughness: 0.65 });
    this.steel = new THREE.MeshStandardMaterial({
      color: '#8c8780',
      roughness: 0.4,
      metalness: 0.8,
    });
    this.thread = new THREE.MeshStandardMaterial({ color: '#efe6d2', roughness: 0.9 });
    this.stripM = new THREE.MeshStandardMaterial(this.paperM);
    this.nailG = new THREE.CylinderGeometry(0.007, 0.007, 0.16, 8).rotateX(PI / 2);
    this.headG = new THREE.CylinderGeometry(0.017, 0.017, 0.007, 14).rotateX(PI / 2);
    this.stripG = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0);
  }
  bricks() {
    const cement = mortar(),
      back = new THREE.Mesh(new THREE.PlaneGeometry(COLS * BW, ROWS * BH), cement);
    back.position.z = -0.005;
    back.receiveShadow = true;
    this.scene.add(back);
    this.blobs(cement);
    const box = new RoundedBoxGeometry(BW - GAP, BH - GAP, 0.1, 1, 0.007),
      kinds = [0, 0, 0, 1].map((h) => ({ h, at: [] })),
      noise = (x, y) => sin(x * 0.31 + sin(y * 0.23) * 2) * 0.5 + sin(y * 0.4 + x * 0.13) * 0.5;
    for (let j = 0; j < ROWS; j++)
      for (let i = 0; i < COLS; i++)
        kinds[random() < 0.02 ? 3 : floor(random() * 3)].at.push([i, j]);
    const m = new THREE.Matrix4(),
      e = new THREE.Euler(),
      q = new THREE.Quaternion(),
      one = V(1, 1, 1),
      p = V(),
      c = new THREE.Color();
    for (const { h, at } of kinds) {
      const mesh = new THREE.InstancedMesh(
        box,
        new THREE.MeshStandardMaterial(brickMaps(h)),
        at.length,
      );
      at.forEach(([i, j], n) => {
        p.set(
          (i - COLS / 2 + (j % 2) / 2) * BW + rr(-0.004, 0.004),
          (j - ROWS / 2) * BH + rr(-0.003, 0.003),
          -0.05 + rr(0, 0.014) + (random() < 0.05 ? 0.012 : 0),
        );
        q.setFromEuler(e.set(rr(-0.03, 0.03), rr(-0.02, 0.02), rr(-0.008, 0.008)));
        mesh.setMatrixAt(n, m.compose(p, q, one));
        const l = 0.86 + noise(i, j) * 0.1 + rr(-0.2, 0.16);
        mesh.setColorAt(n, c.setRGB(l, l * rr(0.9, 1.04), l * rr(0.86, 1.06)));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
    }
  }
  // mortar squeezed out of the joints
  blobs(material) {
    const n = 2600,
      mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), material, n),
      o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const j = floor(random() * ROWS),
        up = random() < 0.25,
        x = floor(random() * COLS) - COLS / 2 + (j % 2) / 2;
      o.position.set(
        (up ? x + 0.5 : x + rr(-0.5, 0.5)) * BW,
        (j - ROWS / 2 + (up ? rr(-0.4, 0.4) : 0.5)) * BH + rr(-0.004, 0.004),
        0.001,
      );
      o.rotation.z = up ? PI / 2 : rr(-0.06, 0.06);
      o.scale.set(rr(0.015, 0.075), rr(0.007, 0.017), rr(0.006, 0.019));
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    }
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }
  lights() {
    // late sun raking across the wall
    const sun = (this.sun = new THREE.DirectionalLight('#ffcf9e', 9.5));
    sun.position.set(-6, 5, 5.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.006;
    sun.shadow.radius = 2.5;
    this.scene.add(sun, sun.target);
    // shadows of the street wires, the wires themselves stay out of frame
    const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    for (let i = 0; i < 5; i++) {
      const y = 1.5 + i * 0.13 + rr(-0.05, 0.05),
        dip = rr(0.4, 1.1);
      const wire = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(
            [-9, -5, 0, 5, 9].map((x) => V(x, y + (x * x * dip) / 60 + x * 0.09, 0.9)),
          ),
          50,
          i ? 0.01 : 0.018,
          5,
        ),
        unseen,
      );
      wire.castShadow = true;
      this.scene.add(wire);
    }
  }
  pipa(d) {
    const g = new THREE.Group(),
      hang = new THREE.Group(),
      f = (this.frames[d.model] ??= this.kit.frame(d.model)),
      k = SCALE * SIZES[d.size].scale,
      side = MODELS[d.model].side,
      wide = max(...side.map(([, x]) => x)),
      top = side[0][0];
    const sheet = canvas(512, 512, () => {}),
      map = texture(sheet),
      paint = (ink) => {
        this.kit.sheet(sheet, d, ink);
        map.needsUpdate = true;
      };
    paint();
    if (d.ink) {
      const img = new Image();
      img.onload = () => paint(img);
      img.src = d.ink;
    }
    const paper = new THREE.MeshStandardMaterial({ ...this.paperM, map });
    const kite = new THREE.Group();
    kite.add(new THREE.Mesh(f.sail, paper), ...f.sticks.map((s) => new THREE.Mesh(s, this.wood)));
    kite.scale.setScalar(k);
    // the bow bends towards the wall
    const z = 0.04 + 0.33 * wide * wide * k;
    kite.position.set(0, -0.07 - top * k, z);
    const loop = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          V(0, 0.006, 0.07),
          V(0.012, -0.03, (z + 0.07) / 2),
          V(0, -0.075, z + 0.01),
        ]),
        10,
        0.0025,
        4,
      ),
      this.thread,
    );
    hang.add(kite, loop);
    const tail = this.tail(d, k);
    tail.position.set(0, kite.position.y + f.end * k, z);
    hang.add(tail);
    hang.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
    g.add(hang, new THREE.Mesh(this.nailG, this.steel), new THREE.Mesh(this.headG, this.steel));
    g.children[2].position.z = 0.08;
    const lean = rr(-0.05, 0.05);
    return {
      g,
      hang,
      tail,
      lean,
      lift: 0,
      phase: random() * 7,
      dispose() {
        map.dispose();
        paper.dispose();
        loop.geometry.dispose();
        tail.dispose();
      },
    };
  }
  tail(d, k) {
    const n = TUFTS[d.tail],
      per = 6,
      mesh = new THREE.InstancedMesh(this.stripG, this.stripM, max(1, n * per)),
      o = new THREE.Object3D(),
      cs = d.tails.map((c) => new THREE.Color(c));
    mesh.count = n * per;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < per; j++) {
        const s = j % 2 ? 1 : -1;
        o.position.set(sin(i * 0.5) * 0.012, -(i + j / per) * 0.043, rr(-0.012, 0.012));
        o.rotation.set(rr(-0.35, 0.25), rr(-0.7, 0.7), s * rr(0.35, 1.05));
        o.scale.set(0.06 * k, 0.32 * k * rr(0.85, 1.1), 1);
        o.updateMatrix();
        mesh.setMatrixAt(i * per + j, o.matrix);
        mesh.setColorAt(i * per + j, cs[i % 3]);
      }
    mesh.frustumCulled = false;
    return mesh;
  }
  // chalk outline and tally for the next pipa
  chalk(cuts) {
    const S = 512,
      c = canvas(S, S, (g) => {
        g.lineCap = g.lineJoin = 'round';
        const rough = (pts, a, w) => {
          for (let r = 0; r < 4; r++) {
            g.strokeStyle = `rgba(255,248,236,${a * 0.85})`;
            g.lineWidth = w * rr(0.4, 1);
            g.beginPath();
            pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x + rr(-2, 2), y + rr(-2, 2)));
            g.stroke();
          }
        };
        const o = outline('pipa').map(([x, y]) => [(x / SPAN + 0.5) * S, (0.5 - y / SPAN) * S]);
        rough([...o, o[0]], 0.8, 12);
        for (let i = 0; i < PRICE; i++)
          rough(
            i < 4
              ? [
                  [190 + i * 42, 190],
                  [186 + i * 42, 300],
                ]
              : [
                  [160, 290],
                  [348, 200],
                ],
            i < cuts ? 1 : 0.13,
            16,
          );
        // chalk skips over the pores of the brick
        g.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 9000; i++) {
          g.fillStyle = `rgba(0,0,0,${random()})`;
          g.fillRect(random() * S, random() * S, rr(1, 4), rr(1, 3));
        }
      });
    const map = texture(c),
      mat = new THREE.MeshStandardMaterial({
        map,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        emissive: '#fff4e2',
        emissiveMap: map,
        emissiveIntensity: 0.55,
        roughness: 1,
      }),
      geo = new THREE.PlaneGeometry(SPAN * SCALE, SPAN * SCALE),
      mesh = new THREE.Mesh(geo, mat),
      g = new THREE.Group();
    mesh.position.set(0, -0.07 - 1.12 * SCALE, 0.02);
    mesh.receiveShadow = true;
    g.add(mesh, new THREE.Mesh(this.nailG, this.steel));
    return {
      g,
      dispose() {
        map.dispose();
        mat.dispose();
        geo.dispose();
      },
    };
  }
  fill(collection) {
    for (const i of this.items) {
      this.scene.remove(i.g);
      i.dispose();
    }
    this.items = collection.list.map((d) => this.pipa(d));
    if (!collection.full) this.items.push(this.chalk(min(PRICE, collection.cuts)));
    for (const i of this.items) this.scene.add(i.g);
    this.sel = collection.sel;
    this.hover = -1;
  }
  // fit every pipa between the title and the buttons
  layout(w, h, head, foot) {
    const n = this.items.length,
      room = h - head - foot;
    let s = 0,
      cols = 1;
    for (let c = 1; c <= n; c++) {
      const q = min((w * 0.96) / (c * CW), room / (ceil(n / c) * CH));
      if (q > s) [s, cols] = [q, c];
    }
    const rows = ceil(n / cols);
    this.items.forEach((it, i) => {
      const j = floor(i / cols),
        inRow = j === rows - 1 ? n - cols * j : cols;
      it.x = ((i % cols) - (inRow - 1) / 2) * CW;
      it.y = ((rows - 1) / 2 - j) * CH + CH / 2 - 0.1;
      it.g.position.set(it.x, it.y, 0);
    });
    this.cam.aspect = w / h;
    this.far = h / s / 2 / Math.tan((this.cam.fov * PI) / 360);
    this.mid = (head - foot) / 2 / s;
    const c = this.sun.shadow.camera,
      r = max(w, h) / s / 2 + 0.8;
    Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: 24 });
    c.updateProjectionMatrix();
    this.px = s;
  }
  // screen box of a slot, for its button
  box(i, w, h) {
    const { x, y } = this.items[i],
      a = V(x - CW / 2, y + 0.1, 0).project(this.cam),
      b = V(x + CW / 2, y + 0.1 - CH, 0).project(this.cam);
    return [((a.x + 1) / 2) * w, ((1 - a.y) / 2) * h, ((b.x - a.x) / 2) * w, ((a.y - b.y) / 2) * h];
  }
  update(dt) {
    this.t += dt;
    const e = 1 - Math.exp(-dt * 9),
      t = this.t;
    this.items.forEach((it, i) => {
      if (!it.hang) return;
      it.lift += ((i === this.hover ? 1 : 0) + (i === this.sel ? 0.5 : 0) - it.lift) * e;
      const breeze = this.still ? 0 : 1;
      it.hang.position.z = it.lift * 0.08;
      it.hang.scale.setScalar(1 + it.lift * 0.04);
      it.hang.rotation.z = it.lean + breeze * sin(t * 0.9 + it.phase) * 0.012;
      it.tail.rotation.z = -it.lean + breeze * sin(t * 1.3 + it.phase - 1) * 0.05;
      it.tail.rotation.x = breeze * cos(t * 1.1 + it.phase) * 0.03;
    });
    this.cam.position.set(this.look.x * 0.12, this.mid + this.look.y * 0.08, this.far);
    this.cam.lookAt(0, this.mid, 0);
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld();
  }
}
