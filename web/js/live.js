// Actividad en vivo, «Escuchar juntos» y canciones recibidas (API /api/v16).
const HEARTBEAT = 20000, STALE = 75000, MAX_DRIFT = 1.2, SEEK_PAUSE = 6000;

export async function api(path, body) {
  const response = await fetch(`/api/v16/${path}`, {
    signal: AbortSignal.timeout(10000),
    ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (!response.ok) throw Error(`El servidor respondió ${response.status}`);
  return response.json();
}

// Sin señal reciente se considera desconectado: quizá cerró el navegador de golpe.
export function describe(row, now) {
  if (!row?.track || row.status === 'offline' || now - row.updated_at >= STALE) return { status: 'offline' };
  return { status: row.status, track: row.track, position: row.position, moving: row.moving, at: row.updated_at, following: row.following };
}

// Punto por el que va ahora la canción de la otra persona.
export const positionAt = (person, now) =>
  person.position + (person.moving ? Math.max(0, now - person.at) / 1000 : 0);

export class Live extends EventTarget {
  constructor(player, getProfile, coverOf) {
    super();
    Object.assign(this, { player, getProfile, coverOf, people: {}, inbox: [], online: true, following: '', clock: 0, last: '', turn: 0, seekAfter: 0 });
    player.addEventListener('change', () => this.announce());
    player.addEventListener('seeked', () => { if (!this.following) this.announce(true); });
    player.addEventListener('takeover', () => this.unfollow('Saliste de la sesión'));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void this.poll(); });
    addEventListener('pagehide', () => this.leave());
    addEventListener('pageshow', event => { if (event.persisted) this.announce(true); });
    setInterval(() => this.announce(true), HEARTBEAT);
    void this.loop();
  }

  now() { return Date.now() + this.clock; }
  of(profile) { return this.people[profile] ?? { status: 'offline' }; }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

  async loop() {
    // En una sesión también hay que consultar en segundo plano.
    if (!document.hidden || this.following) await this.poll();
    setTimeout(() => this.loop(), this.following ? 2000 : 4000);
  }

  state(status) {
    const { current, playing, loading, audio } = this.player;
    return {
      profile: this.getProfile(), status, following: this.following, position: audio.currentTime,
      moving: playing && !loading, track: { ...current, cover: this.coverOf(current) },
    };
  }

  // Solo informa la ventana que tiene música; así otra ventana no la pisa.
  announce(force = false) {
    if (!this.player.current || !this.getProfile()) return;
    const state = this.state(this.player.playing ? 'playing' : 'paused');
    const key = JSON.stringify({ ...state, position: 0 });
    if (!force && key === this.last) return;
    this.last = key;
    // En orden: un «pausa» lento no debe llegar después del «reproduciendo» siguiente.
    // La posición se toma al enviar, no al ponerse en la fila.
    this.sending = (this.sending ?? Promise.resolve())
      .then(() => api('live', { ...state, position: this.player.current?.id === state.track.id ? this.player.audio.currentTime : state.position }))
      .then(() => this.poll())
      .catch(() => { this.last = ''; });
  }

  // Antes de cerrar la página o cambiar de perfil.
  leave() {
    this.following = '';
    if (!this.player.current || !this.getProfile()) return;
    const body = JSON.stringify({ profile: this.getProfile(), status: 'offline' });
    navigator.sendBeacon('/api/v16/live', new Blob([body], { type: 'application/json' }));
    this.last = '';
  }

  async poll() {
    const turn = ++this.turn, profile = this.getProfile(), sent = Date.now();
    let data = null;
    try { data = await api(`live?profile=${profile ?? ''}`); } catch { /* sin conexión: se muestra como desconocido */ }
    if (turn !== this.turn || profile !== this.getProfile()) return;
    const before = JSON.stringify([this.visible(), this.online]);
    this.online = Boolean(data);
    this.people = {};
    if (data) {
      this.clock = data.serverTime - (sent + Date.now()) / 2;
      for (const row of data.live) this.people[row.profile_id] = describe(row, data.serverTime);
      this.emit('library', data.revision);
      this.receive(data.inbox, profile);
      if (this.following) this.follow();
    }
    if (JSON.stringify([this.visible(), this.online]) !== before) this.emit('change');
  }
  visible() { return Object.entries(this.people).map(([key, p]) => [key, p.status, p.track, p.following]); }

  receive(inbox, profile) {
    const known = this.inboxOf === profile ? new Set(this.inbox.map(s => s.id)) : new Set();
    const fresh = inbox.filter(share => !share.seen && !known.has(share.id));
    const changed = JSON.stringify(inbox) !== JSON.stringify(this.inbox) || this.inboxOf !== profile;
    this.inbox = inbox;
    this.inboxOf = profile;
    if (changed) this.emit('inbox', fresh);
  }

  /* Escuchar juntos: quien se une copia canción, pausa y posición. */
  join(profile) {
    const leader = this.of(profile);
    if (leader.status === 'offline') return this.emit('session', 'Ahora mismo no está escuchando nada');
    if (leader.following) return this.emit('session', 'Ya está escuchando contigo');
    this.following = profile;
    this.seekAfter = 0;
    this.follow();
    this.announce(true);
    this.emit('session');
  }

  unfollow(message) {
    if (!this.following) return;
    this.following = '';
    this.player.mirroring = false;
    this.announce(true);
    this.emit('session', message);
  }

  follow() {
    const leader = this.of(this.following), { player } = this;
    if (leader.status === 'offline') return this.unfollow('La sesión terminó: ya no hay música sonando');
    if (leader.following) return this.unfollow('La otra persona se unió a ti');
    const target = positionAt(leader, this.now());
    if (player.current?.id !== leader.track.id || !player.mirroring) {
      this.seekAfter = Date.now() + SEEK_PAUSE / 2;
      return player.mirror(leader.track, target, leader.status === 'playing');
    }
    if ((leader.status === 'playing') !== player.playing && !player.audio.ended) player.hold(leader.status !== 'playing');
    // Pausa entre saltos: con una conexión lenta, corregir sin parar cortaría el audio.
    const drift = Math.abs(player.audio.currentTime - target);
    if (drift > MAX_DRIFT && !player.loading && !player.audio.ended && Date.now() > this.seekAfter && target < player.duration) {
      this.seekAfter = Date.now() + SEEK_PAUSE;
      player.audio.currentTime = target;
    }
  }
}
