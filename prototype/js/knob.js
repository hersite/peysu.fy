// Perilla de volumen. Estas van hasta 11.
const MAX = 11, SWEEP = 270, KEY = 'spacejam-prototipo-volumen';
const point = (angle, radius) => {
  const rad = (angle - 90) * Math.PI / 180;
  return `${(32 + radius * Math.cos(rad)).toFixed(2)} ${(32 + radius * Math.sin(rad)).toFixed(2)}`;
};
const angleOf = value => value / MAX * SWEEP - SWEEP / 2;

export class Knob {
  constructor(node, onchange) {
    Object.assign(this, { node, onchange, before: 7 });
    const lights = Array.from({ length: MAX }, (_, i) => `<path class="light" d="M${point(angleOf(i + 1), 26)}L${point(angleOf(i + 1), 30.5)}"/>`).join('');
    node.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true">${lights}<circle class="skirt" cx="32" cy="32" r="21.500"/><circle class="cap" cx="32" cy="32" r="17"/><path class="notch" d="M32 12.500v6"/></svg><b></b>`;
    this.lights = [...node.querySelectorAll('.light')];
    const saved = parseFloat(localStorage.getItem(KEY));
    this.set(saved >= 0 && saved <= MAX ? saved : MAX);

    node.addEventListener('pointerdown', event => this.grab(event));
    node.addEventListener('wheel', event => { event.preventDefault(); this.turn(-Math.sign(event.deltaY) / 2); }, { passive: false });
    node.addEventListener('keydown', event => {
      const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 3, PageDown: -3, Home: -MAX, End: MAX }[event.key];
      if (step) this.turn(step);
      else if (event.key === 'Enter' || event.key === ' ') this.mute();
      else return;
      event.preventDefault();
      event.stopPropagation();
    });
  }

  set(value) {
    const next = Math.min(MAX, Math.max(0, value));
    const mark = Math.round(next);
    if (next) this.before = next;
    this.value = next;
    this.node.style.setProperty('--angle', `${angleOf(next)}deg`);
    this.node.classList.toggle('eleven', next === MAX);
    this.node.querySelector('b').textContent = mark;
    this.lights.forEach((light, i) => light.classList.toggle('on', i < mark));
    for (const [name, content] of [['valuenow', next], ['valuetext', next ? `${mark} de ${MAX}` : 'Silencio']]) this.node.setAttribute(`aria-${name}`, content);
    this.node.title = `Volumen: ${mark} de ${MAX}. Gira para cambiarlo, clic para ${next ? 'silenciar' : 'recuperarlo'}.`;
    try { localStorage.setItem(KEY, next); } catch { /* no se recordará el volumen */ }
    this.onchange(next, MAX);
  }

  turn(delta) {
    const mark = Math.round(this.value);
    this.set(this.value + delta);
    if (Math.round(this.value) !== mark) this.tick();
  }
  mute() { this.set(this.value ? 0 : this.before); }

  // Se gira como una perilla real: cuenta el ángulo alrededor del centro.
  grab(event) {
    if (event.button) return;
    const box = this.node.getBoundingClientRect(), x = box.x + box.width / 2, y = box.y + box.height / 2;
    const read = e => ({ angle: Math.atan2(e.clientY - y, e.clientX - x) * 180 / Math.PI, far: Math.hypot(e.clientX - x, e.clientY - y) > 7 });
    let last = read(event), moved = 0;
    let raw = this.value; // sin límite de paso, para que el arrastre no pierda decimales
    this.node.setPointerCapture(event.pointerId);
    const move = e => {
      const now = read(e);
      if (now.far && last.far) {
        const delta = ((now.angle - last.angle + 540) % 360) - 180;
        moved += Math.abs(delta);
        raw = Math.min(MAX, Math.max(0, raw + delta / SWEEP * MAX));
        if (moved > 4) this.turn(raw - this.value);
      }
      last = now;
    };
    const end = e => {
      this.node.removeEventListener('pointermove', move);
      this.node.removeEventListener('pointerup', end);
      this.node.removeEventListener('pointercancel', end);
      if (moved <= 4 && e.type === 'pointerup') this.mute();
    };
    this.node.addEventListener('pointermove', move);
    this.node.addEventListener('pointerup', end);
    this.node.addEventListener('pointercancel', end);
  }

  // Clic mecánico muy suave en cada marca.
  tick() {
    const audio = this.audio ??= new AudioContext();
    const tone = audio.createOscillator(), gain = audio.createGain(), now = audio.currentTime;
    tone.type = 'square';
    tone.frequency.value = 1800;
    gain.gain.setValueAtTime(.025, now);
    gain.gain.exponentialRampToValueAtTime(.0001, now + .018);
    tone.connect(gain).connect(audio.destination);
    tone.start(now);
    tone.stop(now + .02);
  }
}
