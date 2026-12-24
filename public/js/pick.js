// Oyun türü ve delik sayısı düğmeleri. Büyük ekran ve telefon ortak kullanır.
import { HOLES, ROUND_SIZES } from '../shared/course.js';
import { MODES, TRIES, isContest } from '../shared/modes.js';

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

function options(label, items, pick) {
  const box = document.createElement('div');
  box.className = 'opts';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', label);
  const buttons = items.map(([value, text]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.onclick = () => pick(value);
    return b;
  });
  box.append(...buttons);
  return { box, paint: (value) => buttons.forEach((b, i) => b.setAttribute('aria-pressed', items[i][0] === value)) };
}

// Dönen işlev sıradaki oyunu ({mode, size, holes}) gösterir; yoksa seçici gizlenir.
export function gamePicker(box, send) {
  const mode = options('Oyun türü', Object.entries(MODES).map(([id, m]) => [id, m.name]), (v) => send({ t: 'setup', mode: v }));
  const size = options('Delik sayısı', ROUND_SIZES.map((n) => [n, `${n} delik`]), (n) => send({ t: 'setup', n }));
  const note = document.createElement('p');
  box.className = 'pick';
  box.replaceChildren(mode.box, size.box, note);
  return (next) => {
    box.hidden = !next;
    if (!next) return;
    const contest = isContest(next.mode);
    mode.paint(next.mode);
    size.paint(next.size);
    size.box.hidden = contest;
    note.textContent = contest
      ? `${TRIES} hak, en iyisi sayılır · ${next.holes[0] + 1}. delik, ${HOLES[next.holes[0]].name}` : roundText(next.holes);
  };
}
