import { AVATARS } from './mascot-avatar.js';
import { blend, CALM, DANCES, GENRE_STYLE, sample } from './mascot-dances.js';

// volume de 0 a 100; idle, segundos sin música. Al pausar se queda quieta, bosteza y se duerme.
export function moodFor({ volume, isPlaying, idle = Infinity }) {
  if (!isPlaying) return idle < 7 ? 'pause' : idle < 10 ? 'yawn' : 'sleep';
  if (volume <= 0) return 'sleep';
  if (volume < 36) return 'calm';
  if (volume < 81) return 'dance';
  return volume < 100 ? 'wild' : 'fly';
}

const styleOf = genre => GENRE_STYLE[genre] ?? GENRE_STYLE.otro;

// Siguiente baile: no repite los últimos, y a ratos descansa para que no canse.
export function nextMove({ mood, genre, recent = [], own = [] }, random = Math.random) {
  const rest = { calm: .7, dance: .16, wild: .03 }[mood] ?? 0;
  const surprise = random() < .1; // de vez en cuando, un baile de otro género
  const list = random() < rest ? CALM : surprise ? GENRE_STYLE.otro.moves : [...styleOf(genre).moves, ...own];
  const options = list.filter(move => !recent.includes(move));
  return options[Math.floor(random() * options.length)];
}
// Dura varias vueltas completas de la coreografía, para que se aprecie entera.
export function lengthOf(move, beat) {
  const loop = DANCES[move].beats * beat;
  return loop * Math.max(1, Math.round(7 / loop));
}

// Gorro en Navidad y de dormir por la madrugada.
export const outfitOf = date => {
  const day = (date.getMonth() + 1) * 100 + date.getDate();
  return day >= 1210 || day <= 106 ? 'santa' : date.getHours() < 6 ? 'night' : '';
};

const SPEED = { calm: 1.3, wild: .9, fly: .8 };
const REACTIONS = { hop: 900, love: 1700, letter: 3600, five: 1300, wake: 1300, surprise: 700, giggle: 1100, dizzy: 2200, pet: 1500, fall: 1600 };

// Decide qué hace la mascota en cada momento; los dibujos están en mascot-avatar.js, las
// coreografías en mascot-dances.js y el esqueleto que las sigue en mascot-rig.js. Todos los escenarios hacen lo mismo a la vez.
export class MascotCompanion {
  constructor(...stages) {
    Object.assign(this, { stages, props: { volume: 0, progress: 0, isPlaying: false, genre: 'otro' }, stopped: -Infinity, clicks: [], recent: [], rigs: [], began: 0, wear: '' });
    for (const stage of stages) this.touch(stage);
    addEventListener('pointermove', event => this.watch(event), { passive: true });
    this.still = matchMedia('(prefers-reduced-motion: reduce)');
    this.changeClothes();
    this.cycle();
    setInterval(() => { if (!document.hidden) this.refresh(); }, 1000);
    requestAnimationFrame(now => this.draw(now));
  }

  // El muñequito de quien envía entra un momento a dejar la carta.
  deliver(from) {
    const [name, mate] = this.key.split('|');
    clearTimeout(this.visit);
    this.visit = 0;
    this.guest = true; // si dormía, se despierta para recibirla
    this.setAvatar(name, from);
    this.refresh();
    this.react('letter');
    this.visit = setTimeout(() => { this.visit = 0; this.guest = false; this.setAvatar(...(this.after ?? [name, mate])); this.after = null; this.refresh(); }, REACTIONS.letter);
  }

  setAvatar(name, mate = '') {
    if (this.visit) { this.after = [name, mate]; return false; }
    const key = `${name}|${mate}`;
    if (this.key === key) return false;
    this.key = key;
    this.avatar = AVATARS[name];
    for (const stage of this.stages) {
      stage.replaceChildren(this.avatar.stage(), ...(mate ? [AVATARS[mate].stage()] : []));
      stage.classList.toggle('duo', Boolean(mate));
    }
    this.rigs = this.stages.flatMap(stage => [...stage.children].map(node => node.rig));
    this.mate = mate;
    this.update();
    this.play(this.move);
    return true;
  }

  // Meta y caminante, para colocar dentro de una .line-box.
  trackNodes() { return [this.avatar.goal(), this.avatar.rider()]; }

  set(name, value) { for (const { dataset } of this.stages) if (dataset[name] !== value) dataset[name] = value; }

  // Acepta solo las props que cambian: { volume, progress, isPlaying, genre }.
  update(props = {}) {
    const before = this.props.isPlaying, genre = this.props.genre;
    Object.assign(this.props, props);
    if (before && !this.props.isPlaying) this.stopped = performance.now();
    this.refresh();
    if (genre !== this.props.genre) { this.recent = []; this.changeClothes(); this.cycle(); }
    const { progress, isPlaying } = this.props;
    for (const line of document.querySelectorAll('.line-box')) {
      line.style.setProperty('--p', Math.min(1, Math.max(0, progress / 100)));
      line.classList.toggle('near', isPlaying && progress > 90);
    }
  }

  refresh() {
    let mood = moodFor({ ...this.props, idle: (performance.now() - this.stopped) / 1000 });
    if (this.guest && mood === 'sleep') mood = 'calm';
    const last = this.mood;
    this.set('outfit', outfitOf(new Date()));
    if (mood === last) return;
    this.mood = mood;
    this.set('mood', mood);
    if (last === 'sleep' && this.props.isPlaying) this.react('wake');
    this.cycle();
  }

  // Ropa del género de la canción; cambia con cada una.
  changeClothes() {
    const { wear } = styleOf(this.props.genre), others = wear.filter(set => set !== this.wear);
    this.wear = others[Math.floor(Math.random() * others.length)] ?? wear[0];
    this.dress();
  }
  dress() { for (const rig of this.rigs) rig.dress(this.current, this.wear); }

  // Elige el siguiente baile cuando termina el actual.
  cycle() {
    clearTimeout(this.timer);
    const { mood, props: { genre } } = this, active = ['calm', 'dance', 'wild', 'fly'].includes(mood);
    this.beat = styleOf(genre).beat * (SPEED[mood] ?? 1);
    for (const stage of this.stages) stage.style.setProperty('--beat', `${this.beat}s`);
    if (!active) return this.play(mood === 'yawn' ? 'yawn' : 'pause');
    // Al 11 se tapa los oídos… hasta que se anima a bailar.
    const covers = mood === 'fly' && this.move !== 'cover' && Math.random() < .3;
    const move = covers ? 'cover' : nextMove({ mood, genre, recent: this.recent, own: this.avatar?.moves });
    if (!covers) this.recent = [move, ...this.recent].slice(0, 4);
    this.play(move);
    if (this.mate && !this.guest && Math.random() < .3) this.react('five');
    this.timer = setTimeout(() => this.cycle(), covers ? 3000 : lengthOf(move, this.beat) * 1000);
  }

  play(move = 'pause') {
    this.move = move;
    this.show(this.reaction || move);
  }
  // Pasa de una coreografía a otra desde la postura en la que estaba.
  show(name) {
    if (!DANCES[name]) name = 'pause';
    this.from = this.last;
    this.current = name;
    this.began = performance.now();
    this.set('move', name);
    this.set('sing', DANCES[name].sings ? 'yes' : '');
    this.dress();
  }

  // Unos 40 cuadros por segundo, solo si se ve y está despierta.
  draw(now) {
    requestAnimationFrame(next => this.draw(next));
    if (document.hidden || this.mood === 'sleep' || !this.current || now - (this.drawn ?? 0) < 24) return;
    this.drawn = now;
    const seconds = this.still.matches ? 0 : Math.max(0, now - this.began) / 1000, part = this.still.matches ? 1 : Math.min(1, seconds / .32);
    this.last = this.rigs.map((rig, i) => {
      let pose = sample(this.current, seconds / (this.reaction ? .5 : this.beat), rig.def);
      if (part < 1 && this.from?.[i]) {
        // El giro no se deshace al cambiar de baile: se cierra en la vuelta más cercana.
        const from = { ...this.from[i], spin: this.from[i].spin % 1, rot: this.from[i].rot % 360 };
        if (Math.abs(from.spin) > .5) from.spin -= Math.sign(from.spin);
        if (Math.abs(from.rot) > 180) from.rot -= Math.sign(from.rot) * 360;
        pose = blend(from, pose, part * part * (3 - 2 * part));
      }
      if (rig.svg.getBoundingClientRect().width) rig.pose(pose);
      return pose;
    });
  }

  react(name) {
    if (name === 'hop') this.changeClothes(); // canción nueva, ropa nueva
    if (!REACTIONS[name] || (this.mood === 'sleep' && name === 'hop')) return;
    clearTimeout(this.reacting);
    this.set('react', '');
    for (const stage of this.stages) void stage.offsetWidth; // reinicia la animación
    this.set('react', name);
    // «hop» y «fall» son un salto y una caída encima de lo que esté bailando.
    this.reaction = DANCES[name] ? name : '';
    if (this.reaction) this.show(name);
    this.reacting = setTimeout(() => {
      this.set('react', '');
      if (this.reaction) { this.reaction = ''; this.show(this.move); }
    }, REACTIONS[name]);
  }

  // Los ojos siguen el cursor.
  watch({ clientX, clientY }) {
    if (this.watching) return;
    this.watching = requestAnimationFrame(() => {
      this.watching = 0;
      for (const stage of this.stages) {
        const box = stage.getBoundingClientRect();
        if (!box.width) continue;
        const x = clientX - box.x - box.width / 2, y = clientY - box.y - box.height / 3, far = Math.max(60, Math.hypot(x, y));
        stage.style.setProperty('--look-x', `${(x / far * 1.8).toFixed(2)}px`);
        stage.style.setProperty('--look-y', `${(y / far * 1.6).toFixed(2)}px`);
      }
    });
  }

  // Un clic la sorprende, varios la marean y pasar el cursor de lado a lado la acaricia.
  touch(stage) {
    let travel = 0, last = null;
    stage.addEventListener('click', () => {
      const now = performance.now();
      this.clicks = [...this.clicks.filter(at => now - at < 2500), now];
      if (this.clicks.length >= 5) { this.clicks = []; this.react('dizzy'); } else this.react(['surprise', 'giggle', 'fall'][Math.floor(Math.random() * 3)]);
    });
    stage.addEventListener('pointermove', event => {
      if (last !== null) travel += Math.abs(event.clientX - last);
      last = event.clientX;
      if (travel > 260) { travel = 0; this.react('pet'); }
    });
    stage.addEventListener('pointerleave', () => { travel = 0; last = null; });
  }
}
