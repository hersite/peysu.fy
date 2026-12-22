// Ilustraciones de las mascotas. Para cambiar un dibujo basta con editar este archivo:
// cada mascota ofrece face (avatar), stage (junto al volumen), rider (barra) y goal (meta).
// stage necesita los grupos .asleep y .awake; .finale es opcional y sale al máximo volumen.

/* ---------- Vini: marcianito con audífonos y un disco en la panza ---------- */
const EYES = '<g class="eyes"><circle class="white" cx="40" cy="42" r="8"/><circle class="white" cx="60" cy="42" r="8"/><circle class="pupil" cx="42" cy="43" r="3.600"/><circle class="pupil" cx="62" cy="43" r="3.600"/></g>';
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

const viniFace = () => svg('face', '14 -2 72 62', ANTENNA + BODY + EYES + SMILE + PHONES);

// Todos los estados van dibujados; data-mood decide cuál se ve.
const vini = () => svg('vini', '0 0 100 92', `
  <g class="asleep"><g class="breath"><path class="stem" d="M50 53c-6-9-16-8-20-3"/><circle class="star" cx="29" cy="51" r="3.500"/>
    <path class="skin" d="M10 88c-2-22 18-36 40-36s42 14 40 36z"/><path class="mouth" d="M33 70c3 3 8 3 11 0M56 70c3 3 8 3 11 0"/><ellipse class="pupil" cx="50" cy="78" rx="2.500" ry="3"/></g>
    <g class="zzz"><text x="66" y="42">z</text><text x="76" y="31">z</text><text x="86" y="20">z</text></g></g>
  <g class="awake">
    <g class="saucer"><path class="beam" d="M34 86h32l10 12H24z"/><ellipse class="vinyl" cx="50" cy="83" rx="42" ry="8"/><ellipse class="groove" cx="50" cy="82" rx="31" ry="5"/></g>
    <ellipse class="skin foot left" cx="38" cy="84" rx="10" ry="5"/><ellipse class="skin foot right" cx="62" cy="84" rx="10" ry="5"/>
    <g class="body"><path class="arm arm-l" d="M25 60c-9 0-14-5-16-12"/><path class="arm arm-r" d="M75 60c9 0 14-5 16-12"/>${ANTENNA}${BODY}${RECORD}${EYES}${SMILE}${PHONES}</g>
  </g>`);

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
  <circle class="bean" cx="42.500" cy="21" r="2.600"/><circle class="bean" cx="57.500" cy="21" r="2.600"/><circle class="glint" cx="43.400" cy="20" r=".9"/><circle class="glint" cx="58.400" cy="20" r=".9"/>
  <path class="tongue" d="M47 35h6v4a3 3 0 0 1-6 0z"/><path class="bean" d="M46 27.500h8c0 3-2 4.500-4 4.500s-4-1.500-4-4.500z"/><path class="grin" d="M44 34c2 2.500 5 2 6 0 1 2 4 2.500 6 0"/>`;

const wafleFace = () => svg('face wafle', '15 4 70 52', DOG_HEAD);

const wafle = () => svg('wafle', '0 0 100 92', `
  <g class="asleep"><g class="breath"><path class="tail" d="M88 74c6-2 8-7 7-12"/><rect class="coat" x="22" y="62" width="68" height="25" rx="12.500"/>
      <path class="waffle" d="M52 63v23M63 63v23M74 63v23M46 74h40"/><path class="knit" d="M40 63c4 7 4 16 0 23"/>
      <ellipse class="coat" cx="25" cy="72" rx="18" ry="14"/><ellipse class="cream" cx="13" cy="78" rx="10" ry="7"/><ellipse class="bean" cx="6" cy="75" rx="3" ry="2.500"/><path class="grin" d="M17 69c2 2 5 2 7 0"/>
      <path class="cocoa" d="M31 62c7 1 9 9 6 14 3 5-1 11-6 10-6-1-6-8-6-13 0-6 1-12 6-11z"/></g>
    <g class="zzz"><text x="20" y="50">z</text><text x="30" y="37">z</text><text x="42" y="24">z</text></g></g>
  <g class="awake"><ellipse class="coat foot left" cx="40" cy="86" rx="9" ry="4.500"/><ellipse class="coat foot right" cx="60" cy="86" rx="9" ry="4.500"/>
    <g class="body"><path class="tail wag" d="M62 78c10 1 16-4 17-12"/><path class="coat" d="M37 42h26c3 14 4 28 2 38-2 6-28 6-30 0-2-10-1-24 2-38z"/><path class="cream" d="M43 50h14c2 12 2 22 0 29-3 3-11 3-14 0-2-7-2-17 0-29z"/><path class="waffle" d="M44 59h12M43 68h14M50 51v29"/>
      <path class="arm arm-l" d="M38 55c-7 1-12-2-15-8"/><path class="arm arm-r" d="M62 55c7 1 12-2 15-8"/><g class="head">${DOG_HEAD}</g><path class="knit" d="M37 43c8 5 18 5 26 0M58 46l4 12"/></g></g>
  <g class="finale"><g class="roll"><circle class="coat" cx="50" cy="48" r="38"/><path class="waffle" d="M50 14a34 34 0 1 0 34 34M50 20a28 28 0 1 1-28 28"/><path class="tail" d="M80 24c6-3 9-8 8-13"/></g><g transform="translate(16 27) scale(.68)">${DOG_HEAD}</g></g>`);

// Su cuerpo se alarga con la canción: --p va de 0 a 1.
const wafleWalker = () => svg('rider walker', '0 0 60 40', `
  <g class="rear"><path class="tail wag" d="M8 21C2 20 0 15 1 10"/><path class="leg a" d="M10 28v9"/><path class="leg b" d="M15 28v9"/></g>
  <rect class="coat long" x="6" y="17" width="34" height="14" rx="6"/><path class="leg b" d="M33 28v9"/><path class="leg a" d="M38 28v9"/>
  <path class="knit" d="M36 15c4 5 5 10 3 16"/><ellipse class="coat" cx="42" cy="14" rx="9" ry="8"/><path class="coat" d="M46 9c7 1 12 4 12 8s-7 5-13 4z"/><ellipse class="bean" cx="57" cy="15" rx="2.700" ry="2.300"/><circle class="bean" cx="46" cy="11.500" r="1.600"/>
  <path class="cocoa flop" d="M38 8c-6 0-8 6-6 10-3 4-1 9 3 8 5-1 4-6 6-10 1-4 1-8-3-8z"/>`);

const bone = () => svg('goal', '0 0 40 26', '<path class="cream" d="M11 9h18c-1-5 6-7 7-2 5 1 4 8-1 8 1 5-6 7-8 2H13c-2 5-9 3-8-2-5 0-6-7-1-8 1-5 8-3 7 2z"/>');

export const AVATARS = {
  wafle: { name: 'Wafle', face: wafleFace, stage: wafle, rider: wafleWalker, goal: bone },
  vini: { name: 'Vini', face: viniFace, stage: vini, rider: saucer, goal: planet },
};
// Mascota de cada perfil.
export const MASCOT_OF = { hesu: 'wafle', pey: 'vini' };
