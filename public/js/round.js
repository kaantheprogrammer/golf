// Oyunun kaç delik süreceğini seçen düğmeler. Büyük ekran ve telefon ortak kullanır.
import { HOLES, ROUND_SIZES } from '../shared/course.js';

// [6,7,8,0,1,2] → "7–9 ve 1–3. delikler · Par 24"
export function roundText(holes) {
  const runs = [];
  for (const h of holes) {
    const last = runs.at(-1);
    if (last && h === last[1] + 1) last[1] = h; else runs.push([h, h]);
  }
  const par = holes.reduce((s, h) => s + HOLES[h].par, 0);
  return `${runs.map(([a, b]) => (a === b ? a + 1 : `${a + 1}–${b + 1}`)).join(' ve ')}. delikler · Par ${par}`;
}

// Dönen işlev, sıradaki oyunun deliklerini gösterir; liste yoksa seçici gizlenir.
export function roundPicker(box, pick) {
  const buttons = ROUND_SIZES.map((n) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `${n} delik`;
    b.onclick = () => pick(n);
    return b;
  });
  const note = document.createElement('p');
  box.className = 'round';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Delik sayısı');
  box.replaceChildren(...buttons, note);
  return (holes) => {
    box.hidden = !holes;
    if (!holes) return;
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', ROUND_SIZES[i] === holes.length));
    note.textContent = roundText(holes);
  };
}
