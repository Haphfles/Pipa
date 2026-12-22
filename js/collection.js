// Pipas the player owns, and cuts saved up for the next one
import { clean, shuffle } from './design.js';

export const PRICE = 5,
  MAX = 12;
const KEY = 'pipa-collection';
const read = (s) => {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
};

export class Collection {
  constructor(store) {
    this.store = store;
    const d = read(store.get(KEY)),
      list = Array.isArray(d?.list) ? d.list.slice(0, MAX) : [];
    // older saves hold a single design
    this.list = (list.length ? list : [read(store.get('pipa-design'))]).map(clean);
    this.sel = Number.isInteger(d?.sel) && this.list[d.sel] ? d.sel : 0;
    this.cuts = Number.isInteger(d?.cuts) && d.cuts > 0 ? d.cuts : 0;
  }
  get current() {
    return this.list[this.sel];
  }
  set current(d) {
    this.list[this.sel] = d;
  }
  get full() {
    return this.list.length >= MAX;
  }
  // pipas that can be bought now
  get ready() {
    return Math.min(MAX - this.list.length, Math.floor(this.cuts / PRICE));
  }
  // cuts missing for the next pipa
  get missing() {
    return Math.max(0, PRICE - this.cuts);
  }
  save() {
    this.store.set(KEY, JSON.stringify({ list: this.list, sel: this.sel, cuts: this.cuts }));
  }
  // true when this cut pays for another pipa
  addCut() {
    const before = this.ready;
    this.cuts++;
    this.save();
    return this.ready > before;
  }
  buy() {
    if (!this.ready) return false;
    this.cuts -= PRICE;
    this.list.push(clean({ ...shuffle(clean(null)), size: 'm', ink: '' }));
    this.sel = this.list.length - 1;
    this.save();
    return true;
  }
}
