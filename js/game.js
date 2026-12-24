// Game rules and rivals
import { Vector3 } from 'three';
import { Flyer, Wind, crossing, K, noise1 } from './physics.js';

const NAMES = [
  'Juninho',
  'Tainá',
  'Zeca',
  'Bia',
  'Marquinhos',
  'Lelê',
  'Dudu',
  'Nanda',
  'Tonho',
  'Jô',
];
const v = new Vector3(),
  g = new Vector3();
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const X = { p: new Vector3(), q: new Vector3() };
let uid = 0;
const AGILE = { lean: 2, quick: 1.7, bite: 1.2 }; // player handling
const HUNTER = { lean: 1.85, quick: 1.35, bite: 0.6 };
// straight down, a touch off vertical (rad from the top of the sky), and when to pull out
export const FIRST = 50; // metres let out before a game
const DIVE = { lean: Math.PI - 0.13, time: 1.3, speed: 30, room: 7, brake: 0.6 };
const SLIP = { swing: 0.55, flee: 0.3, back: 0.6 }; // untangling per second, free at 1

// do two lines cross as seen from the player's roof?
const EYE = new Vector3(2.2, 5, 13.8), // from the hand
  seen = (p, eye) => {
    const z = Math.max(0.1, eye.z - p.z);
    return [(p.x - eye.x) / z, (p.y - eye.y) / z];
  },
  turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0;
function looksCrossed(me, r, from) {
  const eye = v.copy(me.hand).add(from),
    a = seen(me.hand, eye),
    b = seen(me.pos, eye),
    c = seen(r.hand, eye),
    d = seen(r.pos, eye);
  return turn(a, b, c) !== turn(a, b, d) && turn(c, d, a) !== turn(c, d, b);
}

export class Game {
  constructor(hand, homes, roofAt, emit, names = NAMES) {
    Object.assign(this, { hand, homes, roofAt, emit, names });
    this.wind = new Wind(Math.random() * 400);
    this.handling = {};
    this.az = 0; // where the first pipa heads
    this.reset(false);
  }
  reset(playing) {
    this.spawned = 0;
    this.playing = playing;
    this.over = false;
    this.lives = 3;
    this.cuts = 0;
    this.caught = 0;
    this.streak = 0;
    this.score = 0;
    this.t = 0;
    this.loose = [];
    this.rivals = [];
    this.nextName = Math.floor(Math.random() * 10);
    this.wait = 0;
    this.me = this.make(this.hand, 0);
    this.contact = null;
    this.spawn = playing ? 5 : 0;
    if (!playing) for (let i = 0; i < 3; i++) this.addRival();
  }
  // a fresh pipa in his hand, about to be let out
  hold(secs = 4.2, cap = 1) {
    this.me = this.make(this.hand, 0);
    this.me.rise = { k: 0, secs, cap };
  }
  make(hand, look) {
    const f = new Flyer(hand);
    f.id = ++uid;
    f.look = look;
    f.line = 1;
    f.spool = 0;
    if (look === 0) Object.assign(f, AGILE, this.handling);
    return f;
  }
  addRival() {
    const free = this.homes.filter((h) => !this.rivals.some((r) => r.home === h));
    if (!free.length) return;
    const home = free[Math.floor(Math.random() * Math.min(free.length, 3))],
      h = v.copy(home).add(g.set(0, 1.2, 0));
    const f = this.make(h, 1 + (this.nextName % 5));
    f.home = home;
    f.name = this.names[this.nextName++ % this.names.length];
    f.skill = clamp(0.1 + this.cuts * 0.07, 0, 1);
    f.mode = 'roam';
    f.timer = 6 + Math.random() * 5;
    f.want = 48 + Math.random() * 22;
    f.seed = Math.random() * 99;
    f.side = 1;
    // every second rival goes after the player
    f.hunter = this.spawned++ % 2 === 1;
    if (f.hunter) {
      Object.assign(f, HUNTER);
      f.skill = clamp(f.skill + 0.4, 0, 0.85);
      f.timer = 1 + Math.random() * 3;
    }
    this.rivals.push(f);
  }
  think(r, dt) {
    const me = this.me,
      t = r.age;
    r.timer -= dt;
    if (t < 4) return [0, r.L < r.want ? -0.8 : 0];
    if (r.timer < 0) {
      const can = this.playing && me && me.age > 7 && !me.cut;
      // only one rival attacks at a time
      const busy = this.contact || this.rivals.some((o) => o !== r && o.mode === 'hunt');
      if (r.mode === 'roam' && can && !busy) {
        r.mode = 'hunt';
        r.timer = r.hunter ? 20 : 11 + 5 * r.skill;
        r.side = r.pos.x < me.pos.x ? 1 : -1;
        if (r.hunter) this.emit('hunt', r);
      } else {
        r.mode = 'roam';
        r.timer =
          (r.hunter ? 5 - 3 * r.skill : 9 - 5 * r.skill) + Math.random() * (r.hunter ? 3 : 6);
      }
    }
    if (r.pos.y < 24 + this.roofAt(r.pos.x, r.pos.z) * 0.6 || (r.elevation() < 0.42 && !r.fight))
      return [0, 1];
    if (r.fight) {
      // alternate winding and releasing
      const b = Math.sin(t * (2 + r.skill * 2) + r.seed);
      const on = b > 0.55 - r.skill * 1.1;
      if (r.hunter && me) {
        // losing: swing clear. otherwise press the attack with quick pulls
        r.flee = r.line < 0.3 && me.line > r.line + 0.15;
        if (r.flee) return [-(this.contact?.way ?? 1), 0];
        r.pullIn = (r.pullIn ?? 0.6) - dt;
        if (r.pullIn < 0 && r.L > 24) {
          r.yank();
          r.pullIn = 1.1 - 0.6 * r.skill + Math.random() * 0.5;
        }
      }
      if (r.L < 24) r.saw = -1;
      else if (r.L > 105) r.saw = 1;
      return [r.side * 0.35, on ? (r.saw ?? 1) : 0];
    }
    let L = r.want;
    if (r.mode === 'hunt' && me && !me.cut) {
      // move past the player's line, then sweep across
      if (r.age > 4.5 && me.age > 4.5) {
        // close the gap
        crossing(me, r, X);
        if (X.gap < 24 && X.s > 0.2 && X.t > 0.2)
          r.ext
            .copy(X.p)
            .sub(X.q)
            .multiplyScalar(0.17 * X.t);
      }
      const at = 0.72 + 0.1 * Math.sin(t);
      g.copy(me.hand).lerp(me.pos, at);
      // hunters aim where the line will be, not where it is
      if (r.hunter) g.addScaledVector(me.vel, at * (0.3 + 0.5 * r.skill));
      const reach = g.distanceTo(r.hand);
      L = clamp(reach + 12, 26, 130);
      g.x += r.side * (3 + 4 * Math.sin(t * 0.9));
    } else {
      const a = noise1(t * 0.12 + r.seed) * 0.75,
        e = 0.85 + 0.25 * noise1(t * 0.17 + r.seed + 50);
      g.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e))
        .multiplyScalar(60)
        .add(r.hand);
    }
    const { lean, off } = r.leanTo(g),
      pow = clamp(off * 7, 0, 1);
    const steer = (clamp(lean, -2.1, 2.1) / 1.62) * pow,
      dl = L - r.L;
    return [steer, dl > 2 ? -0.75 : dl < -3 ? 0.7 : 0];
  }
  step(dt, input) {
    this.t += dt;
    const me = this.me,
      W = this.wind;
    W.floor = Math.max(0, W.floor - dt * 0.8);
    if (me && me.age < 7) W.floor = Math.min(6.4, W.floor + dt * 3); // minimum wind at launch
    W.step(dt);
    if (me?.rise) {
      if (me.release(dt, FIRST, this.az, W)) this.emit('up');
    } else if (me) {
      if (input.tug) {
        input.tug = false;
        if (me.age > 1 && me.yank()) this.emit('tug');
      }
      if (input.dive) {
        input.dive = false;
        if (me.up && me.age > 1 && !me.dive) {
          this.quick = me.quick;
          me.dive = { t: 0, side: (me.psi || me.vel.x || 1) < 0 ? -1 : 1 };
          this.emit('dive');
        }
      }
      if (me.L > 42 || me.age > 7 || input.spool) me.up = true;
      if (!me.up || me.age < 1) {
        me.step(dt, input.steer * 0.4, me.pos.y < me.hand.y + 1 ? 0.6 : me.L < 42 ? -0.8 : 0, W);
      } else if (this.diving(dt, input))
        me.step(dt, (me.dive.side * DIVE.lean) / me.lean, 0, W);
      else me.step(dt, input.steer, input.spool, W);
      if (!this.contact) me.line = Math.min(1, me.line + dt * 0.05);
      if (me.pos.y < this.roofAt(me.pos.x, me.pos.z) + 1) {
        this.lose(null);
        return;
      }
    } else if (this.playing && !this.over && (this.wait -= dt) < 0) {
      this.me = this.make(this.hand, 0);
      this.emit('launch');
    }

    for (const r of [...this.rivals]) {
      const [s, k] = this.think(r, dt);
      r.spool = k;
      r.step(dt, s, k, W);
      if (!r.fight) r.line = Math.min(1, r.line + dt * 0.06);
      if (r.pos.y < this.roofAt(r.pos.x, r.pos.z) + 1) {
        r.cut = true;
        this.toLoose(r);
      }
    }
    if (this.playing && !this.over) {
      const n = Math.min(4, 2 + (this.cuts > 3) + (this.cuts > 8));
      if (this.rivals.length < n && (this.spawn -= dt) < 0) {
        this.addRival();
        this.spawn = 5;
      }
      if (this.me) this.fights(dt, input.steer);
    }
    for (const l of [...this.loose]) {
      if (l.stuck) {
        const f = l.stuck;
        if (f.cut || this.me !== f) {
          l.stuck = null;
          l.vel.set(0, 0, -2);
        } else {
          l.pos.lerp(
            v
              .copy(f.pos)
              .addScaledVector(f.nose, -3.4)
              .add(g.set(0.7, -0.6, 0)),
            Math.min(1, dt * 7),
          );
          l.nose.lerp(g.set(Math.sin(l.age * 2) * 0.5, -1, 0.2), dt * 4).normalize();
          l.normal.lerp(f.normal, dt * 4);
          l.age += dt;
          l.hang -= dt;
          if (l.hang < 0) this.drop(l);
          continue;
        }
      }
      if (l.landed) {
        l.landed += dt;
        if (l.landed > 9) this.drop(l);
        continue;
      }
      l.step(dt, 0, 0, W);
      if (l.age - l.cutAt > 60 || l.pos.z < -900) {
        this.drop(l);
        continue;
      }
      const y = Math.max(-0.4, this.roofAt(l.pos.x, l.pos.z)) + 0.15;
      if (l.pos.y < y) {
        l.pos.y = y;
        l.landed = 0.01;
        l.vel.set(0, 0, 0);
      }
      if (
        this.playing &&
        this.me &&
        l !== this.lost &&
        l.age - l.cutAt > 1 &&
        l.pos.distanceTo(this.me.pos) < 4.2
      ) {
        l.stuck = this.me;
        l.hang = 7;
        this.caught++;
        this.score += 50;
        this.emit('catch', l);
      }
    }
  }
  // nose down on a tight line until it is time to pull out
  diving(dt, input) {
    const me = this.me,
      d = me.dive;
    if (!d) return false;
    d.t += dt;
    const room = me.pos.y - this.roofAt(me.pos.x, me.pos.z);
    if (
      (d.t > DIVE.time && input.spool >= 0) ||
      input.spool > 0 ||
      Math.abs(input.steer) > 0.35 ||
      room < DIVE.room + Math.max(0, -me.vel.y) * DIVE.brake
    ) {
      me.dive = null;
      me.quick = this.quick;
      return false;
    }
    // flick over fast, then fall nose first
    me.quick = this.quick * 3;
    if (Math.cos(me.psi) < -0.3) {
      const { h0, side } = me.frame();
      v.copy(h0).multiplyScalar(Math.cos(me.psi)).addScaledVector(side, Math.sin(me.psi));
      me.ext.addScaledVector(v, clamp((DIVE.speed - me.vel.dot(v)) * 0.8, 0, 13));
    }
    return true;
  }
  drop(l) {
    this.loose.splice(this.loose.indexOf(l), 1);
  }
  toLoose(f, at = 0.5) {
    f.cut = true;
    f.cutAt = f.age;
    f.trail = f.L * (1 - at);
    f.fight = false;
    f.at = at;
    const i = this.rivals.indexOf(f);
    if (i >= 0) this.rivals.splice(i, 1);
    this.loose.push(f);
    f.vel.addScaledVector(f.normal, 1.5);
  }
  fights(dt, steer = 0) {
    const me = this.me;
    let c = this.contact;
    if (!c)
      for (const r of this.rivals) {
        if (r.age < 4.5 || me.age < 4.5 || r.freed > this.t) continue;
        const x = crossing(me, r, X);
        const inside = x.s > 0.12 && x.s < 0.985 && x.t > 0.12 && x.t < 0.985;
        // lines that stay crossed on screen catch, even with some depth between them
        r.over = x.gap < 18 && looksCrossed(me, r, this.eye ?? EYE) ? (r.over ?? 0) + dt : 0;
        if ((inside && x.gap < 3.2) || r.over > 0.35) {
          c = this.contact = {
            r,
            time: 0,
            p: new Vector3(),
            q: new Vector3(),
            heat: 0,
            slip: 0,
            // the side where the lines no longer cross: away from the rival's roof
            way: r.hand.x > me.hand.x ? -1 : 1,
          };
          r.fight = true;
          r.saw = Math.random() < 0.6 ? 1 : -1;
          this.emit('cross', r);
          break;
        }
      }
    if (!c) return;
    const r = c.r;
    crossing(me, r, c);
    c.time += dt;
    if (r.cut) {
      this.part(r);
      return;
    }
    v.copy(c.q).sub(c.p).clampLength(0, 8);
    // hold harder the further they are pulled apart
    const hold = 1.1 + Math.max(0, c.gap - 5) * 0.12;
    me.ext.copy(v).multiplyScalar(hold * c.s);
    r.ext.copy(v).multiplyScalar(-hold * c.t);
    // the faster line cuts the slower one
    const mine =
        (Math.abs(me.rate) * (me.tug > 0 ? 1.6 : 1) + Math.abs(me.dpsi) * 0.5) * (me.edge ?? 1),
      his = Math.abs(r.rate) * (r.tug > 0 ? 1.3 : 1) + Math.abs(r.dpsi) * 0.4,
      pull = 0.55 + Math.min(1.1, (me.T + r.T) / 45);
    c.heat += ((mine + his) / 13 - c.heat) * Math.min(1, dt * 6);
    // lines only come apart when a pipa swings back out the free side.
    // staying put or pushing into the other line keeps them tangled
    const out = clamp(((me.vel.x - r.vel.x) * c.way) / 5, 0, 1),
      swing = clamp(steer * c.way * 1.4 - 0.3, 0, 1);
    if (swing && out) c.slip += dt * SLIP.swing * swing * out;
    else if (r.flee && out) c.slip += dt * SLIP.flee * out;
    else c.slip = Math.max(0, c.slip - dt * SLIP.back);
    if (c.slip > 1) {
      me.vel.x += c.way * 3;
      r.vel.x -= c.way * 3;
      this.part(r, 5);
      return;
    }
    r.line -= dt * pull * (0.012 + mine * 0.058) * (r.hunter ? 0.72 : 1);
    me.line -= dt * pull * (0.01 + his * (0.036 + 0.036 * r.skill));
    if (r.line <= 0) {
      this.contact = null;
      this.cuts++;
      this.streak++;
      const pts = 100 * Math.min(5, this.streak);
      this.score += pts;
      this.toLoose(r, c.t);
      this.spawn = 3.5;
      this.emit('cut', r, pts, c.q.clone());
    } else if (me.line <= 0) this.lose(r, c.s, c.p.clone());
  }
  part(r, rest = 2.5) {
    this.contact = null;
    r.fight = r.flee = false;
    r.over = 0;
    r.freed = this.t + rest;
    r.mode = 'roam';
    r.timer = rest + 2.5;
    if (!r.cut) this.emit('part', r);
  }
  lose(by, at = 0.9, where) {
    const me = this.me;
    if (this.contact) {
      this.contact.r.fight = false;
      this.contact.r.freed = this.t + 4;
      this.contact = null;
    }
    this.me = null;
    this.streak = 0;
    this.toLoose(me, at);
    this.lost = me;
    this.wait = 4.6;
    if (this.playing) {
      this.lives--;
      if (this.lives <= 0) this.over = true;
    }
    this.emit(by ? 'lost' : 'crash', by, 0, where);
    if (this.over) this.emit('over');
    if (!this.playing) {
      this.me = this.make(this.hand, 0);
    }
  }
}
