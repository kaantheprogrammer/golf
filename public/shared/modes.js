// Oyun türleri. Yarışmalarda herkesin TRIES hakkı vardır, hepsi tee'den vurulur
// ve en iyi vuruş sayılır. holes: sırayla kullanılan delikler.
export const TRIES = 3;
export const MODES = {
  stroke: { name: 'Golf' },
  drive: { name: 'En uzun vuruş', holes: [2, 7] },
  pin: { name: 'Bayrağa en yakın', holes: [0, 3, 6] },
};

export const isContest = (mode) => !!MODES[mode].holes;

// Vuruşun yarışma değeri (metre). Su ve saha dışı sayılmaz.
export function shotValue(mode, { result, total, left }) {
  if (result === 'water' || result === 'out') return null;
  return Math.round((mode === 'drive' ? total : left) * 10) / 10;
}

export const beats = (mode, a, b) => a !== null && (b === null || (mode === 'drive' ? a > b : a < b));
export const bestOf = (mode, tries) => tries.reduce((best, v) => (beats(mode, v, best) ? v : best), null);
