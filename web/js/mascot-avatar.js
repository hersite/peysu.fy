// Ilustraciones de las mascotas. Para cambiar un dibujo basta con editar este archivo:
// cada una ofrece face (avatar), stage (junto al volumen), rider (barra) y goal (meta).
// La que baila se arma con mascot-rig.js a partir de sus piezas y medidas.
import { Rig, rigMarkup } from './mascot-rig.js';

/* ---------- Comunes ---------- */
const hats = (x, y, size = 1) => `<g transform="translate(${x} ${y}) scale(${size})">
  <g class="hat santa"><path class="red" d="M-14 2C-11-13 4-19 17-9c-6 0-7 5-4 11z"/><rect class="snow" x="-16" y="-1" width="32" height="6.500" rx="3.200"/><circle class="snow" cx="17" cy="-8" r="3.800"/></g>
  <g class="hat night"><path class="cap-blue" d="M-14 2C-11-13 4-19 19-3c-5-3-8 0-6 5z"/><rect class="cap-band" x="-16" y="-1" width="32" height="5.500" rx="2.700"/><circle class="star" cx="19" cy="-2" r="3"/><circle class="star" cx="-3" cy="-6" r="1.400"/><circle class="star" cx="5" cy="-9" r="1.200"/></g></g>`;
const NOTE = 'M0 0v-11l8-2v10M0 0a2.600 2.200 0 1 1-.1-.5M8-3a2.600 2.200 0 1 1-.1-.5';
const EFFECTS = `<g class="fx notes"><path d="${NOTE}" transform="translate(82 30)"/><path d="${NOTE}" transform="translate(14 24) scale(.8)"/></g>
  <g class="fx hearts">${[[22, 26, 1], [78, 20, 1.2], [50, 8, .8]].map(([x, y, size]) => `<g transform="translate(${x} ${y}) scale(${size})"><path class="heart" d="M0 6C-12-2-5-9 0-4 5-9 12-2 0 6z"/></g>`).join('')}</g>
  <g class="fx dizzy"><path class="star" d="m30 6 1.500 3.200 3.500.4-2.600 2.400.7 3.500-3.100-1.700-3.100 1.700.7-3.500L25 9.600l3.500-.4z"/><path class="star" d="m70 6 1.500 3.200 3.500.4-2.600 2.400.7 3.500-3.100-1.700-3.100 1.700.7-3.500L65 9.600l3.500-.4z"/></g>`;
const zzz = (x, y) => `<g class="zzz"><text x="${x}" y="${y}">z</text><text x="${x + 10}" y="${y - 11}">z</text><text x="${x + 20}" y="${y - 22}">z</text></g>`;
/* ---------- Pantera DJ (Noche) ---------- */
const PANTHER_HEAD = `<circle class="fur" cx="35" cy="14" r="7"/><circle class="fur" cx="65" cy="14" r="7"/><circle class="inner" cx="35.500" cy="14.500" r="3.400"/><circle class="inner" cx="64.500" cy="14.500" r="3.400"/>
  <path class="fur" d="M50 10c14 0 21 8 21 18 0 11-9 18-21 18s-21-7-21-18c0-10 7-18 21-18z"/><path class="spot" d="M50 13v5M45 14l1 4M55 14l-1 4"/>
  <ellipse class="muzzle" cx="50" cy="37" rx="10" ry="6.800"/>
  <g class="eyes"><path class="iris" d="M36 27c2-5 9-5 11 0-2 4-9 4-11 0z"/><path class="iris" d="M53 27c2-5 9-5 11 0-2 4-9 4-11 0z"/><ellipse class="slit look" cx="41.500" cy="26.500" rx="1.700" ry="3"/><ellipse class="slit look" cx="58.500" cy="26.500" rx="1.700" ry="3"/></g>
  <path class="nose" d="M46.500 32.500h7l-3.500 3.600z"/><path class="grin" d="M50 36v1.500c-1.500 2.500-4.500 2.300-6 .8M50 37.500c1.500 2.500 4.500 2.300 6 .8"/><path class="fang" d="M45.800 39.600l1.200 2.600.9-2.400zM54.200 39.600 53 42.200l-.9-2.400z"/>
  <path class="whisk" d="M39 36l-9-1M39 39l-8 2M61 36l9-1M61 39l8 2"/>
  <path class="gold-band" d="M28 27C26-1 74-1 72 27"/><rect class="gold" x="23" y="21" width="9" height="15" rx="4.500"/><rect class="gold" x="68" y="21" width="9" height="15" rx="4.500"/>`;
const pantheraFace = () => svg('face pantera', '20 -1 60 52', PANTHER_HEAD);
const PANTERA = {
  shoulder: [11, 49], arm: 12, hip: [7, 69], leg: 9.500, stance: 10, collar: 45, hat: .95, outline: 'edge-panther',
  at: { mouth: [0, 40], chest: [0, 53], belly: [0, 61], ear: [23, 30], eyes: [8, 27], top: [0, 9] },
  silhouette: 'M39 43h22c5 9 7 20 4 28-2 5-28 5-30 0-3-8-1-19 4-28z', head: PANTHER_HEAD, season: hats(50, 8, .85),
  tail: '<g class="tail-swing"><path class="tail-edge" d="M62 68c15 3 26-3 22-17-2-6 3-9 7-7"/><path class="tail" d="M62 68c15 3 26-3 22-17-2-6 3-9 7-7"/></g>',
  body: '<path class="fur" d="M39 43h22c5 9 7 20 4 28-2 5-28 5-30 0-3-8-1-19 4-28z"/><ellipse class="muzzle" cx="50" cy="61" rx="9" ry="10"/>',
  hand: '<circle class="fur" r="4.700"/>', foot: '<ellipse class="fur" cx="-2.500" cy="1" rx="7.800" ry="4.200"/><path class="spot thin" d="M-7 1.500v2M-4 2v2.200"/>',
};
const pantera = () => stage('pantera', PANTERA, `<g class="asleep"><g class="breath"><path class="tail-edge" d="M84 80c12-2 13-14 5-17"/><path class="tail swish" d="M84 80c12-2 13-14 5-17"/><path class="fur" d="M20 88c-6-20 14-31 36-30 22 0 36 14 33 30z"/><path class="spot" d="M52 64l3 4M62 65l2 4M72 70l1 4"/>
    <g transform="translate(-19 42) scale(.92)"><circle class="fur" cx="35" cy="14" r="7"/><circle class="fur" cx="65" cy="14" r="7"/><path class="fur" d="M50 10c14 0 21 8 21 18 0 11-9 18-21 18s-21-7-21-18c0-10 7-18 21-18z"/><ellipse class="muzzle" cx="50" cy="37" rx="10" ry="6.800"/><path class="shut" d="M36 27c3 3 8 3 11 0M53 27c3 3 8 3 11 0"/><path class="nose" d="M46.500 32.500h7l-3.500 3.600z"/><path class="gold-band" d="M28 27C26-1 74-1 72 27"/><rect class="gold" x="23" y="21" width="9" height="15" rx="4.500"/><rect class="gold" x="68" y="21" width="9" height="15" rx="4.500"/></g></g>${zzz(54, 46)}</g>`);
const pantherRunner = () => svg('rider runner pantera', '0 0 66 40', `
  <g class="tail-swing"><path class="tail-edge" d="M14 20C6 20 7 9 1 9"/><path class="tail" d="M14 20C6 20 7 9 1 9"/></g><path class="paw a" d="M18 26v9"/><path class="paw b" d="M23 26v9"/><path class="fur" d="M12 19c4-6 28-6 34-1 2 6 0 11-4 11H17c-6 0-7-6-5-10z"/><path class="paw b" d="M37 26v9"/><path class="paw a" d="M42 26v9"/>
  <circle class="fur" cx="45" cy="6.500" r="3.400"/><path class="fur" d="M51 5c7 0 11 4 11 9 0 6-5 9-11 9s-11-3-11-9c0-5 4-9 11-9z"/><path class="iris" d="M52 13c1-3 5-3 6 0-1 2-5 2-6 0z"/><path class="nose" d="M59.500 15.500h4l-2 2.400z"/><path class="gold-band thin" d="M46 14C44 2 54 1 55 6"/><rect class="gold" x="43" y="11" width="5.500" height="8" rx="2.700"/>`);
const disc = () => svg('goal', '0 0 40 40', '<circle class="vinyl" cx="20" cy="20" r="16"/><circle class="groove" cx="20" cy="20" r="11"/><circle class="label" cx="20" cy="20" r="5.500"/><circle class="slit" cx="20" cy="20" r="1.300"/>');

/* ---------- Pingüino con bufanda (Copo) ---------- */
const PENGUIN_FACE = `<path class="tuft" d="M50 10c-3-5 0-9 4-9M51 10c0-4 3-6 6-5"/><path class="belly-white" d="M50 24c5-7 19-5 19 8 0 10-9 14-19 14s-19-4-19-14c0-13 14-15 19-8z"/>
  <g class="eyes"><ellipse class="bean" cx="41.500" cy="30" rx="3.400" ry="4"/><ellipse class="bean" cx="58.500" cy="30" rx="3.400" ry="4"/><circle class="glint look" cx="42.600" cy="28.500" r="1.300"/><circle class="glint look" cx="59.600" cy="28.500" r="1.300"/></g>
  <ellipse class="cheek" cx="35.500" cy="37" rx="3.200" ry="2"/><ellipse class="cheek" cx="64.500" cy="37" rx="3.200" ry="2"/>`;
const BEAK = '<g class="lip"><path class="beak beak-low" d="M45.500 36.500h9L50 42.500z"/></g><path class="beak" d="M43.500 34.500c4-3 9-3 13 0L50 41z"/>';
const PENGUIN_BODY = '<path class="coat-blue" d="M50 9c17 0 27 16 27 40 0 23-10 35-27 35S23 72 23 49C23 25 33 9 50 9z"/>';
const penguinFace = () => svg('face pinguino', '20 2 60 52', `${PENGUIN_BODY}${PENGUIN_FACE}${BEAK}<path class="scarf" d="M28 48c12 8 32 8 44 0"/>`);
const PINGUINO = {
  shoulder: [21, 51], arm: 13, hip: [8, 74], leg: 7, stance: 11, collar: 50, neck: 46, headTurn: .4, hat: 1.050, glasses: 1.050, instrument: 1.350, horn: 1.350, outline: 'edge-penguin',
  at: { mouth: [0, 38], chest: [0, 57], belly: [0, 63], ear: [22, 28], eyes: [8, 30], top: [0, 10] },
  silhouette: 'M50 9c17 0 26 15 26 36 0 21-9 32-26 32S24 66 24 45C24 24 33 9 50 9z', head: PENGUIN_FACE, lip: BEAK, season: hats(50, 11, .85),
  body: '<path class="coat-blue" d="M50 9c17 0 26 15 26 36 0 21-9 32-26 32S24 66 24 45C24 24 33 9 50 9z"/><ellipse class="belly-white" cx="50" cy="61" rx="17" ry="15"/>',
  over: '<g class="scarf-end"><path class="scarf" d="M63 51l6 15"/><path class="scarf-stripe" d="M63.500 60l7-2.600"/></g><path class="scarf" d="M28 46c12 8 32 8 44 0"/><path class="scarf-stripe" d="M37 46.500l-1.500 7M50 48.500v7M61 47.500l2 7"/>',
  foot: '<path class="web" d="M4 4H-10c-1-3 1-3 1-3s0-3 4-2c1-2 5-2 9-1z"/>',
};
const pinguino = () => stage('pinguino', PINGUINO, `<g class="asleep"><g class="breath"><path class="coat-blue" d="M14 88c-3-24 14-38 37-38s39 14 36 38z"/><path class="belly-white" d="M50 60c5-6 20-3 19 8 0 8-9 11-19 11s-19-3-19-11c-1-11 14-14 19-8z"/><path class="shut" d="M37 67c2 2.500 6 2.500 8 0M55 67c2 2.500 6 2.500 8 0"/><path class="beak" d="M44 71c4-2.500 8-2.500 12 0l-6 5z"/><path class="scarf" d="M20 84c18 6 42 6 60 0"/></g>${zzz(68, 46)}</g>`);
// Se desliza de panza hacia su pescado.
const penguinSlider = () => svg('rider slider pinguino', '0 0 66 36', `
  <path class="trail snowy" d="M9 33H1M7 28H3"/><path class="web" d="M6 21c-5-2-6 2-3 4-4 2-2 6 3 4z"/><path class="coat-blue" d="M6 25C8 13 26 9 42 10c12 0 20 5 20 12 0 8-10 11-26 11S6 32 6 25z"/><path class="belly-white" d="M12 30c10-4 26-3 34 0-6 3-28 4-34 0z"/><g class="flap"><path class="coat-blue" d="M32 18c-8-2-15 1-18 7 7 3 15 1 19-3z"/></g>
  <path class="belly-white" d="M50 12c7 0 11 4 11 8s-4 6-9 6-8-3-8-7 2-7 6-7z"/><circle class="bean" cx="53" cy="17" r="1.900"/><path class="beak" d="M60 18l6 3-6 2.500z"/><path class="scarf" d="M42 12c-3 6-3 12 0 19"/><g class="scarf-fly"><path class="scarf" d="M41 13 28 7"/></g>`);
const fish = () => svg('goal', '0 0 40 28', '<path class="scales" d="M4 14c6-10 20-11 27-2l7-6v16l-7-6c-7 9-21 8-27-2z"/><circle class="bean" cx="12" cy="12" r="1.700"/><path class="shine" d="M18 9c3 3 3 7 0 10"/>');

/* ---------- Vini: marcianito con audífonos y un disco en la panza ---------- */
const EYES = '<g class="eyes"><circle class="white" cx="40" cy="42" r="8"/><circle class="white" cx="60" cy="42" r="8"/><circle class="pupil look" cx="42" cy="43" r="3.600"/><circle class="pupil look" cx="62" cy="43" r="3.600"/></g>';
const PHONES = '<path class="band" d="M25 45C23 12 77 12 75 45"/><rect class="cup" x="17" y="37" width="11" height="19" rx="5"/><rect class="cup" x="72" y="37" width="11" height="19" rx="5"/>';
const ANTENNA = '<g class="antenna"><path class="stem" d="M50 21C50 14 54 11 57 9"/><path class="star" d="m59 0 2.300 4.900 5.300.7-3.900 3.700 1 5.300-4.700-2.600-4.700 2.600 1-5.300-3.900-3.700 5.300-.7z"/></g>';
const BODY = '<path class="skin" d="M50 21c19 0 28 19 28 38 0 17-12 23-28 23s-28-6-28-23c0-19 9-38 28-38z"/>';
const RECORD = '<g class="belly"><circle class="vinyl" cx="50" cy="66" r="12"/><circle class="groove" cx="50" cy="66" r="8.500"/><path class="shine" d="M43 59a10 10 0 0 1 5-3"/><circle class="label" cx="50" cy="66" r="4"/></g>';
const SMILE = '<path class="mouth" d="M45 50.500c2 3 8 3 10 0"/>';

const svg = (cls, box, body) => {
  const holder = document.createElement('template');
  holder.innerHTML = `<svg class="toon ${cls}" viewBox="${box}" aria-hidden="true">${body}</svg>`;
  return holder.content.firstChild;
};

// Durmiendo se ve un dibujo fijo; despierta, el esqueleto.
const stage = (name, def, asleep) => {
  const node = svg(name, '-4 -13 108 106', `${asleep}<g class="awake">${rigMarkup(def)}</g>${EFFECTS}`);
  node.rig = new Rig(node, def);
  return node;
};

const viniFace = () => svg('face', '14 -2 72 62', ANTENNA + BODY + EYES + SMILE + PHONES);

const VINI = {
  shoulder: [24, 57], arm: 13, hip: [9, 73], leg: 8, stance: 11, collar: 59, neck: 54, headTurn: .4, hat: 1.150, glasses: 1.200, instrument: 1.350, horn: 1.400, outline: 'edge-vini',
  at: { mouth: [0, 52], chest: [0, 60], belly: [0, 65], ear: [27, 45], eyes: [10, 42], top: [0, 21] },
  silhouette: 'M50 21c19 0 28 16 28 34 0 15-12 21-28 21s-28-6-28-21c0-18 9-34 28-34z', head: ANTENNA + EYES + SMILE + PHONES, season: hats(50, 17, .8),
  body: '<path class="skin" d="M50 21c19 0 28 16 28 34 0 15-12 21-28 21s-28-6-28-21c0-18 9-34 28-34z"/>' + `<g transform="translate(0 -1)">${RECORD}</g>`,
  hand: '<circle class="skin" r="4.300"/>', foot: '<ellipse class="skin" cx="-2" cy="1" rx="7.500" ry="4"/>',
};
const vini = () => stage('vini', VINI, `<g class="asleep"><g class="breath"><path class="stem" d="M50 53c-6-9-16-8-20-3"/><circle class="star" cx="29" cy="51" r="3.500"/>
    <path class="skin" d="M10 88c-2-22 18-36 40-36s42 14 40 36z"/><path class="mouth" d="M33 70c3 3 8 3 11 0M56 70c3 3 8 3 11 0"/><ellipse class="pupil" cx="50" cy="78" rx="2.500" ry="3"/></g>
    <g class="zzz"><text x="66" y="42">z</text><text x="76" y="31">z</text><text x="86" y="20">z</text></g></g>`);

// En la barra de progreso viaja en un disco volador hacia su planeta.
const saucer = () => svg('rider flyer', '0 0 72 50', `
  <path class="trail" d="M12 34H2M10 40H5M13 28H7"/><g transform="translate(14 0) scale(.5)">${ANTENNA}${BODY}${EYES}${SMILE}${PHONES}</g>
  <ellipse class="vinyl" cx="39" cy="38" rx="27" ry="8"/><ellipse class="groove" cx="39" cy="37" rx="19" ry="4.500"/><ellipse class="label" cx="39" cy="37" rx="7" ry="2"/>`);

const planet = () => svg('goal planet', '0 0 40 30', `
  <circle class="globe" cx="20" cy="15" r="10"/><circle class="crater" cx="16" cy="12" r="2"/><circle class="crater" cx="23" cy="18" r="2.500"/><path class="ring" d="M11 19C3 23 1 26 5 26c7 0 29-13 31-20 1-3-3-2-7 0"/>`);

/* ---------- Wafle: perro salchicha caramelo con bufanda turquesa ---------- */
const WAVY_EAR = '<path class="cocoa" d="M35 15c-9-3-15 5-12 12-5 5-4 10-1 13-3 6 1 11 6 10 7-1 6-9 8-15 2-7 3-14-1-20z"/>';
const DOG_HEAD = `<g class="ear-l">${WAVY_EAR}</g><g class="ear-r"><g transform="matrix(-1 0 0 1 100 0)">${WAVY_EAR}</g></g>
  <ellipse class="coat" cx="50" cy="25" rx="18" ry="15.500"/><ellipse class="cream" cx="50" cy="32" rx="10.500" ry="7.500"/>
  <g class="eyes"><circle class="bean" cx="42.500" cy="21" r="2.600"/><circle class="bean" cx="57.500" cy="21" r="2.600"/><circle class="glint look" cx="43.400" cy="20" r=".9"/><circle class="glint look" cx="58.400" cy="20" r=".9"/></g>
  <path class="tongue" d="M47 35h6v4a3 3 0 0 1-6 0z"/><path class="bean" d="M46 27.500h8c0 3-2 4.500-4 4.500s-4-1.500-4-4.500z"/><path class="grin" d="M44 34c2 2.500 5 2 6 0 1 2 4 2.500 6 0"/>`;

const wafleFace = () => svg('face wafle', '15 4 70 52', DOG_HEAD);

const WAFLE = {
  shoulder: [12, 51], arm: 11.500, hip: [7, 69], leg: 9.500, stance: 10, collar: 47, hat: .9, glasses: .85, outline: 'edge-dog',
  at: { mouth: [0, 36], chest: [0, 53], belly: [0, 61], ear: [18, 22], eyes: [7, 21], top: [0, 10] },
  silhouette: 'M37 42h26c3 12 4 22 2 29-2 5-28 5-30 0-2-7-1-17 2-29z', head: DOG_HEAD, season: hats(50, 10, .85),
  tail: '<path class="tail wag" d="M62 66c10 1 16-4 17-12"/>',
  body: '<path class="coat" d="M37 42h26c3 12 4 22 2 29-2 5-28 5-30 0-2-7-1-17 2-29z"/><path class="cream" d="M43 48h14c2 9 2 16 0 22-3 3-11 3-14 0-2-6-2-13 0-22z"/><path class="waffle" d="M44 56h12M43 63h14M50 49v22"/>',
  over: '<path class="knit" d="M37 43c8 5 18 5 26 0M58 46l4 12"/>', hand: '<circle class="coat" r="4.500"/>', foot: '<ellipse class="coat" cx="-2.500" cy="1" rx="7.500" ry="4"/>',
};
const wafle = () => stage('wafle', WAFLE, `<g class="asleep"><g class="breath"><path class="tail" d="M88 74c6-2 8-7 7-12"/><rect class="coat" x="22" y="62" width="68" height="25" rx="12.500"/>
      <path class="waffle" d="M52 63v23M63 63v23M74 63v23M46 74h40"/><path class="knit" d="M40 63c4 7 4 16 0 23"/>
      <ellipse class="coat" cx="25" cy="72" rx="18" ry="14"/><ellipse class="cream" cx="13" cy="78" rx="10" ry="7"/><ellipse class="bean" cx="6" cy="75" rx="3" ry="2.500"/><path class="grin" d="M17 69c2 2 5 2 7 0"/>
      <path class="cocoa" d="M31 62c7 1 9 9 6 14 3 5-1 11-6 10-6-1-6-8-6-13 0-6 1-12 6-11z"/></g>
    <g class="zzz"><text x="20" y="50">z</text><text x="30" y="37">z</text><text x="42" y="24">z</text></g></g>`);

// Su cuerpo se alarga con la canción: --p va de 0 a 1.
const wafleWalker = () => svg('rider walker', '0 0 60 40', `
  <g class="rear"><path class="tail wag" d="M8 21C2 20 0 15 1 10"/><path class="leg a" d="M10 28v9"/><path class="leg b" d="M15 28v9"/></g>
  <rect class="coat long" x="6" y="17" width="34" height="14" rx="6"/><path class="leg b" d="M33 28v9"/><path class="leg a" d="M38 28v9"/>
  <path class="knit" d="M36 15c4 5 5 10 3 16"/><ellipse class="coat" cx="42" cy="14" rx="9" ry="8"/><path class="coat" d="M46 9c7 1 12 4 12 8s-7 5-13 4z"/><ellipse class="bean" cx="57" cy="15" rx="2.700" ry="2.300"/><circle class="bean" cx="46" cy="11.500" r="1.600"/>
  <path class="cocoa flop" d="M38 8c-6 0-8 6-6 10-3 4-1 9 3 8 5-1 4-6 6-10 1-4 1-8-3-8z"/>`);

const bone = () => svg('goal', '0 0 40 26', '<path class="cream" d="M11 9h18c-1-5 6-7 7-2 5 1 4 8-1 8 1 5-6 7-8 2H13c-2 5-9 3-8-2-5 0-6-7-1-8 1-5 8-3 7 2z"/>');

export const AVATARS = {
  pantera: { name: 'Pantera DJ', face: pantheraFace, stage: pantera, rider: pantherRunner, goal: disc, moves: ['prowl', 'dj'] },
  pinguino: { name: 'Pingüino', face: penguinFace, stage: pinguino, rider: penguinSlider, goal: fish, moves: ['bellyslide', 'waddle'] },
  wafle: { name: 'Wafle', face: wafleFace, stage: wafle, rider: wafleWalker, goal: bone, moves: ['noodle'] },
  vini: { name: 'Vini', face: viniFace, stage: vini, rider: saucer, goal: planet, moves: ['float', 'moonwalk'] },
};
