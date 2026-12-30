import { AVATARS } from './mascot-avatar.js';

// volume de 0 a 100. En pausa o en silencio, duerme.
export function moodFor({ volume, isPlaying }) {
  if (!isPlaying || volume <= 0) return 'sleep';
  if (volume < 36) return 'calm';
  if (volume < 81) return 'dance';
  return volume < 100 ? 'wild' : 'fly';
}

// Mascota del reproductor: reacciona junto al volumen y recorre la barra de progreso.
// Solo decide el estado; los dibujos están en mascot-avatar.js.
export class MascotCompanion {
  constructor(stage) {
    this.stage = stage;
    this.props = { volume: 0, progress: 0, isPlaying: false };
  }

  setAvatar(name) {
    if (this.avatar === AVATARS[name]) return;
    this.avatar = AVATARS[name];
    this.stage.replaceChildren(this.avatar.stage());
    this.update();
  }

  // Meta y caminante, para colocar dentro de una .line-box.
  trackNodes() { return [this.avatar.goal(), this.avatar.rider()]; }

  // Acepta solo las props que cambian: { volume, progress, isPlaying }.
  update(props = {}) {
    Object.assign(this.props, props);
    const { progress, isPlaying } = this.props;
    const mood = moodFor(this.props);
    if (this.stage.dataset.mood !== mood) this.stage.dataset.mood = mood;
    for (const line of document.querySelectorAll('.line-box')) {
      line.style.setProperty('--p', Math.min(1, Math.max(0, progress / 100)));
      line.classList.toggle('near', isPlaying && progress > 90);
    }
  }
}
