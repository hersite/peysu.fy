// Género de una canción, sin DOM ni red. Archive.org lo trae en unas; en otras se
// deduce por las etiquetas o el artista. Siempre se puede corregir a mano.
export const GENRES = {
  urbano: 'Reggaetón y urbano', latino: 'Urbano latino', hiphop: 'Hip hop', pop: 'Pop', rock: 'Rock', cumbia: 'Cumbia', tropical: 'Salsa y merengue',
  electronica: 'Electrónica', jazz: 'Jazz y blues', balada: 'Balada', clasica: 'Clásica', otro: 'Otro',
};
export const artistKey = name => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
// "Ana, Luis feat. Eva" son tres artistas; "Tyler, The Creator", uno.
export const splitArtists = value =>
  value.split(/\s*[,;](?!\s*the\b)\s*|\s+(?:feat|ft)\.?\s+/i).map(name => name.trim()).filter(Boolean);

// De lo más concreto a lo más general: «Latin Pop, Reggaeton» es urbano.
const RULES = [
  ['cumbia', /cumbia|chicha/], ['tropical', /salsa|merengue|bachata|timba|guaracha|\bson cubano|vallenato/],
  ['latino', /urbano latino|latin urban|urban latin/], ['urbano', /regg?a?eton|urban|dembow|perreo|latin trap|trap latino/], ['hiphop', /hip.?hop|\brap\b|\btrap\b|\bdrill\b/],
  ['electronica', /electro|techno|house|\bedm\b|trance|dubstep|drum.?(?:and|n|&).?bass|ambient|netlabel|synth/],
  ['jazz', /jazz|blues|\bsoul\b|bossa|swing/], ['clasica', /classical|clasica|orchestr|symphon|opera\b/],
  ['balada', /balad|bolero|romantic/], ['rock', /rock|punk|metal|grunge|\bindie\b|alternative/], ['pop', /\bpop\b/],
];
export const classify = text => {
  const plain = artistKey(String(text ?? ''));
  return RULES.find(([, rule]) => rule.test(plain))?.[0] ?? '';
};

const ARTISTS = {
  urbano: 'alvaro diaz|bad bunny|jay wheeler|omar courtz|tainy|quevedo|danny ocean|rauw alejandro|01 angel & khriz|angel & khriz|jhayco|myke towers|wisin|wisin & yandel|yandel|daddy yankee|don omar|karol g|feid|ozuna|anuel aa|arcangel|young miko|mora',
  pop: '5 seconds of summer|5sos|olivia rodrigo|rbd|chappell roan|calum hood|rawayana|taylor swift|dua lipa|shakira|sabrina carpenter|billie eilish',
  rock: 'arctic monkeys|memphis la blusera|bleachers|soda stereo|the strokes|mana', hiphop: 'tyler, the creator|kendrick lamar|drake|kanye west|travis scott|canserbero',
  cumbia: 'grupo 5|agua marina|armonia 10', tropical: 'willie colon|eddy herrera|barbarito y su orquesta mayimbe|hector lavoe|ruben blades|marc anthony|juan luis guerra|romeo santos',
};
const BY_ARTIST = new Map(Object.entries(ARTISTS).flatMap(([genre, names]) => names.split('|').map(name => [name, genre])));

export const mainArtist = track => splitArtists(track.artist ?? '')[0] ?? '';
export function genreOf(track, manual = {}) {
  if (Object.hasOwn(GENRES, track.pinned ?? '')) return track.pinned; // elegido para esta canción
  const key = artistKey(mainArtist(track));
  return (Object.hasOwn(manual, key) && Object.hasOwn(GENRES, manual[key]) && manual[key]) || BY_ARTIST.get(key) || track.genre || classify(track.title) || 'otro';
}
