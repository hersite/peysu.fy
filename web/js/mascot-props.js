// Instrumentos, objetos y ropa de las mascotas: solo dibujos (texto SVG).
const heart = (x, y, size) => `<path class="heart-shape" transform="translate(${x} ${y}) scale(${size})" d="M0 6C-12-2-5-9 0-4 5-9 12-2 0 6z"/>`;
const flower = (x, y, color) => `<g fill="${color}"><circle cx="${x - 2}" cy="${y}" r="1.700"/><circle cx="${x + 2}" cy="${y}" r="1.700"/><circle cx="${x}" cy="${y - 2}" r="1.700"/><circle cx="${x}" cy="${y + 2}" r="1.700"/></g><circle cx="${x}" cy="${y}" r="1.200" fill="#ffe27a"/>`;

// En la mano: el origen es la palma y apuntan hacia arriba.
export const HELD = {
  mic: '<path class="dark" d="m-1.700 7-.7-11h4.800l-.7 11z"/><circle class="steel" cy="-7" r="4.300"/><path class="mesh" d="M-3.800-8.500h7.600M-4-6h8M-1.500-11v8M1.500-11v8"/><path class="gold-line" d="M-2.500-3.600h5"/>',
  cup: '<path class="cup-body" d="M-4.500-9h9L3 5h-6z"/><path class="cup-tea" d="M-4-5h8L3 5h-6z"/><circle class="dark" cx="-1.500" cy="2.500" r="1"/><circle class="dark" cx="1.300" cy="3" r="1"/><circle class="dark" cx="0" cy="0" r="1"/><path class="straw" d="M1-7 4-17"/>',
  hanky: '<g class="wave-cloth"><path class="cloth" d="M0 0c4-9 11-5 16-12 1 8-1 15-7 16C5 5 3 3 0 0z"/><path class="cloth-line" d="M3-2c4-4 8-3 11-7"/></g>',
  glow: '<path class="glow-halo" d="M0 4v-20"/><path class="glow-core" d="M0 4v-20"/>', stick: '<path class="wood-line" d="M0 4 0-15"/><circle class="wood-tip" cy="-15.500" r="1.500"/>',
  maraca: '<path class="wood-line thick" d="M0 5v-8"/><ellipse class="maraca-top" cy="-9.500" rx="5" ry="6.500"/><path class="maraca-stripe" d="M-4.800-10c3 2 6.600 2 9.600 0"/><circle cx="-1.500" cy="-13" r=".9" fill="#ffe27a"/><circle cx="2" cy="-6" r=".9" fill="#ffe27a"/>',
  guiro: '<g transform="rotate(68)"><rect class="guiro-body" x="-4" y="-15" width="8" height="25" rx="4"/><path class="guiro-lines" d="M-3-11h6M-3-8h6M-3-5h6M-3-2h6M-3 1h6M-3 4h6"/></g>',
  boombox: '<g transform="translate(-3 -8)"><path class="handle" d="M-8-9v-4h17v4"/><rect class="boom" x="-14" y="-9" width="28" height="17" rx="2.500"/><circle class="speaker beat" cx="-7.500" cy="0" r="5"/><circle class="speaker beat" cx="7.500" cy="0" r="5"/><rect x="-3" y="-7" width="6" height="3.500" rx="1" fill="#ffd76b"/></g>',
  cane: '<path class="cane-edge" d="M0 3v-28"/><path class="cane" d="M0 3v-28"/><path class="cane-tip" d="M0-20v-5"/><circle class="gold" cy="4" r="2.800"/>', rose: '<path class="stem-green" d="M0 6v-13"/><path class="leaf" d="M0 0c4-4 7-2 7-2-1 3-4 4-7 2z"/><path class="petal" d="M-5-10c0-6 10-6 10 0 0 4-3 6-5 6s-5-2-5-6z"/><path class="petal-line" d="M-2.500-11c1 3 4 3 5-.5"/>',
  baton: '<path class="baton" d="M0 3 0-17"/><circle cy="3" r="1.800" fill="#7a4a22"/>', bow: '<path class="wood-line" d="M0 8v-34"/><path class="hair" d="M1.800 7v-32"/>',
  horns: '<path class="horn" d="M-3-2v-6M3-2v-6"/>', envelope: `<g transform="translate(0 -8) scale(1.150)"><rect class="paper" x="-12" y="-8" width="24" height="16" rx="2"/><path class="fold" d="m-11-6 11 8 11-8"/>${heart(0, 2, .5)}</g>`,
};
// Colgados del cuerpo: el origen es la barriga.
export const BODY = {
  guitar: `<g class="kind-electric"><path class="strap" d="M-10-14 6 3"/><path class="neck" d="M4-3 29-17.500"/><path class="fret" d="m12-9 2 3m2-5.500 2 3m2-5.500 2 3"/><path class="headstock" d="m28-20 7-2-2 6-4 1z"/><path class="flying-v" d="M8-7-15-7l7 8-6 11 22-13z"/><path class="pickup" d="m-3-4 2.500 5M1-5.500l2.500 5"/><circle class="gold" cx="-8" cy="6" r="1.300"/></g>`,
  accordion: '<g class="bellows"><path class="bellow" d="M-11-11h22v19h-22z"/><path class="bellow-line" d="M-8-11v19M-4.500-11v19M-1-11v19M2.500-11v19M6-11v19M9-11v19"/></g><rect class="acc-side acc-l" x="-17" y="-12" width="7" height="21" rx="2"/><rect class="acc-side acc-r" x="10" y="-12" width="7" height="21" rx="2"/><path class="keys acc-r" d="M12-9h4M12-6h4M12-3h4M12 0h4M12 3h4"/>',
  sax: '<path class="sax-edge" d="M4-21c-6 0-7 4-6 9l4 18c2 8 13 7 14-3l1-7"/><path class="sax" d="M4-21c-6 0-7 4-6 9l4 18c2 8 13 7 14-3l1-7"/><path class="bell" d="m11-6 12 2-4 5-7-1z"/><g fill="#fff3c4"><circle cx="-1" cy="-9" r="1.300"/><circle cx="0" cy="-5" r="1.300"/><circle cx="1" cy="-1" r="1.300"/></g>',
};
// En la cara: el origen es la boca.
export const FACE = {
  trumpet: '<path class="brass" d="M2 0h24"/><path class="bell" d="M22-2.500c5-1 8-4 9-6V9c-1-2-4-5-9-6z"/><path class="brass thin" d="M9 0v6h11V0M11-4v4M14.500-4v4M18-4v4"/>',
  violin: '<g transform="rotate(12) translate(-3 6)"><path class="neck thin" d="M-11 0h-17"/><path class="violin" d="M7-5c4 3 4 8 0 10-4 2-6-1-9 0-3 2-9 2-10-5 1-7 7-7 10-5 3 1 5-2 9 0z"/><path class="hair" d="M4 0h-30"/></g>',
};
// En el escenario, por delante o por detrás.
export const WORLD = {
  deck: '<rect class="table" x="4" y="69" width="92" height="22" rx="5"/><g class="record l"><ellipse class="vinyl" cx="28" cy="75" rx="17" ry="5.200"/><ellipse class="label" cx="28" cy="75" rx="5" ry="1.600"/></g><ellipse class="vinyl" cx="72" cy="75" rx="17" ry="5.200"/><ellipse class="label" cx="72" cy="75" rx="5" ry="1.600"/><g class="meters"><rect x="39" y="83" width="3" height="6"/><rect x="44" y="83" width="3" height="6"/><rect x="49" y="83" width="3" height="6"/><rect x="54" y="83" width="3" height="6"/><rect x="59" y="83" width="3" height="6"/></g>',
  drums: '<path class="leg-steel" d="M14 91V54M86 91V54"/><ellipse class="cymbal l" cx="14" cy="53" rx="12" ry="2.600"/><ellipse class="cymbal r" cx="86" cy="53" rx="12" ry="2.600"/><circle class="drum-side beat" cx="50" cy="80" r="13"/><circle class="drum-skin beat" cx="50" cy="80" r="10"/><path class="star" d="m50 73 2 4.500 5 .5-3.700 3.300 1 5-4.300-2.600-4.300 2.600 1-5L43 78l5-.5z"/><path class="drum-side" d="M25 65h18v9H25zM57 65h18v9H57z"/><ellipse class="drum-skin" cx="34" cy="65" rx="9" ry="2.800"/><ellipse class="drum-skin" cx="66" cy="65" rx="9" ry="2.800"/>',
  congas: '<path class="conga" d="M27 65h20c2 9 0 18-3 26H30c-3-8-5-17-3-26z"/><path class="conga two" d="M53 65h20c2 9 0 18-3 26H56c-3-8-5-17-3-26z"/><path class="conga-band" d="M26 72c7 2 15 2 22 0M52 72c7 2 15 2 22 0"/><ellipse class="drum-skin" cx="37" cy="65" rx="10" ry="3"/><ellipse class="drum-skin" cx="63" cy="65" rx="10" ry="3"/>',
  saucer: '<path class="beam" d="M34 84h32l10 14H24z"/><ellipse class="vinyl" cx="50" cy="81" rx="40" ry="8"/><ellipse class="groove" cx="50" cy="80" rx="29" ry="5"/>',
};
export const BACK = {
  ball: '<g class="ball"><path class="leg-steel" d="M84-12V-3"/><circle class="mirror" cx="84" cy="5" r="8.500"/><path class="mesh" d="M76 2h16M75.500 5.500h17M76.500 9h15M80-2.500v15M84-3.500v17M88-2.500v15"/></g><g class="spots"><circle cx="12" cy="18" r="3"/><circle cx="24" cy="4" r="2"/><circle cx="66" cy="-4" r="2.500"/><circle cx="94" cy="34" r="3"/><circle cx="5" cy="48" r="2"/></g>',
  lasers: '<g class="lasers"><path d="M50 92 6-8"/><path d="M50 92 34-12"/><path d="M50 92 66-12"/><path d="M50 92 94-8"/></g>',
  amp: '<rect class="amp" x="70" y="50" width="27" height="37" rx="2.500"/><rect class="amp-grill" x="73" y="61" width="21" height="23" rx="1.500"/><circle class="speaker beat" cx="83.500" cy="72.500" r="8"/><path class="gold-line" d="M74 55.500h12"/>',
};

/* ---------- Ropa ---------- */
// Se recorta con la silueta del torso; c es la altura del cuello.
export const clothes = c => {
  const sides = (cls, x) => `<path class="${cls}" d="M0 ${c - 6}h${x}l-2 60H0zM100 ${c - 6}h-${x}l2 60h${x - 2}z"/>`;
  return {
    jacket: `${sides('leather', 46)}<path class="lapel" d="M46 ${c - 3}H34l5 9-3 2 10 11zM54 ${c - 3}h12l-5 9 3 2-10 11z"/><path class="zip" d="m46 ${c + 17}-1 30M54 ${c + 17}l1 30M35 ${c + 17}l5 3M65 ${c + 17}l-5 3"/><g fill="#d9dce6"><circle cx="38" cy="${c}" r=".9"/><circle cx="41" cy="${c + 3}" r=".9"/><circle cx="62" cy="${c}" r=".9"/><circle cx="59" cy="${c + 3}" r=".9"/></g>`,
    hoodie: `<path class="hoodie" d="M0 ${c - 4}h100v60H0z"/><path class="hoodie-dark" d="M39 ${c + 16}h22l3 8H36zM30 ${c - 5}h40c-6 9-34 9-40 0z"/><path class="string" d="M46 ${c + 2}v8M54 ${c + 2}v7"/>`,
    sequins: `<path class="sequins" d="M0 ${c - 3}h100v60H0z"/><g class="sparkles">${[[36, 4], [44, 9], [53, 5], [62, 10], [39, 15], [49, 18], [59, 17], [66, 4], [45, 25], [56, 24]].map(([x, y]) => `<path d="M${x} ${c + y - 2}l.7 1.400 1.400.6-1.400.6-.7 1.400-.7-1.400-1.400-.6 1.400-.6z"/>`).join('')}</g>`,
    tropical: `<path class="tropical" d="M0 ${c - 3}h100v60H0z"/><path class="open-neck" d="M44 ${c - 5}h12l-6 12z"/>${flower(38, c + 9, '#fff')}${flower(61, c + 7, '#ff7eb6')}${flower(48, c + 18, '#fff')}${flower(64, c + 20, '#fff')}${flower(35, c + 22, '#ff7eb6')}`,
    folk: `<path class="folk" d="M0 ${c - 3}h100v60H0z"/><path class="folk-line" d="M42 ${c}v40M58 ${c}v40M50 ${c}v40"/><path class="kerchief" d="M33 ${c - 4}c10 7 24 7 34 0l-4 7-8 2-5 8-5-8-8-2z"/>`,
    tux: `${sides('tuxedo', 44)}<path class="shirt" d="M43 ${c - 5}h14l1 60H42z"/><path class="tux-lapel" d="M43 ${c - 4}h-8l2 11 7 9zM57 ${c - 4}h8l-2 11-7 9z"/><circle class="dark" cx="50" cy="${c + 10}" r=".9"/><circle class="dark" cx="50" cy="${c + 16}" r=".9"/>`,
  };
};
// Sobre el torso, sin recortar.
export const neckwear = c => ({
  chain: `<path class="chain" d="M39 ${c}c4 9 18 9 22 0"/><path class="gold" d="m50 ${c + 5} 3.500 3-3.500 5-3.500-5z"/>`, tux: `<path class="bow" d="m50 ${c}-7-3.500v7zM50 ${c}l7-3.500v7z"/><circle class="bow" cx="50" cy="${c}" r="1.700"/>`,
});
// Sombreros: el origen es la coronilla. Gafas y bandas: el centro de los ojos.
export const HATS = {
  cap: '<path class="cap-top" d="M-15 4C-15-11 15-11 15 4z"/><path class="cap-brim" d="M9 1c6-1 13 0 16 3-4 2-11 2-16 0z"/><path class="cap-line" d="M0-7.500V3"/><circle class="gold" cy="-7.500" r="1.300"/>', beanie: '<path class="beanie" d="M-15 3C-16-14 16-14 15 3z"/><path class="beanie-band" d="M-16 0c10-3 22-3 32 0v6c-10-3-22-3-32 0z"/><circle class="beanie-band" cy="-11" r="3"/>',
  straw: '<ellipse class="straw-hat" cy="2" rx="27" ry="5"/><path class="straw-hat" d="M-13 2c0-16 26-16 26 0-7 3-19 3-26 0z"/><path class="straw-band" d="M-13-1c8 3 18 3 26 0v3c-8 3-18 3-26 0z"/><path class="straw-zig" d="m-24 2 4-2 4 3m12 2 4-2 4 2m12-2 4-3 4 2"/>',
  fedora: '<ellipse class="felt" cy="2.500" rx="22" ry="4"/><path class="felt" d="M-13 2c-1-9 2-14 6-14 3 0 4 2 7 2s4-2 7-2c4 0 7 5 6 14z"/><path class="felt-band" d="M-13.300-1.500h26.600V2h-26.600z"/>',
};
export const EYEWEAR = {
  shades: '<path class="shade" d="M-16-4h13l-1 6c-1 4-10 4-11 0zM3-4h13l-1 6c-1 4-10 4-11 0z"/><path class="shade-line" d="M-19-3.500h38"/><path class="shade-glint" d="m-12-2-2 4M7-2 5 2"/>',
  visor: '<path class="visor" d="M-20-5c12-4 28-4 40 0l-2 9c-11 3-25 3-36 0z"/><path class="visor-line" d="M-17 0h34"/>',
};
// Bandas para la frente.
export const BANDS = { headband: '<path class="sweatband" d="M-18 0c11-4 25-4 36 0v5c-11-4-25-4-36 0z"/><path class="sweatband-line" d="M-18 2.500c11-4 25-4 36 0"/>', bandana: '<path class="bandana" d="M-19 0c12-5 26-5 38 0v6c-12-5-26-5-38 0z"/><path class="bandana" d="m18 2 9-2-4 5 5 5-11-4z"/><g fill="#fff"><circle cx="-10" cy="1" r="1"/><circle cy="-.5" r="1"/><circle cx="10" cy="1" r="1"/></g>' };
