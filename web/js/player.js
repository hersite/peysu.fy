import { Queue } from './queue.js';

// Une la cola con <audio> y con los controles del sistema (pantalla de bloqueo).
// Con crossfade hay dos <audio>: «audio» es siempre el de la canción actual.
export class Player extends EventTarget {
  constructor(audio, spare = null) {
    super();
    Object.assign(this, { audio, spare, volume: 1, crossfade: 0, fade: null });
    this.queue = new Queue();
    this.loading = false;
    this.mirroring = false; // copia lo que suena en el otro perfil
    this.coverOf = track => track.cover;
    // iOS no deja cambiar el volumen por programa: ahí no se puede mezclar.
    if (spare) { spare.volume = .5; this.canFade = spare.volume === .5; }
    for (const node of [audio, spare]) if (node) this.listen(node);
    const media = navigator.mediaSession;
    if (media) {
      media.setActionHandler('play', () => this.toggle());
      media.setActionHandler('pause', () => this.toggle());
      media.setActionHandler('previoustrack', () => this.previous());
      media.setActionHandler('nexttrack', () => this.next());
      media.setActionHandler('seekto', event => this.seek(event.seekTime));
    }
  }

  listen(audio) {
    const on = (type, action) => audio.addEventListener(type, () => { if (audio === this.audio) action(); });
    on('ended', () => (!this.mirroring && this.queue.advance(true) ? this.start() : this.emit()));
    on('seeked', () => this.dispatchEvent(new Event('seeked')));
    on('error', () => {
      if (!audio.getAttribute('src')) return;
      this.loading = false;
      this.emit();
      this.dispatchEvent(new CustomEvent('fail', { detail: this.current }));
    });
    for (const type of ['play', 'pause']) on(type, () => this.emit());
    on('waiting', () => { this.loading = true; this.emit(); });
    on('playing', () => { this.loading = false; this.emit(); });
    for (const type of ['timeupdate', 'durationchange']) {
      on(type, () => {
        this.dispatchEvent(new Event('time'));
        this.prepareFade();
        const enough = Math.min(30, this.duration / 2);
        if (this.counted || !enough || audio.currentTime < enough || !this.playing) return;
        this.counted = true;
        this.dispatchEvent(new CustomEvent('listened', { detail: this.current }));
      });
    }
  }

  /* ---------- Crossfade ---------- */
  setVolume(volume) {
    this.volume = volume;
    if (this.fade) this.mix(); else this.audio.volume = volume;
  }

  // Poco antes del final carga la siguiente; al llegar el momento, la mezcla.
  prepareFade() {
    const { audio, spare, queue } = this;
    if (!this.canFade || !this.crossfade || this.fade || this.mirroring || !this.playing || !Number.isFinite(audio.duration)) return;
    const seconds = Math.min(this.crossfade, audio.duration / 3), left = audio.duration - audio.currentTime, next = queue.peek();
    if (!next || left > seconds + 20) return;
    if (spare.getAttribute('src') !== next.url) { spare.preload = 'auto'; spare.src = next.url; }
    if (left > seconds || left < .3) return;
    queue.advance(true);
    this.audio = spare;
    this.spare = audio;
    this.fade = { seconds, from: 0 };
    spare.volume = 0;
    this.begin(true);
    this.fade.timer = setInterval(() => this.mix(), 50);
  }

  // La mezcla empieza cuando la nueva suena de verdad, no al pedirla.
  mix(now = performance.now()) {
    const { fade, audio, spare } = this;
    if (!fade) return;
    if (!fade.from) {
      if (audio.paused || audio.readyState < 3) { if (spare.ended || audio.error) this.settle(); return; }
      fade.from = now;
    }
    const part = spare.ended ? 1 : Math.min(1, (now - fade.from) / 1000 / fade.seconds);
    audio.volume = this.volume * Math.sin(part * Math.PI / 2);
    spare.volume = this.volume * Math.cos(part * Math.PI / 2);
    if (part === 1) this.settle();
  }

  // Termina la mezcla en el acto: solo queda la canción actual.
  settle() {
    if (this.fade) clearInterval(this.fade.timer);
    this.fade = null;
    this.audio.volume = this.volume;
    if (!this.spare?.getAttribute('src')) return;
    this.spare.pause();
    this.spare.removeAttribute('src');
    this.spare.load();
  }

  get current() { return this.queue.current; }
  get playing() { return !this.audio.paused; }
  get duration() { return Number.isFinite(this.audio.duration) ? this.audio.duration : this.current?.duration ?? 0; }
  emit() { this.dispatchEvent(new Event('change')); }

  // Cualquier control propio termina la sesión compartida.
  takeover() {
    if (!this.mirroring) return;
    this.mirroring = false;
    this.dispatchEvent(new Event('takeover'));
  }

  mirror(track, position, playing) {
    this.mirroring = true;
    this.queue.set([track], 0);
    this.start(position, playing);
  }
  hold(paused) { if (paused) this.audio.pause(); else this.resume(); }

  play(tracks, start = null) {
    if (!tracks.length) return;
    this.takeover();
    this.queue.set(tracks, start);
    this.start();
  }

  start(position = 0, playing = true) {
    const track = this.current;
    if (!track) return;
    this.settle();
    this.audio.src = track.url;
    if (position) this.audio.currentTime = position;
    this.begin(playing);
  }

  begin(playing) {
    const track = this.current;
    this.loading = playing;
    this.counted = false;
    if (navigator.mediaSession) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: track.artist, artwork: this.coverOf(track) ? [{ src: this.coverOf(track) }] : [] });
    }
    if (playing) this.resume();
    this.emit();
  }

  resume() {
    // Los fallos de carga llegan por «error»; aquí solo falta el bloqueo del navegador.
    this.audio.play().catch(error => { if (error.name === 'NotAllowedError') { this.loading = false; this.emit(); } });
  }

  toggle() {
    if (!this.current) return;
    this.takeover();
    this.settle();
    if (this.playing) this.audio.pause();
    else if (this.audio.error) this.start();
    else this.resume();
  }

  next() { this.takeover(); if (this.queue.advance()) this.start(); }
  previous() {
    this.takeover();
    if (this.audio.currentTime > 3 || !this.queue.back()) this.seek(0);
    else this.start();
  }
  jump(key) { if (this.queue.jump(key)) this.start(); }
  seek(seconds) { this.takeover(); this.settle(); if (this.current) this.audio.currentTime = seconds; }
  enqueue(tracks, next = false) {
    this.takeover();
    const empty = !this.current;
    this.queue.insert(tracks, next);
    if (empty) this.start(); else this.emit();
  }
  removeFromQueue(key) { this.queue.remove(key); this.emit(); }
  toggleShuffle() { this.queue.toggleShuffle(); this.emit(); }
  cycleRepeat() { this.queue.cycleRepeat(); this.emit(); }
}
