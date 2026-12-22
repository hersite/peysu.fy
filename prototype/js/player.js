import { Queue } from './queue.js';

// Une la cola con <audio> y con los controles del sistema (pantalla de bloqueo).
export class Player extends EventTarget {
  constructor(audio) {
    super();
    this.audio = audio;
    this.queue = new Queue();
    this.loading = false;
    this.mirroring = false; // copia lo que suena en el otro perfil
    this.coverOf = track => track.cover;
    audio.addEventListener('ended', () => (!this.mirroring && this.queue.advance(true) ? this.start() : this.emit()));
    audio.addEventListener('seeked', () => this.dispatchEvent(new Event('seeked')));
    audio.addEventListener('error', () => {
      if (!audio.getAttribute('src')) return;
      this.loading = false;
      this.emit();
      this.dispatchEvent(new CustomEvent('fail', { detail: this.current }));
    });
    for (const type of ['play', 'pause']) audio.addEventListener(type, () => this.emit());
    audio.addEventListener('waiting', () => { this.loading = true; this.emit(); });
    audio.addEventListener('playing', () => { this.loading = false; this.emit(); });
    for (const type of ['timeupdate', 'durationchange']) {
      audio.addEventListener(type, () => {
        this.dispatchEvent(new Event('time'));
        const enough = Math.min(30, this.duration / 2);
        if (this.counted || !enough || audio.currentTime < enough || !this.playing) return;
        this.counted = true;
        this.dispatchEvent(new CustomEvent('listened', { detail: this.current }));
      });
    }
    const media = navigator.mediaSession;
    if (media) {
      media.setActionHandler('play', () => this.toggle());
      media.setActionHandler('pause', () => this.toggle());
      media.setActionHandler('previoustrack', () => this.previous());
      media.setActionHandler('nexttrack', () => this.next());
      media.setActionHandler('seekto', event => this.seek(event.seekTime));
    }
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
    this.loading = playing;
    this.counted = false;
    this.audio.src = track.url;
    if (position) this.audio.currentTime = position;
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
  seek(seconds) { this.takeover(); if (this.current) this.audio.currentTime = seconds; }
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
