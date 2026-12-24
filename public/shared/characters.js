// Seçilebilen karakterler. Görünüşleri js/watch/golfer.js içinde, portreleri img/ altındadır.
export const CHARACTERS = [
  { id: 'klasik', name: 'Klasik' },
  { id: 'usta', name: 'Usta' },
  { id: 'sampiyon', name: 'Şampiyon' },
  { id: 'korsan', name: 'Korsan' },
  { id: 'robot', name: 'Robot' },
  { id: 'astronot', name: 'Astronot' },
  { id: 'tilki', name: 'Tilki' },
  { id: 'panda', name: 'Panda' },
];
export const characterId = (id) => (CHARACTERS.some((c) => c.id === id) ? id : CHARACTERS[0].id);
