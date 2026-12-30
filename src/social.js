// Actividad en vivo, canciones enviadas y resumen mensual.
// Todo lo que la interfaz consulta cada pocos segundos sale de GET /live, que
// lee muy pocas filas para no agotar los límites de D1.
const PROFILES = ['hesu', 'pey'];
const other = profile => PROFILES.find(p => p !== profile);
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS sj16_live (profile_id TEXT PRIMARY KEY, status TEXT NOT NULL, track_json TEXT,
    position REAL NOT NULL, moving INTEGER NOT NULL, following TEXT NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sj16_shares (id TEXT PRIMARY KEY, to_profile TEXT NOT NULL, track_json TEXT NOT NULL,
    note TEXT NOT NULL, created_at INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0)`,
  'CREATE INDEX IF NOT EXISTS sj16_shares_inbox ON sj16_shares(to_profile, created_at DESC)',
];
const ready = new WeakMap();
function ensure(db) {
  if (!ready.has(db)) {
    ready.set(db, (async () => { for (const sql of SCHEMA) await db.prepare(sql).run(); })()
      .catch(error => { ready.delete(db); throw error; }));
  }
  return ready.get(db);
}

// Fallos de acceso por dirección: 10 cada 15 minutos.
const WINDOW = 15 * 60000, MAX_FAILURES = 10;
export async function loginLimiter(req, env) {
  const db = env.DB, address = req.headers.get('CF-Connecting-IP') ?? 'local', now = Date.now();
  await db.prepare('CREATE TABLE IF NOT EXISTS sj16_logins (address TEXT PRIMARY KEY, failures INTEGER NOT NULL, since INTEGER NOT NULL)').run();
  const row = await db.prepare('SELECT failures FROM sj16_logins WHERE address = ? AND since > ?').bind(address, now - WINDOW).first();
  return {
    blocked: (row?.failures ?? 0) >= MAX_FAILURES,
    fail: async () => {
      await db.prepare('DELETE FROM sj16_logins WHERE since <= ?').bind(now - WINDOW).run();
      await db.prepare('INSERT INTO sj16_logins (address, failures, since) VALUES (?, 1, ?) ON CONFLICT(address) DO UPDATE SET failures = failures + 1').bind(address, now).run();
    },
    clear: () => db.prepare('DELETE FROM sj16_logins WHERE address = ?').bind(address).run(),
  };
}

class Invalid extends Error {}
const check = (ok, message) => { if (!ok) throw new Invalid(message); };
const https = value => typeof value === 'string' && value.length <= 2048 && /^https:\/\//i.test(value);

function cleanTrack(t) {
  check(t && typeof t.id === 'string' && t.id && t.id.length <= 500 && https(t.url), 'Canción inválida');
  const text = (value, max) => String(value ?? '').slice(0, max);
  return {
    id: t.id, albumId: text(t.albumId, 500), title: text(t.title, 300), artist: text(t.artist, 300),
    duration: Math.max(0, Number(t.duration) || 0), url: t.url, cover: https(t.cover) ? t.cover : '',
  };
}

async function readBody(req) {
  check(req.headers.get('Content-Type')?.includes('application/json'), 'Se requiere JSON');
  const raw = await req.text();
  check(raw.length <= 20000, 'Solicitud demasiado grande');
  let body;
  try { body = JSON.parse(raw); } catch { throw new Invalid('JSON inválido'); }
  check(PROFILES.includes(body?.profile), 'Perfil inválido');
  return body;
}

// "Ana, Luis feat. Eva" son tres artistas; "Tyler, The Creator" es uno.
export const splitArtists = value =>
  value.split(/\s*[,;](?!\s*the\b)\s*|\s+(?:feat|ft)\.?\s+/i).map(name => name.trim()).filter(Boolean);

export function summarize(rows, limit = 5) {
  const profiles = {};
  const top = map => [...map.values()].sort((a, b) => b.plays - a.plays || a.name.localeCompare(b.name));
  for (const profile of PROFILES) {
    const mine = rows.filter(row => row.profile_id === profile);
    const artists = new Map();
    for (const row of mine) {
      for (const name of splitArtists(row.artist)) {
        const key = name.toLocaleLowerCase('es');
        const entry = artists.get(key) ?? { name, plays: 0 };
        entry.plays += row.plays;
        artists.set(key, entry);
      }
    }
    profiles[profile] = {
      plays: mine.reduce((sum, row) => sum + row.plays, 0), songs: mine.length,
      artists: top(artists).slice(0, limit),
      tracks: top(new Map(mine.map(row => [row.track_id, { id: row.track_id, name: row.title, artist: row.artist, plays: row.plays }]))).slice(0, limit),
    };
  }
  const theirs = new Map(rows.filter(row => row.profile_id === 'pey').map(row => [row.track_id, row]));
  const common = rows.filter(row => row.profile_id === 'hesu' && theirs.has(row.track_id))
    .map(row => ({ id: row.track_id, name: row.title, artist: row.artist, hesu: row.plays, pey: theirs.get(row.track_id).plays }))
    .sort((a, b) => Math.min(b.hesu, b.pey) - Math.min(a.hesu, a.pey) || b.hesu + b.pey - a.hesu - a.pey);
  return { profiles, common: common.slice(0, limit * 2), commonTotal: common.length };
}

const routes = {
  async 'GET /live'({ db, url }) {
    const profile = url.searchParams.get('profile');
    const [live, library, inbox] = await Promise.all([
      db.prepare('SELECT * FROM sj16_live').all(),
      db.prepare("SELECT revision FROM libraries WHERE id = 'main'").first(),
      PROFILES.includes(profile)
        ? db.prepare('SELECT id, track_json, note, created_at, seen FROM sj16_shares WHERE to_profile = ? ORDER BY created_at DESC LIMIT 20').bind(profile).all()
        : { results: [] },
    ]);
    return {
      serverTime: Date.now(),
      revision: library?.revision ?? 0,
      live: live.results.map(({ track_json, moving, ...row }) => ({ ...row, moving: Boolean(moving), track: JSON.parse(track_json ?? 'null') })),
      inbox: inbox.results.map(({ track_json, seen, ...row }) => ({ ...row, seen: Boolean(seen), track: JSON.parse(track_json) })),
    };
  },

  async 'POST /live'({ db, body }) {
    check(['playing', 'paused', 'offline'].includes(body.status), 'Estado inválido');
    const following = body.following || '';
    check(!following || following === other(body.profile), 'Sesión inválida');
    const track = body.status === 'offline' ? null : JSON.stringify(cleanTrack(body.track));
    const position = Math.max(0, Number(body.position) || 0);
    await db.prepare(`INSERT INTO sj16_live (profile_id, status, track_json, position, moving, following, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(profile_id) DO UPDATE SET status = excluded.status, track_json = excluded.track_json, position = excluded.position,
      moving = excluded.moving, following = excluded.following, updated_at = excluded.updated_at`)
      .bind(body.profile, body.status, track, position, body.moving === true ? 1 : 0, following, Date.now()).run();
    return { ok: true };
  },

  async 'POST /share'({ db, body }) {
    const track = JSON.stringify(cleanTrack(body.track));
    const to = other(body.profile);
    await db.prepare('INSERT INTO sj16_shares (id, to_profile, track_json, note, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), to, track, String(body.note ?? '').trim().slice(0, 140), Date.now()).run();
    return { ok: true };
  },

  async 'POST /share/seen'({ db, body }) {
    await db.prepare('UPDATE sj16_shares SET seen = 1 WHERE to_profile = ? AND seen = 0').bind(body.profile).run();
    return { ok: true };
  },

  async 'POST /share/remove'({ db, body }) {
    check(typeof body.id === 'string', 'Envío inválido');
    await db.prepare('DELETE FROM sj16_shares WHERE id = ? AND to_profile = ?').bind(body.id, body.profile).run();
    return { ok: true };
  },

  // El navegador envía los límites del mes en su propia zona horaria.
  async 'GET /stats'({ db, url }) {
    const [from, to] = ['from', 'to'].map(key => Number(url.searchParams.get(key)));
    check(Number.isSafeInteger(from) && Number.isSafeInteger(to) && from < to && to - from <= 32 * 86400000, 'Periodo inválido');
    const { results } = await db.prepare(`SELECT profile_id, track_id, MAX(title) AS title, MAX(artist) AS artist, COUNT(*) AS plays
      FROM sj12_history WHERE played_at >= ? AND played_at < ? GROUP BY profile_id, track_id`).bind(from, to).all();
    return summarize(results);
  },
};

export async function socialApi(req, env, url, reply) {
  const handler = routes[`${req.method} ${url.pathname.replace('/api/v16', '')}`];
  if (!handler) return reply({ error: 'Ruta desconocida' }, 404);
  try {
    const body = req.method === 'POST' ? await readBody(req) : null;
    await ensure(env.DB);
    return reply(await handler({ db: env.DB, url, body }));
  } catch (error) {
    if (error instanceof Invalid) return reply({ error: error.message }, 400);
    return reply({ error: 'No se pudo completar la operación. Revisa la conexión con D1.' }, 500);
  }
}
