// Colores elegidos por cada perfil, sin DOM. A partir del fondo y del color de los
// botones calcula el resto, de modo que el texto siempre se pueda leer.
const BASE = { dark: '#100f0d', light: '#fbfaf8' }, ACCENT = '#f2a93b';
export const isColor = value => /^#[0-9a-f]{6}$/i.test(value ?? '');
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, part) => `#${rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * part).toString(16).padStart(2, '0')).join('')}`;
const light = hex => rgb(hex).map(v => v / 255).map(v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4))
  .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
// Acerca un color al del texto hasta que se lea sobre todos los fondos.
function readable(color, text, grounds) {
  for (let part = 0; part < 1; part += .08) {
    const tone = mix(color, text, part);
    if (grounds.every(ground => contrast(tone, ground) >= 4.5)) return tone;
  }
  return text;
}

// Sin colores propios devuelve null: valen los de la hoja de estilos.
export function palette({ bg, accent, theme = 'dark' }) {
  if (!isColor(bg) && !isColor(accent)) return null;
  const color = isColor(accent) ? accent : ACCENT, vars = { '--accent': color, '--on-accent': ['#1c1204', '#ffffff', '#000000'].find(ink => contrast(ink, color) >= 4.5) };
  const ground = isColor(bg) ? bg : BASE[theme] ?? BASE.dark;
  const scheme = contrast('#ffffff', ground) >= contrast('#000000', ground) ? 'dark' : 'light';
  const soft = scheme === 'dark' ? '#f4f0e9' : '#1d1a16', pure = scheme === 'dark' ? '#ffffff' : '#000000';
  const text = contrast(soft, ground) >= 9 ? soft : pure;
  // Con un fondo intermedio, las superficies se alejan del texto para no perder contraste.
  const toward = contrast(text, ground) >= 9 ? text : scheme === 'dark' ? '#000000' : '#ffffff';
  const [surface, raised, line] = [.045, .1, .16].map(part => mix(ground, toward, part)), grounds = [ground, surface, raised];
  if (isColor(bg)) Object.assign(vars, { '--bg': ground, '--surface': surface, '--raised': raised, '--line': line, '--text': text, '--muted': readable(mix(text, ground, .34), text, grounds) });
  vars['--accent-text'] = readable(color, text, grounds);
  return { scheme, vars };
}
export const VARS = ['--accent', '--on-accent', '--accent-text', '--bg', '--surface', '--raised', '--line', '--text', '--muted'];
