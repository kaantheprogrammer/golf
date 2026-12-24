// Ekranların ortak metin ve skor biçimleri.
import { HOLES } from '../shared/course.js';

export const LIE_NAMES = {
  tee: 'Tee', fairway: 'Fairway', rough: 'Rough', green: 'Green', fringe: 'Green kenarı', sand: 'Kum',
};

export const pct = (p) => `%${Math.round(p * 100)}`;
export const metres = (d) => `${d < 10 ? d.toLocaleString('tr-TR', { maximumFractionDigits: 1 }) : Math.round(d)} m`;

export const relClass = (r) => (r < 0 ? 'under' : r > 0 ? 'over' : '');

// Par'a göre skor. named: tek delik için golf adı.
export function relText(r, named = false) {
  if (named) {
    const n = { '-3': 'Albatros!', '-2': 'Eagle!', '-1': 'Birdie!', 0: 'Par', 1: 'Bogey', 2: 'Double bogey' }[r];
    if (n) return n;
  }
  return r === 0 ? 'Par' : r > 0 ? `+${r}` : `−${-r}`;
}

// Oynanmış deliklerin toplam par farkı.
export const totalRel = (scores) => scores.reduce((s, v, i) => (v === null ? s : s + v - HOLES[i].par), 0);
export const totalStrokes = (scores) => scores.reduce((s, v) => s + (v || 0), 0);
