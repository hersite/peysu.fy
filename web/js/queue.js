// Cola de reproducción. Es independiente de lo que se ve en pantalla:
// navegar, buscar u ordenar una lista nunca cambia lo que suena después.
export class Queue {
  constructor(random = Math.random) {
    this.random = random;
    this.items = [];      // { key, track }
    this.index = -1;
    this.shuffled = false;
    this.repeat = 'off';  // off | all | one
    this.original = null; // orden previo al modo aleatorio
    this.nextKey = 0;
  }

  get current() { return this.items[this.index]?.track ?? null; }
  get upcoming() { return this.items.slice(this.index + 1); }
  wrap(track) { return { key: ++this.nextKey, track }; }

  // start null: empieza por cualquiera si el modo aleatorio está activo.
  set(tracks, start = null) {
    this.items = tracks.map(track => this.wrap(track));
    this.original = null;
    this.index = this.items.length
      ? start ?? (this.shuffled ? Math.floor(this.random() * this.items.length) : 0) : -1;
    if (this.shuffled) this.mix();
  }

  mix() {
    this.original = [...this.items];
    const [current] = this.items.splice(this.index, 1);
    for (let i = this.items.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [this.items[i], this.items[j]] = [this.items[j], this.items[i]];
    }
    if (current) { this.items.unshift(current); this.index = 0; }
  }

  toggleShuffle() {
    this.shuffled = !this.shuffled;
    if (this.shuffled) return this.mix();
    if (!this.original) return;
    const current = this.items[this.index];
    this.items = this.original;
    this.index = this.items.indexOf(current);
    this.original = null;
  }

  cycleRepeat() { this.repeat = { off: 'all', all: 'one', one: 'off' }[this.repeat]; }

  insert(tracks, next) {
    const added = tracks.map(track => this.wrap(track));
    const anchor = this.items[this.index];
    this.items.splice(next ? this.index + 1 : this.items.length, 0, ...added);
    if (this.original) this.original.splice(next ? this.original.indexOf(anchor) + 1 : this.original.length, 0, ...added);
    if (this.index < 0) this.index = 0;
  }

  remove(key) {
    const at = this.items.findIndex(item => item.key === key);
    if (at < 0 || at === this.index) return;
    this.items.splice(at, 1);
    if (at < this.index) this.index--;
    if (this.original) this.original = this.original.filter(item => item.key !== key);
  }

  jump(key) {
    const at = this.items.findIndex(item => item.key === key);
    if (at >= 0) this.index = at;
    return at >= 0;
  }

  // ended: la canción terminó sola; solo entonces cuenta «repetir una».
  advance(ended = false) {
    if (!this.items.length) return false;
    if (ended && this.repeat === 'one') return true;
    if (this.index + 1 < this.items.length) { this.index++; return true; }
    if (this.repeat === 'off') return false;
    this.index = 0;
    return true;
  }

  // La que sonará sola al terminar la actual.
  peek() {
    if (this.repeat === 'one') return this.current;
    return this.items[this.index + 1]?.track ?? (this.repeat === 'all' ? this.items[0]?.track : null) ?? null;
  }

  back() {
    if (this.index > 0) this.index--;
    else if (this.repeat === 'all' && this.items.length) this.index = this.items.length - 1;
    else return false;
    return true;
  }
}
