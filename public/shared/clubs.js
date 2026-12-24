// Sopa tanımları. Hız m/s, açı derece, geri dönüş (backspin) devir/dakika.
// Tüm değerler %100 güçteki vuruş içindir.
export const CLUBS = [
  { id: 'dr', name: 'Driver', short: 'DR', speed: 66, launch: 12.5, spin: 2700 },
  { id: '3w', name: '3 Wood', short: '3W', speed: 60, launch: 13.5, spin: 3500 },
  { id: '5i', name: '5 Demir', short: '5D', speed: 53, launch: 15.5, spin: 5000 },
  { id: '7i', name: '7 Demir', short: '7D', speed: 47.5, launch: 18.5, spin: 6600 },
  { id: '9i', name: '9 Demir', short: '9D', speed: 41.5, launch: 23.5, spin: 8000 },
  { id: 'pw', name: 'Pitching Wedge', short: 'PW', speed: 36, launch: 28, spin: 8800 },
  { id: 'sw', name: 'Sand Wedge', short: 'SW', speed: 29, launch: 35, spin: 9200 },
  { id: 'pt', name: 'Putter', short: 'PT', putter: true, maxRoll: 25 },
];

export const clubById = (id) => CLUBS.find((c) => c.id === id);

export const MAX_POWER = 1.12;

// Topun durduğu zeminin vuruş hızına etkisi.
export function lieFactor(club, surface) {
  if (club.putter) return 1;
  switch (surface) {
    case 'rough': return club.id === 'dr' || club.id === '3w' ? 0.76 : 0.88;
    case 'sand': return club.id === 'sw' ? 0.85 : club.id === 'dr' || club.id === '3w' ? 0.45 : 0.66;
    case 'fairway':
    case 'fringe': return club.id === 'dr' ? 0.92 : 1;
    default: return 1;
  }
}
