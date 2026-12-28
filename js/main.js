import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Sky, SUN } from './sky.js';
import { PLACES } from './places.js';
import { PipaKit, Pipa, LOOKS, lineU } from './models.js';
import { Kid } from './kid.js';
import { Game, FIRST } from './game.js';
import { K, noise1 } from './physics.js';
import { Sound } from './audio.js';
import { Editor } from './editor.js';
import { MODELS, SIZES } from './design.js';
import { Collection, PRICE } from './collection.js';
import { Wall } from './wall.js';

const $ = (id) => document.getElementById(id),
  V = (x, y, z) => new THREE.Vector3(x, y, z);
const store = {
  get: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};
// What a link can ask for:
//   ?place=dublin   where to fly
//   &play=1         straight into the air, no menu
//   &from=address   a way back to the page you came from (same site only)
//   &door=1         opened inside another page, which draws its own way back
const ask = new URLSearchParams(location.search);
let straight = ask.get('play') === '1';
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

let R;
try {
  R = new THREE.WebGLRenderer({
    canvas: $('view'),
    powerPreference: 'high-performance',
    antialias: false,
  });
} catch {
  $('load').textContent = 'Pipa needs WebGL, which this browser has switched off.';
  throw new Error('no webgl');
}
R.toneMapping = THREE.NoToneMapping;
R.shadowMap.enabled = true;
R.shadowMap.type = THREE.PCFShadowMap;
R.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(),
  lines = new THREE.Group(),
  cam = new THREE.PerspectiveCamera(50, 1, 0.3, 16000);
scene.add(lines);
const phone = Math.min(innerWidth, innerHeight) < 500;
const sky = new Sky(R, phone ? { width: 1536, steps: 48 } : {});
scene.add(sky.dome);

// Post-processing
const grade = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null },
    sunP: { value: new THREE.Vector3() },
    t: { value: 0 },
    asp: { value: 1 },
    hurt: { value: 0 },
    film: { value: 0 },
  },
  vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse; uniform vec3 sunP; uniform float t,asp,hurt,film;
    float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    vec3 aces(vec3 c){ c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.432951)+.238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.); }
    void main(){ vec2 d=u-.5; float r2=dot(d*vec2(asp,1.),d*vec2(asp,1.)); vec2 ca=d*r2*.0035;
      vec3 c=vec3(texture2D(tDiffuse,u+ca).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-ca).b);
      if(sunP.z>0.){ vec2 s=(sunP.xy-u)/26.*.82; vec2 p=u+s*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); vec3 g=vec3(0); float w=1.; for(int i=0;i<26;i++){ vec3 q=texture2D(tDiffuse,p).rgb; g+=max(vec3(0),min(q,5.)-1.9)*w; w*=.955; p+=s; } c+=g*.0062*sunP.z*vec3(1.,.8,.55); }
      c*=.7; float l=dot(c,vec3(.21,.72,.07)); c=mix(vec3(l),c,1.12); c*=mix(vec3(.93,.99,1.1),vec3(1.05,1.,.93),smoothstep(.02,.6,l));
      c=aces(c); c=mix(c,c*c*(3.-2.*c),.22); c*=1.-r2*.42; c=mix(c,vec3(dot(c,vec3(.33)))*vec3(.95,.9,.92),hurt*.55);
      c=pow(c,vec3(1./2.2)); if(film>0.){ float y=dot(c,vec3(.3,.59,.11)); vec3 k=mix(vec3(y),c,.86); k=k*vec3(.93,.885,.80)+vec3(.052,.040,.050); k=mix(k,k*vec3(1.05,1.,.90),smoothstep(.35,.9,y)); c=mix(c,k,film); } c+=(h(gl_FragCoord.xy*1.3+fract(t)*91.)-.5)*.006; gl_FragColor=vec4(c,1.); }`,
});
const comp = new EffectComposer(
  R,
  new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }),
);
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.2, 0.7, 1.7);
const pass = new RenderPass(scene, cam);
comp.addPass(pass);
comp.addPass(bloom);
comp.addPass(grade);
let quality = Math.min(devicePixelRatio, 1.75);
function size() {
  const w = innerWidth,
    h = innerHeight;
  R.setPixelRatio(quality);
  R.setSize(w, h, false);
  comp.setPixelRatio(quality);
  comp.setSize(w, h);
  cam.aspect = w / h;
  lineU.res.value.set(w * quality, h * quality);
  lineU.px.value = 1.5 * quality;
  grade.uniforms.asp.value = w / h;
  if (mode === 'wall') hang();
}
let mode = 'load';
addEventListener('resize', size);
size();

// World
let world,
  kit,
  kid,
  game,
  others = [],
  place = null, // everything that belongs to the current place
  where = [ask.get('place'), store.get('pipa-place')].find((id) => Object.hasOwn(PLACES, id ?? '')) ?? 'rio';
const views = new Map(),
  hand = V(0, 0, 0);
const snd = new Sound();
snd.on = store.get('pipa-mute') !== '1';
// who else is flying
const CAST = [
  { hair: 'fade', face: 1, print: 'stripes', trim: '#c8322a', feet: 'boots' },
  { hair: 'tail', face: 1, print: 'star', trim: '#ffd21f' },
  { hair: 'curls', face: 2, print: 'hoop', feet: 'bare' },
  { hair: 'straight', face: 1, print: 'sun', trim: '#f2c21a' },
  { hair: 'puffs', face: 0, print: 'sleeves' },
  { hair: 'mullet', face: 2, num: '7', ink: '#f4efe2', trim: '#1d1d22' },
];
function build() {
  const at = PLACES[where];
  clear();
  scene.environment = sky.environment();
  scene.environmentIntensity = at.light;
  if (wall) wall.scene.environment = scene.environment;
  grade.uniforms.film.value = at.film;
  $('view').setAttribute('aria-label', at.aria);
  scene.add((place = new THREE.Group()));
  world = at.build(place, sky);
  kit ??= new PipaKit(sky);
  kid = new Kid(sky, place, { q: phone ? 1.5 : 1.12, ...at.me });
  kid.g.position.set(0, world.LAJE, -2.4);
  kid.g.updateMatrixWorld();
  kid.tip(hand);
  const wear = at.wear;
  others = world.homes.map((h, i) => {
    const k = new Kid(sky, place, {
      shirt: wear[i][0],
      shorts: wear[i][1],
      skin: wear[i][2],
      cap: wear[i][3],
      ...CAST[i],
    });
    k.g.position.copy(h);
    k.home = h;
    return k;
  });
  game = new Game(hand.clone(), world.homes, world.roofAt, event, at.names);
  R.shadowMap.needsUpdate = true;
  if (!flock.length) birds();
  kit.setDesign(design, ink);
  applyDesign();
}
// free the last place before the next one
function clear() {
  for (const v of views.values()) v.dispose();
  views.clear();
  if (!place) return;
  const gone = new Set([scene.environment]);
  place.traverse((o) => {
    if (o.geometry) gone.add(o.geometry);
    if (o.isInstancedMesh) gone.add(o);
    if (o.shadow) gone.add(o.shadow);
    for (const m of [o.material ?? []].flat()) {
      gone.add(m);
      for (const v of Object.values(m)) if (v?.isTexture) gone.add(v);
    }
  });
  scene.remove(place);
  for (const g of gone) g?.dispose();
}
// Places
function places() {
  for (const [row, go] of [
    ['places', travel],
    ['cities', move],
  ])
    $(row).replaceChildren(
      ...Object.entries(PLACES).map(([id, p]) => {
        const b = document.createElement('button');
        b.textContent = p.label;
        b.setAttribute('aria-pressed', id === where);
        b.onclick = () => go(id);
        return b;
      }),
    );
}
$('places').onclick = (e) => e.stopPropagation();
// change city in the middle of a flight: the score, the cuts and the pipas left come along
let trip = null;
function move(id) {
  if (mode !== 'play' || game.over) return;
  if (id === where) return pause(false);
  const { score, cuts, caught, lives, streak } = game;
  toMenu(0);
  trip = { score, cuts, caught, lives, streak };
  straight = true;
  travel(id);
}
async function travel(id) {
  if (mode !== 'menu' || id === where) return;
  mode = 'load';
  where = id;
  store.set('pipa-place', id);
  document.body.classList.add('release');
  document.body.classList.remove('ready');
  // wind the tin full again while the old place fades
  for (let k = 0, t0 = performance.now(); k < 1 && !still; ) {
    await new Promise((r) => requestAnimationFrame(r));
    k = Math.min(1, (performance.now() - t0) / 600);
    kid.spin += 0.5;
    game.me = null;
    count(FIRST + (1.5 - FIRST) * k * k * (3 - 2 * k));
  }
  await arrive();
  while (mode === 'rise') await new Promise((r) => setTimeout(r, 100));
  if (mode === 'menu') $('places').querySelector('[aria-pressed=true]').focus({ preventScroll: true });
}
// Kite design
const owned = new Collection(store);
let design = owned.current,
  editor = null,
  saveT = 0;
const ink = document.createElement('canvas');
ink.width = ink.height = 512;
async function loadInk() {
  const d = design,
    g = ink.getContext('2d');
  g.clearRect(0, 0, 512, 512);
  if (!d.ink) return;
  const img = new Image();
  img.src = d.ink;
  try {
    await img.decode();
    if (d === design) g.drawImage(img, 0, 0);
  } catch {
    d.ink = '';
  }
}
function applyDesign() {
  game.handling = SIZES[design.size].handling;
  document.body.style.setProperty('--kite-a', design.a);
  document.body.style.setProperty('--kite-b', design.b);
}
function rebuildKite() {
  kit.setDesign(design, ink);
  views.get(game.me)?.dispose();
  views.delete(game.me);
  applyDesign();
  if (game.me) Object.assign(game.me, game.handling);
}
function saveDesign() {
  clearTimeout(saveT);
  owned.current = design;
  owned.save();
}
async function choose(i) {
  owned.sel = i;
  design = owned.current;
  owned.save();
  await loadInk();
  rebuildKite();
}
function edit() {
  showScene(false);
  mode = 'edit';
  cut = true;
  document.body.classList.remove('wall');
  document.body.classList.add('edit');
  if (editor) editor.load(design);
  else
    editor = new Editor($('editor'), {
      design,
      ink,
      onClose: closeEditor,
      onChange(d, _, what) {
        design = d;
        if (what === 'shape') rebuildKite();
        else {
          kit.paintDesign(d, ink);
          if (what === 'tail') views.get(game.me)?.paintTail(d.tails);
          applyDesign();
        }
        clearTimeout(saveT);
        saveT = setTimeout(saveDesign, 300);
      },
    });
  editor.root.querySelector('[role=tab]').focus();
}
function closeEditor() {
  saveDesign();
  document.body.classList.remove('edit');
  openWall();
}

// Wall of pipas
let wall = null,
  slots = [],
  midGame = false; // opened while flying, the game waits
function showScene(onWall) {
  pass.scene = onWall ? wall.scene : scene;
  pass.camera = onWall ? wall.cam : cam;
}
function wallFromGame() {
  if (mode !== 'play' || game.over) return;
  midGame = true;
  paused = false;
  keys.clear();
  snd.c?.resume();
  document.body.classList.remove('play', 'paused');
  openWall();
}
function openWall() {
  wall ??= new Wall(kit, scene.environment, still);
  mode = 'wall';
  document.body.classList.add('wall');
  wall.fill(owned);
  $('slots').replaceChildren(
    ...(slots = wall.items.map((_, i) => {
      const b = document.createElement('button'),
        tag = document.createElement('span'),
        hover = (v) => () => (wall.hover = v ? i : wall.hover === i ? -1 : wall.hover);
      b.append(tag);
      b.onpointerenter = b.onfocus = hover(true);
      b.onpointerleave = b.onblur = hover(false);
      b.onclick = () => (owned.list[i] ? pick(i) : buy());
      return b;
    })),
  );
  labels();
  hang();
  showScene(true);
  slots[owned.sel].focus({ preventScroll: true });
}
function labels() {
  slots.forEach((b, i) => {
    const d = owned.list[i],
      on = i === owned.sel;
    b.classList.toggle('on', on);
    if (d) b.setAttribute('aria-pressed', on);
    else b.setAttribute('aria-disabled', !owned.ready);
    b.lastChild.textContent = d
      ? on
        ? 'Selected'
        : MODELS[d.model].name
      : owned.ready
        ? `New pipa for ${PRICE} cuts`
        : `${owned.missing} more ${owned.missing === 1 ? 'cut' : 'cuts'}`;
    b.setAttribute(
      'aria-label',
      d
        ? `Pipa ${i + 1}, ${MODELS[d.model].name}, ${SIZES[d.size].name}`
        : `New pipa. ${b.lastChild.textContent}`,
    );
  });
  $('saved').textContent = owned.full
    ? 'Your wall is full'
    : `${owned.cuts} ${owned.cuts === 1 ? 'cut' : 'cuts'} saved`;
}
async function pick(i) {
  wall.sel = i;
  snd.start();
  snd.paper();
  const done = choose(i);
  labels();
  await done;
}
async function buy() {
  if (!owned.buy()) {
    snd.start();
    snd.tug();
    return;
  }
  snd.start();
  snd.good();
  await choose(owned.sel);
  if (mode === 'wall') edit();
}
function hang() {
  const w = innerWidth,
    h = innerHeight;
  wall.layout(w, h, $('wallhead').offsetHeight, $('wallfoot').offsetHeight);
  wall.update(0);
  slots.forEach((b, i) => {
    const [x, y, bw, bh] = wall.box(i, w, h);
    b.style.cssText = `left:${x}px;top:${y}px;width:${bw}px;height:${bh}px`;
  });
}
function closeWall() {
  showScene(false);
  mode = 'menu';
  cut = true;
  document.body.classList.remove('wall');
  document.activeElement?.blur();
  badge();
  if (midGame) {
    midGame = false;
    mode = 'play';
    document.body.classList.add('play');
    hud();
    pause(true);
  }
}
function badge() {
  $('new').textContent = owned.ready ? `${owned.ready} new` : '';
}
addEventListener('pointermove', (e) => {
  if (mode !== 'wall' || still || e.pointerType !== 'mouse') return;
  wall.look.x = (e.clientX / innerWidth) * 2 - 1;
  wall.look.y = 1 - (e.clientY / innerHeight) * 2;
});
const flock = [];
function birds() {
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [
        0, 0, 0.5, -0.15, 0, 0, 0.15, 0, 0, 0, 0, -0.45, 0.15, 0, 0, -0.15, 0, 0, -0.1, 0, 0.22,
        -0.1, 0, -0.18, -1, 0.16, 0.1, -1, 0.16, 0.1, -0.1, 0, -0.18, -0.95, 0.15, -0.15, -1, 0.16,
        0.1, -0.95, 0.15, -0.15, -1.6, 0.1, -0.12, 0.1, 0, 0.22, 1, 0.16, 0.1, 0.1, 0, -0.18, 1,
        0.16, 0.1, 0.95, 0.15, -0.15, 0.1, 0, -0.18, 1, 0.16, 0.1, 1.6, 0.1, -0.12, 0.95, 0.15,
        -0.15,
      ],
      3,
    ),
  );
  g.computeVertexNormals();
  const m = sky.haze(
    new THREE.MeshStandardMaterial({ color: '#15120f', side: THREE.DoubleSide, roughness: 0.9 }),
  );
  for (let i = 0; i < 7; i++) {
    const o = new THREE.Mesh(g, m);
    o.r = 26 + i * 9;
    o.a = i * 2.1;
    o.c = V(-90 + i * 38, 95 + ((i * 37) % 40), -230 - ((i * 53) % 120));
    scene.add(o);
    flock.push(o);
  }
}

// Wind particles
const MN = 260,
  motes = new THREE.BufferGeometry(),
  mp = new Float32Array(MN * 3);
for (let i = 0; i < MN * 3; i++) mp[i] = (Math.random() - 0.5) * 60;
motes.setAttribute('position', new THREE.BufferAttribute(mp, 3));
const moteM = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: { s: { value: 1 }, hSun: { value: SUN } },
  vertexShader:
    'uniform float s; uniform vec3 hSun; varying float a; void main(){ vec4 v=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; float d=-v.z; gl_PointSize=clamp(s*26./d,1.,7.); a=smoothstep(1.5,5.,d)*smoothstep(34.,14.,d)*(.12+pow(max(0.,dot(normalize(position-cameraPosition),hSun)),8.)); }',
  fragmentShader:
    'varying float a; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(2.4,1.6,.8)*a*smoothstep(1.,.2,r),1.); }',
});
const dust = new THREE.Points(motes, moteM);
dust.frustumCulled = false;
scene.add(dust);

// Input
const keys = new Set(),
  touch = { steer: 0, spool: 0 },
  input = { steer: 0, spool: 0, tug: false, dive: false };
// let go twice, quickly, to dive
let lastDown = -1e9;
function twice() {
  const now = performance.now();
  if (now - lastDown < 340) {
    input.dive = true;
    lastDown = -1e9;
  } else lastDown = now;
}
let view = store.get('pipa-view') === 'air' ? 'air' : 'laje',
  paused = false;
const map = {
  ArrowLeft: 'L',
  KeyA: 'L',
  ArrowRight: 'R',
  KeyD: 'R',
  ArrowUp: 'U',
  KeyW: 'U',
  ArrowDown: 'D',
  KeyS: 'D',
};
// a game that starts by itself has to wait for a touch before it can be heard
for (const e of ['keydown', 'pointerdown'])
  addEventListener(e, () => mode === 'play' && !paused && snd.c?.state === 'suspended' && snd.c.resume(), true);
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (mode === 'edit') {
    if (e.code === 'Escape') closeEditor();
    return;
  }
  if (mode === 'wall') {
    if (e.code === 'Escape') closeWall();
    return;
  }
  const onButton = document.activeElement?.tagName === 'BUTTON';
  if (mode === 'play' && !paused && map[e.code] === 'D' && !e.repeat) twice();
  if (
    (mode === 'menu' || mode === 'rise') &&
    !e.repeat &&
    (map[e.code] || (!onButton && (e.code === 'Space' || e.code === 'Enter')))
  ) {
    e.preventDefault();
    begin();
    return;
  }
  if (map[e.code]) {
    if (mode === 'play') {
      keys.add(map[e.code]);
      e.preventDefault();
    }
    return;
  }
  if (e.code === 'Space' && mode === 'play' && !paused && !onButton) {
    e.preventDefault();
    if (!e.repeat) input.tug = true;
    return;
  }
  if (e.repeat) return;
  if (e.code === 'KeyC') flip();
  if (e.code === 'KeyM') mute();
  if ((e.code === 'KeyP' || e.code === 'Escape') && mode === 'play') pause(!paused);
});
addEventListener('keyup', (e) => map[e.code] && keys.delete(map[e.code]));
addEventListener('blur', () => {
  keys.clear();
  if (mode === 'play') pause(true);
});
document.addEventListener(
  'visibilitychange',
  () => document.hidden && mode === 'play' && pause(true),
);
for (const [id, v] of [
  ['tin', 1],
  ['tout', -1],
]) {
  const b = $(id),
    up = () => {
      if (touch.spool === v) touch.spool = 0;
      b.classList.remove('on');
    };
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    touch.spool = v;
    if (v < 0) twice();
    b.classList.add('on');
  });
  for (const x of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(x, up);
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}
$('tug').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  input.tug = true;
});
{
  const c = $('view');
  let id = null,
    x0 = 0;
  c.addEventListener('pointerdown', (e) => {
    if (mode !== 'play') return;
    if (e.pointerType !== 'mouse') document.body.classList.add('touch');
    id = e.pointerId;
    x0 = e.clientX;
    if (e.pointerType !== 'mouse') {
      $('stick').style.transform = `translate(${x0}px,${e.clientY}px)`;
      $('stick').classList.add('on');
    }
    c.setPointerCapture(id);
  });
  c.addEventListener('pointermove', (e) => {
    if (e.pointerId === id) {
      touch.steer = Math.max(-1, Math.min(1, (e.clientX - x0) / 64));
      $('knob').style.transform = `translateX(${touch.steer * 44}px)`;
    }
  });
  for (const x of ['pointerup', 'pointercancel'])
    c.addEventListener(x, (e) => {
      if (e.pointerId === id) {
        id = null;
        touch.steer = 0;
        $('stick').classList.remove('on');
        $('knob').style.transform = '';
      }
    });
}
if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
const camLabel = () => ($('cam').textContent = $('cam2').textContent = view === 'air' ? 'Rooftop view' : 'Follow pipa');
camLabel();
const flip = () => {
  view = view === 'air' ? 'laje' : 'air';
  store.set('pipa-view', view);
  camLabel();
};
const mute = () => {
  snd.mute(snd.on);
  store.set('pipa-mute', snd.on ? '0' : '1');
  muteLabel();
};
const muteLabel = () =>
  ($('mute').textContent = $('mute2').textContent = snd.on ? 'Sound on' : 'Sound off');
muteLabel();
$('cam2').onclick = flip;
$('mute2').onclick = mute;
$('cam').onclick = (e) => {
  flip();
  e.target.blur();
};
$('mute').onclick = (e) => {
  mute();
  e.target.blur();
};
$('menu').onclick = () => begin();
$('design').onclick = (e) => {
  e.stopPropagation();
  if (mode === 'menu') openWall();
};
$('personalise').onclick = edit;
$('back').onclick = closeWall;
$('next').onclick = $('pausewall').onclick = wallFromGame;
$('fly').onclick = () => {
  closeWall();
  if (mode === 'play') {
    pause(false);
    return;
  }
  ready = 0;
  begin();
};
$('pausebtn').onclick = (e) => {
  pause(!paused);
  e.target.blur();
};
$('resume').onclick = () => pause(false);
$('quit').onclick = () => toMenu(300);
function pause(v) {
  paused = v;
  keys.clear();
  document.body.classList.toggle('paused', v);
  $('pausewall').disabled = $('cities').hidden = game.over;
  if (snd.c) v ? snd.c.suspend() : snd.c.resume();
  if (v) $('resume').focus();
}
let best = +(store.get('pipa-best') || 0);
let eager = false;
let ready = 0; // ignore input briefly after game over
// back to the start, when the last pipa is gone or from the pause menu. What you flew still counts
function toMenu(wait) {
  paused = false;
  keys.clear();
  snd.c?.resume();
  hurt = msgT = 0;
  watch = null;
  for (const id of ['msg', 'tip', 'fight']) $(id).classList.remove('in');
  document.body.classList.remove('paused');
  document.activeElement?.blur();
  mode = 'menu';
  ready = performance.now() + wait;
  const rec = game.score > best;
  if (rec) store.set('pipa-best', (best = game.score));
  $('sub').textContent = !(game.score || game.cuts || game.over) ? '' :
    `${game.score} points. You cut ${game.cuts} and caught ${game.caught}.${rec && game.score ? ' Your best yet.' : ''}`;
  $('best').textContent = best ? `Best ${best}` : '';
  document.body.classList.remove('play');
  document.body.classList.add('over');
  badge();
  game.playing = false;
  game.wind.fixed = 5;
  game.reset(false);
  game.hold();
  for (const v of views.values()) v.dispose();
  views.clear();
  cut = true;
}
function begin() {
  if (mode === 'rise') {
    eager = true; // starts as soon as the line is out
    return;
  }
  if (mode !== 'menu' || performance.now() < ready) return;
  input.tug = input.dive = false;
  snd.start();
  // the pipa already in the air is the one you fly
  const up = game.me?.L > 30 && !game.me.rise ? game.me : null;
  for (const [f, v] of views)
    if (f !== up) {
      v.dispose();
      views.delete(f);
    }
  game.reset(true);
  if (trip) Object.assign(game, trip);
  trip = null;
  if (up) {
    up.age = 2;
    game.me = up;
  }
  game.wind.fixed = null;
  mode = 'play';
  paused = false;
  hurt = 0;
  watch = null;
  document.body.className = document.body.classList.contains('touch')
    ? 'ready touch play'
    : 'ready play';
  document.activeElement?.blur();
  cut = !up;
  tips = 0;
  hud();
}

// Messages
let hurt = 0,
  msgT = 0,
  tips = 0,
  orbit = null;
function say(big, small = '', secs = 2.2) {
  $('tip').classList.remove('in');
  $('big').textContent = big;
  $('small').textContent = small;
  const m = $('msg');
  m.classList.remove('in');
  void m.offsetWidth;
  m.classList.add('in');
  msgT = secs;
}
function event(e, r, pts, at) {
  if (e === 'up' && mode === 'rise') landed();
  if (mode !== 'play') return;
  if (e === 'cross') {
    say(
      'Cruzou!',
      `${r.name}’s line is on yours. ${document.body.classList.contains('touch') ? 'Tap the tin' : 'Hit Space'} to cut it!`,
      2.6,
    );
    snd.pluck(294, 0, 0.25);
  }
  if (e === 'part') {
    say('Desenroscou!', `You and ${r.name} slipped apart. No cut.`, 2);
    snd.pluck(330, 0, 0.2);
  }
  if (e === 'cut') {
    const earned = owned.addCut();
    say(
      'Cortou!',
      `${r.name} is cut. +${pts}${game.streak > 1 ? `, ${game.streak} in a row` : ''}${earned ? '. You earned a new pipa!' : ''}`,
      earned ? 4.2 : 3,
    );
    snd.win(earned);
    sparks(at);
    watch = { f: r, t: 2.4 };
  }
  if (e === 'catch') {
    say('Aparou!', `You caught ${r.name ? r.name + '’s' : 'a loose'} pipa. +50`);
    snd.good();
  }
  if (e === 'lost') {
    say('Voou!', `${r.name} cut your line`, 3.4);
    snd.bad();
    hurt = 1;
    sparks(at);
  }
  if (e === 'crash') {
    say('Caiu!', 'Your pipa came down on the rooftops', 3.2);
    snd.bad();
    hurt = 0.7;
  }
  if (e === 'dive') {
    snd.dive();
    return;
  }
  if (e === 'tug') {
    snd.tug();
    return;
  }
  if (e === 'hunt') {
    if (msgT <= 0) say('Olha ele!', `${r.name} is coming for your pipa`, 2);
    snd.pluck(165, 0, 0.22);
    return;
  }
  if (e === 'launch') cut = true;
  if (e === 'over')
    setTimeout(() => {
      if (!game.over) return;
      toMenu(1200);
    }, 4200);
  hud();
}
// Sparks
const SP = 60,
  sg = new THREE.BufferGeometry(),
  spP = new Float32Array(SP * 3),
  spV = Array.from({ length: SP }, () => V()),
  spL = new Float32Array(SP);
sg.setAttribute('position', new THREE.BufferAttribute(spP, 3));
sg.setAttribute('l', new THREE.BufferAttribute(spL, 1));
let spI = 0;
const spk = new THREE.Points(
  sg,
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { s: moteM.uniforms.s },
    vertexShader:
      'attribute float l; uniform float s; varying float a; void main(){ vec4 v=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; gl_PointSize=l>0.?clamp(s*130./-v.z,2.,16.)*(.4+l):0.; a=l; }',
    fragmentShader:
      'varying float a; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(9.,6.,3.)*max(0.,a)*pow(max(0.,1.-r),2.),1.); }',
  }),
);
spk.frustumCulled = false;
scene.add(spk);
function sparks(p, n = 36, k = 7) {
  if (p)
    for (let i = 0; i < n; i++) {
      spI = (spI + 1) % SP;
      spP.set([p.x, p.y, p.z], spI * 3);
      spV[spI].set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(k);
      spL[spI] = 0.6 + Math.random() * 0.4;
    }
}

function hud() {
  $('score').textContent = game.score;
  $('cuts').textContent = `${game.cuts} cut, ${game.caught} caught`;
  $('next').classList.toggle('ready', owned.ready > 0);
  $('next').textContent = owned.full
    ? 'Your pipas'
    : owned.ready
      ? 'Get your new pipa'
      : `${owned.missing} more ${owned.missing === 1 ? 'cut' : 'cuts'} for a new pipa`;
  $('lives').innerHTML = [0, 1, 2]
    .map((i) => `<i class="${i < game.lives ? '' : 'gone'}"></i>`)
    .join('');
  $('lives').setAttribute('aria-label', `${game.lives} pipas left`);
}
const TIPS = [
  ['Hold W to wind in. It climbs fast', 'Hold Wind in and it climbs fast'],
  [
    'Hold S to let the roll go. Weak wind drops it, strong wind takes it',
    'Hold Let go to give it line. Weak wind drops it, strong wind takes it',
  ],
  [
    'A and D swing it across the sky. Keep holding to dive',
    'Drag anywhere to swing it across the sky. Keep holding to dive',
  ],
  [
    'Tap S twice to dive straight down',
    'Tap Let go twice to dive straight down',
  ],
  [
    'Sweep your line across a rival’s, then hit Space for quick pulls to saw through',
    'Sweep your line across a rival’s, then tap the tin to saw through',
  ],
];

// Camera
const cp = V(0, 32, 6),
  look = V(0, 40, -40),
  P = V(),
  Q = V(),
  D = V(),
  U = V(0, 1, 0);
let fov = 50,
  cut = true,
  shake = 0;
let watch = null;
const track = { pos: V(0, 60, -40) };
function camera(dt) {
  const f = game.me ?? (mode === 'play' ? game.lost : null),
    t = game.wind.t;
  if (f) track.pos.copy(f.pos);
  const p = track.pos;
  let k = 3.2,
    kl = 5,
    F = 50,
    tall = cam.aspect < 1 ? 1.35 : 1;
  if (mode === 'play' && view === 'air') {
    if (!game.me && game.lost) {
      D.copy(p).sub(game.hand).setY(0).normalize();
      P.copy(p).addScaledVector(D, -17 - Math.min(16, (4.6 - game.wait) * 4));
      P.y = Math.max(p.y + 1, world.roofAt(P.x, P.z) + 5);
      Q.copy(p);
      k = 1.2;
      F = 44;
    } else {
      const c = game.contact;
      D.copy(p).sub(game.hand);
      D.y = 0;
      D.normalize()
        .lerp(P.set(0.12, 0, -1), 0.55)
        .normalize();
      const low = Math.max(0, 1 - f.age / 3.5);
      P.copy(p).addScaledVector(D, -(12.5 + (c ? 6 : 0)) * tall);
      const rise =
        Math.max(0, p.y - game.hand.y) /
        Math.max(4, Math.hypot(p.x - game.hand.x, p.z - game.hand.z)); // keep above the line
      const drop = Math.min(5, rise * 7);
      P.y += 1.6 - drop * 1.32 + f.rate * -0.12 + (c ? 1.2 : 0);
      P.x -= f.vel.x * 0.22;
      Q.copy(p).addScaledVector(D, 10);
      Q.y += 0.1 + drop * 0.24 - (c ? 3.2 : 0);
      if (c) Q.lerp(c.q, 0.16);
      if (watch && (watch.t -= dt) > 0) {
        Q.lerp(watch.f.pos, 0.55 * Math.min(1, watch.t));
        F += 4;
      }
      P.y = Math.max(P.y, world.roofAt(P.x, P.z) + 3);
      F = 50 + Math.min(9, Math.max(0, f.air - 7) * 0.9);
    }
  } else if (mode === 'edit' && game.me) {
    // close to the kite, slightly off its line
    D.copy(game.hand).sub(p).normalize();
    P.copy(p).addScaledVector(D, 8.2);
    P.x += 1.4;
    P.y -= 0.3;
    Q.copy(p);
    Q.y -= 0.9;
    F = 34;
    k = kl = 7;
  } else {
    // rooftop view
    const menu = mode !== 'play';
    if (world.street) P.set(1.6, world.LAJE + 4.6, 9.5);
    else {
      P.set(2.2, world.LAJE + 9, 11);
      P.y = Math.max(P.y, world.roofAt(P.x, P.z) + 3);
    }
    P.x += Math.sin(t * 0.17) * 0.22;
    P.y += Math.sin(t * 0.23) * 0.06;
    D.copy(p).sub(P).normalize();
    F = menu ? 70 : 76;
    k = 3;
    kl = 4;
    if (menu) {
      // leave the middle for the logo: the pipa to its right, or above it on a phone
      const wide = cam.aspect > 1,
        yaw = wide ? -0.12 : 0.02,
        up = wide ? 0.17 : 0.2;
      Q.set(Math.sin(yaw) * Math.cos(up), Math.sin(up), -Math.cos(yaw) * Math.cos(up))
        .multiplyScalar(40)
        .add(P);
    }
    if (!menu) {
      // high over the rooftops, him small below and the whole sky ahead
      if (world.street) P.set(2, world.LAJE + 8.2, 11.5);
      D.copy(p).sub(P).normalize();
      const pe = Math.min(0.5, Math.max(-0.16, Math.asin(D.y) - 0.44)),
        pa = Math.atan2(D.x, -D.z) * 0.75;
      Q.set(Math.sin(pa) * Math.cos(pe), Math.sin(pe), -Math.cos(pa) * Math.cos(pe))
        .multiplyScalar(40)
        .add(P);
    }
    if (mode === 'rise' && f?.rise) {
      // from over his shoulder, back to where the menu looks from
      const q = f.rise.k,
        s = q * q * q * (q * (q * 6 - 15) + 10),
        w = 1 - (1 - q) ** 2;
      cam.aspect > 1
        ? D.set(1.55, world.LAJE + 1.75, 0.9)
        : D.set(0.75, world.LAJE + 2, 2.6);
      P.lerpVectors(D, P, s);
      P.y = Math.max(P.y, world.roofAt(P.x, P.z) + 1.5);
      D.copy(p).lerp(hand, 0.5 * (1 - w * w)); // on the pipa first
      Q.sub(P).normalize();
      D.sub(P).normalize().lerp(Q, s).normalize();
      Q.copy(D).multiplyScalar(40).add(P);
      F = 52 + 18 * s;
      cut = true;
    }
  }
  if (cut) {
    cp.copy(P);
    look.copy(Q);
    fov = F;
    cut = false;
  } else {
    cp.lerp(P, 1 - Math.exp(-dt * k));
    look.lerp(Q, 1 - Math.exp(-dt * kl));
    fov += (F - fov) * Math.min(1, dt * 2.5);
  }
  cam.position.copy(cp);
  if (!still) {
    const w = game.wind.speed * 0.0035 + (game.contact ? 0.03 : 0);
    cam.position.x += noise1(t * 1.7) * w * 3;
    cam.position.y += noise1(t * 1.9 + 7) * w * 3;
  }
  cam.up.copy(U);
  if (mode === 'play' && view === 'air' && f && !still)
    cam.up.x = Math.max(-0.09, Math.min(0.09, f.vel.x * 0.006));
  cam.lookAt(look);
  cam.fov = fov;
  // leave room for the editor panel
  if (mode === 'edit') {
    const w = innerWidth,
      h = innerHeight,
      r = $('editor').getBoundingClientRect(),
      below = r.width > w * 0.8;
    cam.setViewOffset(w, h, below ? 0 : (w - r.left) / 2, below ? (h - r.top) / 2 : 0, w, h);
    if (below) cam.fov = fov * 1.7;
  } else if (cam.view?.enabled) cam.clearViewOffset();
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  sky.dome.position.set(0, 0, 0);
}

// Update
let acc = 0,
  T = 0;
function advance(dt) {
  if (mode === 'play') {
    let s = (keys.has('R') ? 1 : 0) - (keys.has('L') ? 1 : 0),
      p = (keys.has('U') ? 1 : 0) - (keys.has('D') ? 1 : 0);
    s = s || touch.steer;
    p = p || touch.spool;
    input.steer += (s - input.steer) * Math.min(1, dt * 9);
    input.spool = p;
  } else {
    const m = game.me;
    input.steer = input.spool = 0;
    if (m && !m.rise && mode !== 'edit') {
      const az = game.az + Math.sin(T * 0.35) * 0.07,
        el = 0.9 + Math.sin(T * 0.23) * 0.04;
      P.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el))
        .multiplyScalar(m.L)
        .add(m.hand);
      const { lean, off } = m.leanTo(P);
      input.steer = (Math.max(-2, Math.min(2, lean)) / m.lean) * Math.min(1, off * 6);
      input.spool = m.pos.y < m.hand.y + 14 ? 1 : m.L < FIRST - 2 ? -0.6 : m.L > FIRST + 1 ? 0.5 : 0;
    }
  }
  acc += dt;
  const h = 1 / 240;
  while (acc >= h) {
    acc -= h;
    game.step(h, input);
  }
}
function visuals(dt) {
  T += dt;
  const W = game.wind,
    me = game.me;
  kid.g.updateMatrixWorld();
  kid.tip(hand);
  game.hand.copy(hand);
  if (me) me.hand.copy(hand);
  D.copy(track.pos).sub(kid.g.position).normalize();
  kid.update(dt, me, T, D);
  for (const k of others) {
    const r = game.rivals.find((r) => r.home === k.home);
    k.g.visible = true;
    if (r) {
      k.g.updateMatrixWorld();
      k.tip(r.hand);
      D.copy(r.pos).sub(k.g.position).normalize();
    } else D.set(0, 0.3, -1);
    k.update(dt, r, T + k.home.x, D);
  }
  const all = [...(me ? [me] : []), ...game.rivals, ...game.loose];
  for (const f of all) if (!views.has(f)) views.set(f, new Pipa(kit, scene, lines, f));
  for (const [f, v] of views)
    if (!all.includes(f)) {
      v.dispose();
      views.delete(f);
    }
  for (const v of views.values())
    v.update(dt, W, v.f.hand, game.contact ? { ...game.contact, me } : null, world.roofAt);
  for (const b of flock) {
    b.a += (dt * 7) / b.r;
    b.position.set(
      b.c.x + Math.cos(b.a) * b.r,
      b.c.y + Math.sin(b.a * 0.7) * 6,
      b.c.z + Math.sin(b.a) * b.r,
    );
    b.rotation.set(0, -b.a + Math.PI, 0.35);
    b.scale.setScalar(1.5);
  }
  for (let i = 0; i < MN; i++) {
    const j = i * 3;
    mp[j] += (W.dir.x * W.speed + noise1(T * 0.7 + i) * 1.4) * dt;
    mp[j + 1] += noise1(T * 0.9 + i * 3) * 1.2 * dt;
    mp[j + 2] += W.dir.z * W.speed * dt;
    for (let a = 0; a < 3; a++) {
      const c = cam.position.getComponent(a);
      let q = mp[j + a] - c;
      if (q > 30 || q < -30) mp[j + a] = c + ((((q + 30) % 60) + 60) % 60) - 30;
    }
  }
  motes.attributes.position.needsUpdate = true;
  if (game.contact && Math.random() < dt * 50 * (0.3 + game.contact.heat))
    sparks(P.copy(game.contact.p).add(game.contact.q).multiplyScalar(0.5), 1, 3);
  for (let i = 0; i < SP; i++)
    if (spL[i] > 0) {
      spL[i] -= dt * 1.6;
      spV[i].y -= 6 * dt;
      spP[i * 3] += spV[i].x * dt;
      spP[i * 3 + 1] += spV[i].y * dt;
      spP[i * 3 + 2] += spV[i].z * dt;
    }
  sg.attributes.position.needsUpdate = sg.attributes.l.needsUpdate = true;
  world.tick(T, dt, track.pos);
  hurt = Math.max(0, hurt - dt * 0.22);
  camera(dt);
  moteM.uniforms.s.value = quality;
  P.copy(cam.position).addScaledVector(SUN, 1000).project(cam);
  D.set(0, 0, -1).applyQuaternion(cam.quaternion);
  const g = grade.uniforms;
  g.sunP.value.set(P.x * 0.5 + 0.5, P.y * 0.5 + 0.5, Math.max(0, D.dot(SUN) - 0.35) / 0.65);
  g.t.value = T % 10;
  g.hurt.value = hurt;
  panel(dt);
  snd.frame(dt, W.speed, me, game.contact);
}
// the tin: line wound round it, thinner and shorter as it runs out
const turns = document.getElementById('turns');
let outL = K.lineMin; // a cut line stays gone until the next pipa
function tin(me) {
  outL = me?.L ?? outL;
  const left = 1 - Math.max(0, outL - K.lineMin) / (K.lineMax - K.lineMin),
    w = 29.5 + 23 * Math.sqrt(left) * (0.35 + 0.65 * left),
    h = 7 + 21 * left,
    y = 66,
    s = kid.spin,
    f = (v) => v.toFixed(1),
    d = `M${f(58 - w + 3)} ${f(y - h)}L${f(58 + w - 4)} ${f(y - h - 1)}Q${f(58 + w + 2)} ${y} ${f(58 + w - 3)} ${f(y + h)}L${f(58 - w + 4)} ${f(y + h + 1)}Q${f(58 - w - 2)} ${y} ${f(58 - w + 3)} ${f(y - h)}Z`;
  $('wound').setAttribute('d', d);
  $('shade').setAttribute('d', d);
  const ly = y + Math.sin(s * 0.16) * h * 0.75; // the line walks up and down the tin
  $('lead').setAttribute('d', `M${f(58 + w - 3)} ${f(ly)}L116 ${f(ly * 0.35 - 14)}`);
  $('label').setAttribute('transform', `translate(${f((((s * 9) % 60) + 60) % 60)} 0)`);
  turns.setAttribute('patternTransform', `translate(0 ${f((s * 3) % 5)})`);
  $('tincan').classList.toggle('low', left < 0.15);
}
let ptick = 0;
const arrows = [];
function panel(dt) {
  const W = game.wind,
    me = game.me;
  if (msgT > 0 && (msgT -= dt) <= 0) $('msg').classList.remove('in');
  if (mode === 'rise') count(me?.L ?? 0);
  if (mode !== 'play') return;
  if (
    me &&
    tips < TIPS.length &&
    !game.contact &&
    msgT <= 0 &&
    me.age > 3.4 + tips * 6.5 &&
    game.lives === 3 &&
    game.cuts === 0
  ) {
    const tp = TIPS[tips++],
      tc = document.body.classList.contains('touch');
    $('tip').textContent = (tc && tp[1]) || tp[0];
    $('tip').classList.add('in');
    setTimeout(() => $('tip').classList.remove('in'), 5200);
  }
  tin(me);
  const c = game.contact;
  $('fight').classList.toggle('in', !!c);
  $('tug').classList.toggle('now', !!c);
  if (c) $('tip').classList.remove('in');
  if (c && me) {
    $('mine').style.transform = `scaleX(${Math.max(0, me.line)})`;
    $('his').style.transform = `scaleX(${Math.max(0, c.r.line)})`;
    $('hisn').textContent = c.r.name;
    $('slip').textContent =
      c.slip > 0.12
        ? 'Slipping free, keep going!'
        : c.way > 0
          ? 'Only way out: swing right →'
          : '← Only way out: swing left';
  }
  // rivals off screen
  let n = 0;
  for (const r of game.rivals) {
    P.copy(r.pos).project(cam);
    const behind = P.z > 1;
    if (!behind && Math.abs(P.x) < 0.96 && Math.abs(P.y) < 0.94) continue;
    let x = P.x,
      y = P.y;
    if (behind) {
      x = -x;
      y = -y;
    }
    const m = Math.max(Math.abs(x), Math.abs(y)) || 1;
    x /= m;
    y /= m;
    let e = arrows[n];
    if (!e) {
      e = arrows[n] = document.createElement('b');
      $('arrows').append(e);
    }
    e.hidden = false;
    const an = Math.atan2(-y * innerHeight, x * innerWidth);
    e.style.transform = `translate(${(((x * 0.93 + 1) / 2) * innerWidth).toFixed(0)}px,${(((1 - y * 0.8) / 2) * innerHeight).toFixed(0)}px) rotate(${an}rad)`;
    e.style.color = LOOKS[r.look].a;
    n++;
  }
  for (; n < arrows.length; n++) arrows[n].hidden = true;
  if ((ptick += dt) < 0.06) return;
  ptick = 0;
  radar();
  const s = W.speed;
  $('wv').textContent = Math.round(s * 3.6);
  $('ww').textContent =
    s < 4.6 ? 'Weak: wind in to stay up' : s < 7.6 ? 'Steady' : 'Strong: let go to climb away';
  $('wa').parentNode.parentNode.className = s < 4.6 ? 'wind weak' : s < 7.6 ? 'wind' : 'wind strong';
  $('wa').style.transform =
    `rotate(${(W.angle * 57.3 * 2).toFixed(0)}deg) scaleY(${(0.55 + s / 14).toFixed(2)})`;
  $('len').textContent = `${Math.round(me?.L ?? 0)} m`;
  $('alt').textContent = me
    ? me.pos.y < world.roofAt(me.pos.x, me.pos.z) + 13 && me.age > 4
      ? 'Low! Wind in'
      : `${Math.round(me.pos.y)} m up`
    : '';
  const low = $('alt').textContent[0] === 'L';
  $('alt').classList.toggle('low', low);
  $('tin').classList.toggle('now', low);
}
// Minimap
const mc = $('map'),
  mg = mc.getContext('2d'),
  MA = V(),
  MW = 1.05;
function spot(p) {
  const x = p.x - hand.x,
    y = p.y - hand.y,
    z = Math.max(0.5, hand.z - p.z),
    az = Math.max(-MW, Math.min(MW, Math.atan2(x, z))),
    el = Math.max(-0.12, Math.min(1.45, Math.atan2(y, Math.hypot(x, z))));
  return [mc.width * (0.5 + (az / MW) * 0.47), mc.height * (0.9 - (el / 1.45) * 0.8)];
}
function mark(p, look, r) {
  const [x, y] = spot(p),
    L = LOOKS[look];
  mg.beginPath();
  mg.moveTo(x, y - r);
  mg.lineTo(x + r * 0.8, y - r * 0.25);
  mg.lineTo(x, y + r);
  mg.lineTo(x - r * 0.8, y - r * 0.25);
  mg.closePath();
  mg.fillStyle = L.a;
  mg.fill();
  mg.lineWidth = 3;
  mg.strokeStyle = '#fff7ea';
  mg.stroke();
  return [x, y];
}
function radar() {
  const me = game.me,
    c = game.contact;
  mg.clearRect(0, 0, mc.width, mc.height);
  mg.lineCap = mg.lineJoin = 'round';
  mg.textAlign = 'center';
  mg.font = '400 28px "Londrina Solid",Impact,sans-serif';
  const draw = (f, color, w) => {
    mg.beginPath();
    let on = f === me;
    if (on) mg.moveTo(mc.width / 2, mc.height * 0.97);
    for (let i = on ? 1 : 0; i <= 24; i++) {
      MA.lerpVectors(f.hand, f.pos, i / 24);
      if (f !== me && Math.abs(Math.atan2(MA.x - hand.x, Math.max(0.5, hand.z - MA.z))) > MW) {
        on = false;
        continue;
      }
      mg[on ? 'lineTo' : 'moveTo'](...spot(MA));
      on = true;
    }
    mg.strokeStyle = color;
    mg.lineWidth = w;
    mg.stroke();
  };
  for (const r of game.rivals) draw(r, LOOKS[r.look].a, 5);
  if (me) draw(me, '#fff7ea', 6);
  for (const l of game.loose)
    if (!l.landed && !l.stuck) {
      mg.globalAlpha = 0.55 + 0.4 * Math.sin(T * 9);
      mark(l.pos, l.look, 11);
      mg.globalAlpha = 1;
    }
  for (const r of game.rivals)
    if (r.hunter && r.mode === 'hunt') {
      const [x, y] = spot(r.pos);
      mg.beginPath();
      mg.arc(x, y, 23 + 3 * Math.sin(T * 8), 0, 7);
      mg.strokeStyle = '#ff5a4d';
      mg.lineWidth = 4;
      mg.stroke();
    }
  const put = [];
  for (const r of game.rivals) {
    const [x, y] = mark(r.pos, r.look, 14);
    const w = mg.measureText(r.name).width / 2 + 6;
    mg.fillStyle = '#fff7ea';
    const X = Math.max(w, Math.min(mc.width - w, x));
    let Y = y < 48 ? y + 40 : y - 21;
    for (const o of put)
      if (Math.abs(o[0] - X) < o[2] + w && Math.abs(o[1] - Y) < 24) Y = Math.max(y, o[1]) + 40;
    put.push([X, Y, w]);
    mg.fillText(r.name, X, Y);
  }
  if (me) mark(me.pos, me.look, 18);
  if (c) {
    const [x, y] = spot(MA.copy(c.p).add(c.q).multiplyScalar(0.5));
    mg.beginPath();
    mg.arc(x, y, 20 + 5 * Math.sin(T * 14), 0, 7);
    mg.strokeStyle = '#ffd21f';
    mg.lineWidth = 5;
    mg.stroke();
  }
}
let last = 0,
  slow = 0,
  seen = 0;
function frame(dt) {
  if (mode === 'wall') {
    T += dt;
    wall.update(dt);
    grade.uniforms.sunP.value.z = 0;
    grade.uniforms.t.value = T % 10;
    grade.uniforms.hurt.value = 0;
    R.shadowMap.needsUpdate = true;
  } else {
    if (!(midGame && game.me)) advance(dt);
    visuals(dt);
    if (sky.ready) sky.step(dt);
    else {
      // second half of the sky, painted while the line goes out
      const done = sky.first();
      if (game.me?.rise) game.me.rise.cap = sky.ready ? 1 : 0.2 + (done - 0.5) * 1.5;
    }
  }
  comp.render(dt);
}
function loop(now) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000;
  last = now;
  const rising = mode === 'rise'; // never stall here, however slow the machine
  if (paused || mode === 'load' || (raw > 1 && !rising)) return;
  const dt = Math.min(raw, rising ? 0.08 : 0.05);
  frame(dt);
  // lower the resolution if frames are slow
  if (!rising && ++seen > 60) {
    slow = slow * 0.95 + raw * 0.05;
    if (slow > 0.024 && quality > 0.7) {
      quality = Math.max(0.7, quality * 0.86);
      size();
      slow = 0.016;
      seen = 0;
    }
  }
}
// Loading. The world is built out of sight with the pipa still in his hand,
// then he lets out the first 50 m while the rest of the sky is painted
function count(L) {
  const m = Math.max(0, L - 1.5) / (FIRST - 1.5);
  outL = L;
  tin(game?.me ?? null);
  $('len').textContent = `${Math.round(m * FIRST)} m`;
}
async function arrive() {
  sky.set(PLACES[where].sky);
  places();
  eager = straight;
  straight = false;
  while (sky.strip < sky.strips) {
    sky.first();
    if (sky.strip % 2) await new Promise((r) => requestAnimationFrame(r));
  }
  await new Promise((r) => setTimeout(r, 30));
  build();
  badge();
  game.wind.fixed = 5;
  game.az = cam.aspect > 1 ? 0.52 : 0;
  for (let i = 0; i < 240 * 9; i++)
    game.step(1 / 240, { steer: 0, spool: game.me.L > 27 ? 0.5 : 0 });
  for (const v of views.values()) v.dispose();
  views.clear();
  game.hold(4.2, 0);
  mode = 'rise';
  game.step(1 / 240, input);
  visuals(0.016);
  R.compile(scene, cam);
  comp.render(0.016);
  if (still) while (!sky.ready) sky.first();
  document.body.classList.add('ready');
  game.me.rise.cap = still ? 1 : 0;
  if (still) game.me.rise.k = 1;
}
function landed() {
  mode = 'menu';
  document.body.classList.remove('release');
  if (eager) begin();
}
// the way back
function doorway() {
  let from = null;
  try {
    from = new URL(ask.get('from') ?? '', location.href);
  } catch {}
  const link = ask.get('from') && from?.origin === location.origin;
  document.documentElement.classList.toggle('guest', !!link || ask.get('door') === '1');
  if (!link) return;
  $('home').href = from.href;
  $('home').hidden = false;
}
// for a page on the same site that opens the game inside itself
window.PIPA = {
  get mode() {
    return mode;
  },
};
async function boot() {
  doorway();
  await loadInk();
  await arrive();
  requestAnimationFrame((t) => {
    last = t;
    loop(t);
  });
}
boot();
