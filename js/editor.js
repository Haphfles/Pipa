// Kite editor panel
import {
  MODELS,
  SIZES,
  TAILS,
  ART,
  PAPER,
  SPAN,
  clean,
  drawArt,
  outline,
  shuffle,
  tracePath,
} from './design.js';

const el = (tag, props = {}, ...kids) => {
  const { data, ...rest } = props,
    e = Object.assign(document.createElement(tag), rest);
  for (const k in data) e.dataset[k] = data[k];
  e.append(...kids);
  return e;
};

export class Editor {
  // onChange(design, ink, what): 'shape' needs new geometry, 'paint' only a new texture
  constructor(root, { design, ink, onChange, onClose }) {
    Object.assign(this, { root, design, ink, onChange });
    this.slot = 'a';
    this.tailSlot = 0;
    this.brush = { color: '#161616', size: 14, erase: false };
    this.undo = [];
    this.refresh = [];
    root.append(
      el('h2', { textContent: 'Your pipa' }),
      this.tabs(
        ['Model', this.model()],
        ['Artwork', this.art()],
        ['Draw', this.draw()],
        ['Rabiola', this.tail()],
      ),
      el(
        'div',
        { className: 'foot' },
        el('button', {
          textContent: 'Surprise me',
          onclick: () => this.set(shuffle(this.design), 'shape'),
        }),
        el('button', { id: 'done', textContent: 'Done', onclick: onClose }),
      ),
    );
    this.sync();
  }
  load(design) {
    this.design = design;
    this.undo = [];
    this.sync();
  }
  set(patch, what = 'paint') {
    this.design = clean({ ...this.design, ...patch });
    this.sync();
    this.onChange(this.design, this.ink, what);
  }
  sync() {
    for (const f of this.refresh) f();
  }
  tabs(...list) {
    const bar = el('div', { className: 'tabs', role: 'tablist' }),
      wrap = el('div', {}, bar);
    const show = (n) =>
      [...bar.children].forEach((b, i) => {
        b.setAttribute('aria-selected', i === n);
        b.tabIndex = i === n ? 0 : -1;
        list[i][1].hidden = i !== n;
      });
    list.forEach(([name, page], i) => {
      page.role = 'tabpanel';
      page.ariaLabel = name;
      bar.append(el('button', { textContent: name, role: 'tab', onclick: () => show(i) }));
      wrap.append(page);
    });
    bar.onkeydown = (e) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!d) return;
      const i = ([...bar.children].indexOf(document.activeElement) + d + list.length) % list.length;
      show(i);
      bar.children[i].focus();
    };
    show(0);
    return wrap;
  }
  choices(cls, items, key, what, thumb) {
    const row = el('div', { className: cls });
    for (const id in items) {
      const b = el('button', { onclick: () => this.set({ [key]: id }, what) });
      if (thumb) {
        const c = el('canvas', { width: 112, height: 112 });
        c.setAttribute('aria-hidden', 'true');
        b.append(c);
        this.refresh.push(() => thumb(c, id));
      }
      b.append(items[id].name);
      this.refresh.push(() => b.setAttribute('aria-pressed', this.design[key] === id));
      row.append(b);
    }
    return row;
  }
  note(items, key) {
    const p = el('p', { className: 'note' });
    this.refresh.push(() => (p.textContent = items[this.design[key]].note));
    return p;
  }
  thumb(c, d) {
    const g = c.getContext('2d'),
      S = c.width;
    g.clearRect(0, 0, S, S);
    g.save();
    tracePath(g, S, outline(d.model));
    g.clip();
    drawArt(g, S, d);
    g.restore();
  }
  // a set of colour slots sharing one palette
  colors(slots, active, get, put) {
    const row = el('div', { className: 'slots' }),
      pal = el('div', { className: 'palette' });
    slots.forEach((name, i) => {
      const dot = el('i'),
        b = el('button', {
          onclick: () => {
            active.set(i);
            this.sync();
          },
        });
      b.append(dot, name);
      this.refresh.push(() => {
        dot.style.background = get(i);
        b.setAttribute('aria-pressed', active.get() === i);
      });
      row.append(b);
    });
    for (const c of PAPER) {
      const b = el('button', { ariaLabel: `Colour ${c}`, onclick: () => put(active.get(), c) });
      b.style.background = c;
      this.refresh.push(() =>
        b.setAttribute('aria-pressed', get(active.get()).toLowerCase() === c),
      );
      pal.append(b);
    }
    const any = el('input', {
      type: 'color',
      ariaLabel: 'Any colour',
      oninput: () => put(active.get(), any.value),
    });
    this.refresh.push(() => (any.value = get(active.get())));
    pal.append(any);
    return slots.length > 1 ? [row, pal] : [pal];
  }
  model() {
    return el(
      'section',
      {},
      this.choices('grid', MODELS, 'model', 'shape', (c, id) =>
        this.thumb(c, { ...this.design, model: id }),
      ),
      this.note(MODELS, 'model'),
      el('h3', { textContent: 'Size' }),
      this.choices('seg', SIZES, 'size', 'shape'),
      this.note(SIZES, 'size'),
    );
  }
  art() {
    const keys = ['a', 'b', 'c'];
    return el(
      'section',
      {},
      this.choices('grid', ART, 'art', 'paint', (c, id) =>
        this.thumb(c, { ...this.design, art: id }),
      ),
      el('h3', { textContent: 'Paper colours' }),
      ...this.colors(
        ['Base', 'Second', 'Third'],
        { get: () => keys.indexOf(this.slot), set: (i) => (this.slot = keys[i]) },
        (i) => this.design[keys[i]],
        (i, c) => this.set({ [keys[i]]: c }),
      ),
    );
  }
  tail() {
    return el(
      'section',
      {},
      el('h3', { textContent: 'Length' }),
      this.choices('seg', TAILS, 'tail', 'shape'),
      el('h3', { textContent: 'Strip colours' }),
      ...this.colors(
        ['First', 'Second', 'Third'],
        { get: () => this.tailSlot, set: (i) => (this.tailSlot = i) },
        (i) => this.design.tails[i],
        (i, c) => this.set({ tails: this.design.tails.map((o, j) => (j === i ? c : o)) }, 'tail'),
      ),
    );
  }
  draw() {
    const S = this.ink.width,
      pad = el('canvas', { id: 'sheet', width: 512, height: 512, ariaLabel: 'Draw on your pipa' }),
      g = pad.getContext('2d'),
      ig = this.ink.getContext('2d');
    const paint = () => {
      g.clearRect(0, 0, 512, 512);
      g.save();
      tracePath(g, 512, outline(this.design.model));
      g.clip();
      drawArt(g, 512, this.design);
      g.drawImage(this.ink, 0, 0, 512, 512);
      g.restore();
      tracePath(g, 512, outline(this.design.model));
      g.strokeStyle = 'rgba(255,247,234,.8)';
      g.lineWidth = 4;
      g.stroke();
    };
    this.refresh.push(paint);
    const keep = () => {
      this.undo.push(ig.getImageData(0, 0, S, S));
      if (this.undo.length > 12) this.undo.shift();
    };
    const save = () => {
      const px = ig.getImageData(0, 0, S, S).data;
      const blank = !px.some((v, i) => i % 4 === 3 && v);
      this.set({ ink: blank ? '' : this.ink.toDataURL('image/png') });
    };
    let last = null;
    const at = (e) => {
      const r = pad.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * S, ((e.clientY - r.top) / r.height) * S];
    };
    const stroke = (to) => {
      ig.globalCompositeOperation = this.brush.erase ? 'destination-out' : 'source-over';
      ig.strokeStyle = this.brush.color;
      ig.lineWidth = this.brush.size;
      ig.lineCap = ig.lineJoin = 'round';
      ig.beginPath();
      ig.moveTo(...last);
      ig.lineTo(to[0] + 0.01, to[1]);
      ig.stroke();
      ig.globalCompositeOperation = 'source-over';
      last = to;
      paint();
      this.onChange(this.design, this.ink, 'paint');
    };
    pad.onpointerdown = (e) => {
      e.preventDefault();
      pad.setPointerCapture(e.pointerId);
      keep();
      last = at(e);
      stroke(last);
    };
    pad.onpointermove = (e) => {
      if (last) for (const p of e.getCoalescedEvents?.() ?? [e]) stroke(at(p));
    };
    pad.onpointerup = pad.onpointercancel = () => {
      if (!last) return;
      last = null;
      save();
    };
    const erase = el('button', {
      textContent: 'Eraser',
      onclick: () => {
        this.brush.erase = !this.brush.erase;
        this.sync();
      },
    });
    const back = el('button', {
      textContent: 'Undo',
      onclick: () => {
        ig.putImageData(this.undo.pop(), 0, 0);
        save();
      },
    });
    const clear = el('button', {
      textContent: 'Clear',
      onclick: () => {
        keep();
        ig.clearRect(0, 0, S, S);
        save();
      },
    });
    this.refresh.push(() => {
      erase.setAttribute('aria-pressed', this.brush.erase);
      back.disabled = !this.undo.length;
      clear.disabled = !this.design.ink;
    });
    const size = el('input', {
      type: 'range',
      min: 4,
      max: 60,
      value: this.brush.size,
      ariaLabel: 'Brush size',
      oninput: () => (this.brush.size = +size.value),
    });
    return el(
      'section',
      {},
      pad,
      el('label', { className: 'size' }, 'Brush', size),
      ...this.colors(
        ['Brush'],
        { get: () => 0, set() {} },
        () => this.brush.color,
        (i, c) => {
          this.brush.color = c;
          this.brush.erase = false;
          this.sync();
        },
      ),
      el('div', { className: 'seg' }, erase, back, clear),
    );
  }
}
