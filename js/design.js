// Player's kite design: models, artwork, tail and storage
const { sin, cos, PI } = Math;

// half outlines from nose to tail, in metres: [height, half width]
export const MODELS = {
  pipa: {
    name: 'Pipa',
    note: 'The classic. Six sides, long towards the tail',
    side: [
      [1.12, 0],
      [0.42, 0.86],
      [-0.3, 0.74],
      [-1.12, 0],
    ],
    spars: [0.42, -0.3],
  },
  raia: {
    name: 'Raia',
    note: 'Four sides and two sticks. Also called arraia',
    side: [
      [1.02, 0],
      [0.12, 1.02],
      [-1.08, 0],
    ],
    spars: [0.12],
  },
  barrilete: {
    name: 'Barrilete',
    note: 'An even hexagon, a southern favourite',
    side: [
      [1.04, 0],
      [0.52, 0.9],
      [-0.52, 0.9],
      [-1.04, 0],
    ],
    spars: [0.52, -0.52],
  },
  capucheta: {
    name: 'Capucheta',
    note: 'One folded sheet, no sticks. Every kid’s first',
    side: [
      [0.84, 0.7],
      [-0.84, 0.7],
    ],
    spars: [],
  },
};
export const SIZES = {
  p: {
    name: 'Small',
    scale: 0.8,
    note: 'Turns faster, cuts slower',
    handling: { quick: 2.1, bite: 1.3, edge: 0.92 },
  },
  m: { name: 'Medium', scale: 1, note: 'Balanced', handling: { quick: 1.7, bite: 1.2, edge: 1 } },
  g: {
    name: 'Large',
    scale: 1.25,
    note: 'Turns slower, cuts faster',
    handling: { quick: 1.35, bite: 1.1, edge: 1.08 },
  },
};
export const TAILS = {
  none: { name: 'None', n: 2, strips: 0 },
  short: { name: 'Short', n: 12, strips: 11 },
  medium: { name: 'Medium', n: 20, strips: 19 },
  long: { name: 'Long', n: 32, strips: 31 },
};
// tissue paper colours
export const PAPER = [
  '#d8154f',
  '#f26a12',
  '#ffd21f',
  '#8fc93a',
  '#0d9a55',
  '#46c8d6',
  '#1560c8',
  '#1b2a6b',
  '#6a2bb8',
  '#f58bb8',
  '#ffffff',
  '#161616',
];

const star = (cx, cy, r, k = 0.42) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = PI / 2 + (i * PI) / 5,
      q = i % 2 ? r * k : r;
    return [cx + cos(a) * q, cy + sin(a) * q];
  });
const box = (x, y, w, h) => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

export const ART = {
  lisa: { name: 'Plain', draw() {} },
  estrela: {
    name: 'Star',
    draw(p, d) {
      p(star(0, 0.08, 0.66), d.b);
      p(star(0, 0.08, 0.3), d.c);
    },
  },
  losango: {
    name: 'Diamond',
    draw(p, d, disc) {
      p(
        [
          [0, 0.86],
          [0.7, 0.06],
          [0, -0.78],
          [-0.7, 0.06],
        ],
        d.b,
      );
      disc(0, 0.05, 0.29, d.c);
    },
  },
  metades: {
    name: 'Halves',
    draw(p, d) {
      p(box(0, -1.2, 1.2, 2.4), d.b);
      p(
        [
          [0, 0.46],
          [0.36, 0.06],
          [0, -0.34],
          [-0.36, 0.06],
        ],
        d.c,
      );
    },
  },
  quartos: {
    name: 'Quarters',
    draw(p, d) {
      p(box(0, 0.06, 1.2, 1.2), d.b);
      p(box(-1.2, -1.2, 1.2, 1.26), d.b);
      p(
        [
          [0, 0.46],
          [0.36, 0.06],
          [0, -0.34],
          [-0.36, 0.06],
        ],
        d.c,
      );
    },
  },
  faixas: {
    name: 'Bands',
    draw(p, d) {
      p(box(-1.2, 0.22, 2.4, 0.4), d.b);
      p(box(-1.2, -0.18, 2.4, 0.4), d.c);
      p(box(-1.2, -0.58, 2.4, 0.4), d.b);
    },
  },
  xadrez: {
    name: 'Checks',
    draw(p, d) {
      for (let j = -4; j < 4; j++)
        for (let i = -4; i < 4; i++)
          if ((i + j) & 1) p(box(i * 0.3, j * 0.3, 0.3, 0.3), (j & 3) === 1 ? d.c : d.b);
    },
  },
  xis: {
    name: 'Cross',
    draw(p, d) {
      p(
        [
          [-1.2, 1.02],
          [-0.98, 1.24],
          [1.2, -0.94],
          [0.98, -1.16],
        ],
        d.b,
      );
      p(
        [
          [1.2, 1.02],
          [0.98, 1.24],
          [-1.2, -0.94],
          [-0.98, -1.16],
        ],
        d.b,
      );
      p(
        [
          [0, 0.38],
          [0.32, 0.04],
          [0, -0.3],
          [-0.32, 0.04],
        ],
        d.c,
      );
    },
  },
  sol: {
    name: 'Sun',
    draw(p, d, disc) {
      for (let i = 0; i < 12; i++) {
        const a = (i * PI) / 6;
        p(
          [
            [0, 0.05],
            [cos(a - 0.13) * 1.7, 0.05 + sin(a - 0.13) * 1.7],
            [cos(a + 0.13) * 1.7, 0.05 + sin(a + 0.13) * 1.7],
          ],
          d.b,
        );
      }
      disc(0, 0.05, 0.36, d.c);
    },
  },
  raio: {
    name: 'Lightning',
    draw(p, d) {
      const bolt = [
        [0.2, 0.78],
        [-0.42, -0.02],
        [-0.06, -0.02],
        [-0.22, -0.72],
        [0.44, 0.2],
        [0.06, 0.2],
      ];
      p(
        bolt.map(([x, y]) => [x * 1.35, y * 1.15 + 0.02]),
        d.b,
      );
      p(
        bolt.map(([x, y]) => [x * 0.8, y * 0.72 + 0.04]),
        d.c,
      );
    },
  },
  coracao: {
    name: 'Heart',
    draw(p, d) {
      const heart = (k, dy) =>
        Array.from({ length: 40 }, (_, i) => {
          const t = (i / 40) * 2 * PI;
          return [
            0.036 * k * 16 * sin(t) ** 3,
            dy + 0.036 * k * (13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t)),
          ];
        });
      p(heart(1.05, 0.1), d.b);
      p(heart(0.55, 0.09), d.c);
    },
  },
  bico: {
    name: 'Tips',
    draw(p, d) {
      p(
        [
          [-1.2, 1.2],
          [1.2, 1.2],
          [1.2, 0.5],
          [0, 0.16],
          [-1.2, 0.5],
        ],
        d.b,
      );
      p(
        [
          [-1.2, -1.2],
          [1.2, -1.2],
          [1.2, -0.62],
          [0, -0.2],
          [-1.2, -0.62],
        ],
        d.c,
      );
    },
  },
};

const DEFAULT = {
  model: 'pipa',
  size: 'm',
  art: 'losango',
  a: '#d8154f',
  b: '#ffd21f',
  c: '#ffffff',
  tail: 'medium',
  tails: ['#d8154f', '#ffd21f', '#ffffff'],
  ink: '',
};
const isColor = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
const own = (o, k, d) => (Object.hasOwn(o, k) ? k : d);
export function clean(d) {
  const o = { ...DEFAULT, ...(d && typeof d === 'object' ? d : {}) };
  return {
    model: own(MODELS, o.model, DEFAULT.model),
    size: own(SIZES, o.size, DEFAULT.size),
    art: own(ART, o.art, DEFAULT.art),
    a: isColor(o.a) ? o.a : DEFAULT.a,
    b: isColor(o.b) ? o.b : DEFAULT.b,
    c: isColor(o.c) ? o.c : DEFAULT.c,
    tail: own(TAILS, o.tail, DEFAULT.tail),
    tails: DEFAULT.tails.map((c, i) => (isColor(o.tails?.[i]) ? o.tails[i] : c)),
    ink: typeof o.ink === 'string' && o.ink.startsWith('data:image/png;base64,') ? o.ink : '',
  };
}

export const outline = (model) => {
  const s = MODELS[model].side;
  return [
    ...s.map(([y, x]) => [x, y]),
    ...s
      .filter(([, x]) => x)
      .reverse()
      .map(([y, x]) => [-x, y]),
  ];
};
export function halfWidth(model, y) {
  const s = MODELS[model].side;
  for (let i = 1; i < s.length; i++) {
    const [y0, x0] = s[i - 1],
      [y1, x1] = s[i];
    if (y >= y1 - 1e-9) return x0 + ((x1 - x0) * (y0 - y)) / (y0 - y1);
  }
  return s.at(-1)[1];
}

// texture space: 2.3 m across, centred on the kite
export const SPAN = 2.3;
export function tracePath(g, S, pts) {
  g.beginPath();
  pts.forEach(([x, y], i) =>
    g[i ? 'lineTo' : 'moveTo']((x / SPAN + 0.5) * S, (0.5 - y / SPAN) * S),
  );
  g.closePath();
}
export function drawArt(g, S, d) {
  g.fillStyle = d.a;
  g.fillRect(0, 0, S, S);
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(30,10,10,.28)';
  g.lineWidth = S / 110;
  const poly = (pts, color) => {
    g.fillStyle = color;
    tracePath(g, S, pts);
    g.fill();
    g.stroke();
  };
  const disc = (x, y, r, color) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc((x / SPAN + 0.5) * S, (0.5 - y / SPAN) * S, (r / SPAN) * S, 0, 7);
    g.fill();
    g.stroke();
  };
  ART[d.art].draw(poly, d, disc);
}

export function shuffle(d) {
  const pick = (a) => a[Math.floor(Math.random() * a.length)],
    c = [...PAPER].sort(() => Math.random() - 0.5);
  return {
    ...d,
    model: pick(Object.keys(MODELS)),
    art: pick(Object.keys(ART)),
    a: c[0],
    b: c[1],
    c: c[2],
    tail: pick(['short', 'medium', 'long']),
    tails: [c[0], c[1], pick([c[2], c[3]])],
  };
}
