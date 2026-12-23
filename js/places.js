// Where, and when, you fly
import { buildWorld } from './world.js';
import { buildSaoPaulo } from './saopaulo.js';

export const PLACES = {
  rio: {
    label: 'Rio',
    aria: 'A paper kite in the evening sky over a hillside town by the sea',
    build: buildWorld,
    sky: { sun: [0.3, 0.2, -0.93] },
    light: 0.85,
    film: 0,
    me: { num: true },
    wear: [
      ['#d9d4c8', '#7a1f1f', '#8a5a3c', '#b3202a'],
      ['#c22f35', '#1d1d22', '#5b3823', null],
      ['#2f7f6a', '#d6cdb8', '#a06f4c', null],
      ['#efe9dc', '#20406f', '#4a2d1c', '#1b4d8c'],
      ['#e07b26', '#2a2a2e', '#7b4f34', null],
      ['#3b69b5', '#c7b58e', '#6b432b', '#111111'],
    ],
  },
  sp: {
    label: 'São Paulo',
    aria: 'A paper kite in the smoggy evening sky over São Paulo in the 1980s',
    build: buildSaoPaulo,
    sky: { sun: [0.6, 0.25, -0.76], mie: 2.6, cover: 0.02, air: [1.08, 0.95, 0.88, 1.35] },
    light: 1.5,
    film: 1,
    me: { num: true, shirt: '#e9b51c', shorts: '#2a5fae' },
    wear: [
      ['#f1ead8', '#b3261e', '#8a5a3c', '#1f4f8f'],
      ['#2f7d52', '#e9e0cc', '#5b3823', null],
      ['#d9542b', '#28406e', '#c08a63', null],
      ['#1f4f8f', '#d9b13a', '#4a2d1c', '#c8322a'],
      ['#e2b63a', '#7a3a22', '#b07a52', null],
      ['#8f2f3c', '#cbbf9f', '#6b432b', null],
    ],
    names: ['Serginho', 'Cidinha', 'Edinho', 'Sandra', 'Toninho', 'Rosana', 'Wilsinho', 'Kátia', 'Betão', 'Marli'],
  },
};
