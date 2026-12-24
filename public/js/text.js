// Ekranların ortak metin ve skor biçimleri.
import { HOLES } from '../shared/course.js';
import { isContest, bestOf } from '../shared/modes.js';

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

// --- Sıralama: golfte par farkı, yarışmada en iyi vuruş ---

// Yarışma mesafesi; sıralama ondalığa baktığı için hep bir basamak gösterilir.
export const tryText = (v) => (v === null ? '–' : `${v.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m`);

// Küçük olan önde. Geçerli vuruşu olmayan en sonda kalır.
export function rankKey({ mode }, p) {
  if (!isContest(mode)) return totalRel(p.scores);
  const best = bestOf(mode, p.tries);
  return best === null ? Infinity : mode === 'drive' ? -best : best;
}
export const ranked = (state) => state.players.map((p) => [rankKey(state, p), p]).sort((a, b) => (a[0] === b[0] ? 0 : a[0] - b[0])).map((r) => r[1]);
export function winners(state) {
  const best = Math.min(...state.players.map((p) => rankKey(state, p)));
  return best === Infinity ? [] : state.players.filter((p) => rankKey(state, p) === best);
}
export const scoreText = ({ mode }, p) => (isContest(mode) ? tryText(bestOf(mode, p.tries)) : relText(totalRel(p.scores)));
export const scoreClass = ({ mode }, p) => (isContest(mode) ? '' : relClass(totalRel(p.scores)));
