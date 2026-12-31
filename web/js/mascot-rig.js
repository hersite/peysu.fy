import { DANCES } from './mascot-dances.js';
import { BACK, BANDS, BODY, clothes, EYEWEAR, FACE, HATS, HELD, neckwear, WORLD } from './mascot-props.js';

// Esqueleto: coloca torso, cabeza, brazos con codo, piernas con rodilla y pies según una
// postura de mascot-dances.js. Cada personaje aporta sus medidas y dibujos (def).
const group = (name, table) => Object.entries(table).map(([key, body]) => `<g class="${name} ${name}-${key}">${body}</g>`).join('');
const limb = cls => `<g class="${cls}"><path class="limb-edge"/><path class="limb"/></g>`;
let serial = 0;

export function rigMarkup(def) {
  const id = `torso-${++serial}`, [top, bottom] = [def.at.top[1], def.collar], place = (x, y, size) => `transform="translate(${x} ${y}) scale(${size})"`;
  const arm = side => `${limb(`arm arm-${side}`)}<g class="hand hand-${side}"><g class="held-box">${group('held', HELD)}</g>${def.hand ?? ''}</g>`;
  return `<ellipse class="shadow" cx="50" cy="88.500" rx="24" ry="3"/>${group('back', BACK)}
  <g class="root">${limb('shin shin-l')}${limb('shin shin-r')}<g class="foot-l">${def.foot}</g><g class="foot-r"><g transform="scale(-1 1)">${def.foot}</g></g>
    <g class="torso">${def.tail ?? ''}<clipPath id="${id}"><path d="${def.silhouette}"/></clipPath>${def.body}
      <g clip-path="url(#${id})">${group('wear', clothes(bottom))}</g><path class="outline ${def.outline}" d="${def.silhouette}"/>
      ${def.over ?? ''}${group('neck', neckwear(bottom))}
      <g class="head">${def.head}<ellipse class="sing" cx="50" cy="${def.at.mouth[1]}" rx="4.200" ry="4.600"/>${def.lip ?? ''}
        <g ${place(50, def.at.eyes[1], def.glasses ?? 1)}>${group('eyewear', EYEWEAR)}</g><g ${place(50, (top + def.at.eyes[1]) / 2 - 1, def.glasses ?? 1)}>${group('brow', BANDS)}</g>
        <g ${place(50, top + 3, def.hat ?? 1)}>${group('hats', HATS)}</g>${def.season ?? ''}
        <g ${place(50, def.at.mouth[1], def.horn ?? 1.100)}>${group('face-prop', FACE)}</g></g>
      <g ${place(50, def.at.belly[1], def.instrument ?? 1.150)}>${group('body-prop', BODY)}</g></g>
    </g>
  ${group('world', WORLD)}<g class="root front">${def.stand ?? ''}<g class="stand"><path class="leg-steel" d="M50 90V${def.at.mouth[1] + 9}M38 90h24"/><g transform="translate(50 ${def.at.mouth[1] + 9})">${HELD.mic}</g></g>${arm('l')}${arm('r')}</g>`;
}

const point = ([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`;
// Codo o rodilla: a media distancia y hacia el lado natural; al estirarse, desaparece.
export function joint(from, to, length, [px, py]) {
  const dx = to[0] - from[0], dy = to[1] - from[1], far = Math.hypot(dx, dy) || .001, reach = Math.min(far, length * 2);
  const end = [from[0] + dx / far * reach, from[1] + dy / far * reach], height = Math.sqrt(Math.max(0, length ** 2 - (reach / 2) ** 2));
  const nx = -dy / far, ny = dx / far, side = Math.max(-1, Math.min(1, (nx * px + ny * py) * 2.5));
  return { end, bend: [(from[0] + end[0]) / 2 + nx * height * side, (from[1] + end[1]) / 2 + ny * height * side] };
}

export class Rig {
  constructor(svg, def) {
    Object.assign(this, { svg, def });
    const one = selector => svg.querySelector(selector);
    this.parts = { roots: [...svg.querySelectorAll('.root')], torso: one('.torso'), head: one('.head'), mouth: one('.sing'), shadow: one('.shadow'), lip: one('.lip') };
    for (const side of ['l', 'r']) Object.assign(this.parts, {
      [`arm${side}`]: svg.querySelectorAll(`.arm-${side} path`), [`shin${side}`]: svg.querySelectorAll(`.shin-${side} path`),
      [`hand${side}`]: one(`.hand-${side}`), [`held${side}`]: one(`.hand-${side} .held-box`), [`foot${side}`]: one(`.foot-${side}`),
    });
  }

  // Muestra lo que pide el baile y la ropa elegida.
  dress(name, wear = '') {
    const { hold = {}, body, face, world, back } = DANCES[name] ?? {}, { svg } = this;
    svg.dataset.wear = wear;
    svg.dataset.prop = [body && `body-${body}`, face && `face-${face}`, world && (world === 'stand' ? 'stand' : `world-${world}`), back && `back-${back}`].filter(Boolean).join(' ');
    for (const side of ['l', 'r']) this.parts[`hand${side}`].dataset.hold = hold[side] ?? '';
  }

  pose(p) {
    const { parts, def } = this, { hip, leg, arm, shoulder } = def, set = (node, value) => node.setAttribute('transform', value);
    // Un giro completo se ve de canto a la mitad; nunca desaparece del todo.
    const turn = Math.cos(p.spin * Math.PI * 2), wide = Math.sign(turn || 1) * Math.max(.16, Math.abs(turn));
    for (const root of parts.roots) set(root, `translate(${(50 + p.x).toFixed(2)} ${(50 - p.j).toFixed(2)}) rotate(${p.rot.toFixed(2)}) scale(${wide.toFixed(3)} 1) translate(-50 -50)`);
    const lean = p.lean * Math.PI / 180, thin = 1 / Math.sqrt(p.sq), pivot = [50 + p.b, hip[1] + p.y];
    const toRoot = ([x, y]) => {
      const u = (x - 50) * thin, v = (y - hip[1]) * p.sq;
      return [pivot[0] + u * Math.cos(lean) - v * Math.sin(lean), pivot[1] + u * Math.sin(lean) + v * Math.cos(lean)];
    };
    set(parts.torso, `translate(${point(pivot)}) rotate(${p.lean.toFixed(2)}) scale(${thin.toFixed(3)} ${p.sq.toFixed(3)}) translate(-50 ${-hip[1]})`);
    const neck = def.neck ?? def.collar, soft = def.headTurn ?? 1;
    set(parts.head, `rotate(${(p.hr * soft).toFixed(2)} 50 ${neck})`);
    parts.mouth.setAttribute('ry', (4.8 * p.m).toFixed(2));
    parts.mouth.setAttribute('cy', (def.at.mouth[1] + 2.5 * p.m).toFixed(2));
    parts.mouth.style.opacity = p.m > .06 ? 1 : 0;
    if (parts.lip) set(parts.lip, `translate(0 ${(3.5 * p.m).toFixed(2)})`);
    for (const [side, sign, hand, foot, angle] of [['l', -1, p.lh, p.lf, p.la], ['r', 1, p.rh, p.rf, p.ra]]) {
      const from = toRoot([50 + sign * shoulder[0], shoulder[1]]), target = toRoot(hand), { end, bend } = joint(from, target, arm, [sign, .55]);
      const d = `M${point(from)}L${point(bend)}L${point(end)}`;
      for (const path of parts[`arm${side}`]) path.setAttribute('d', d);
      set(parts[`hand${side}`], `translate(${point(end)})`);
      set(parts[`held${side}`], `rotate(${angle.toFixed(1)})`);
      const hipAt = [50 + sign * hip[0] + p.b, hip[1] + p.y + 2], ground = [50 + sign * (def.stance + foot[0]), 85.5 - foot[1]], knee = joint(hipAt, ground, leg, [sign, -.25]);
      const line = `M${point(hipAt)}L${point(knee.bend)}L${point(knee.end)}`;
      for (const path of parts[`shin${side}`]) path.setAttribute('d', line);
      set(parts[`foot${side}`], `translate(${point(knee.end)}) rotate(${(sign * foot[2]).toFixed(1)})`);
    }
    parts.shadow.setAttribute('cx', (50 + p.x).toFixed(1));
    parts.shadow.setAttribute('rx', Math.max(8, 24 - Math.max(0, p.j) * .8).toFixed(1));
  }
}
