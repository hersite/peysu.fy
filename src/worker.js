// Space Jam V15 · Mi biblioteca, catálogo compartido y avisos de Archive.org.
// Conservar el binding DB y el secreto APP_KEY existentes.
import PAGE_HTML from '../build/page.js';
import { socialApi } from './social.js';
// V15: pertenencia personal. Nunca modifica libraries.payload ni favoritos.
const SJ15_SCHEMA = `CREATE TABLE IF NOT EXISTS sj15_user_library (
 profile_id TEXT NOT NULL CHECK(profile_id IN ('hesu','pey')),
 track_id TEXT NOT NULL, added_at INTEGER NOT NULL,
 PRIMARY KEY(profile_id,track_id)
)`;
const sj15Schemas = new WeakMap();
async function sj15Ensure(db) {
 if (!sj15Schemas.has(db)) sj15Schemas.set(db, db.prepare(SJ15_SCHEMA).run().catch(e=>{sj15Schemas.delete(db);throw e}));
 await sj15Schemas.get(db);
}
async function sj15LibraryApi(req,env,url) {
 if(url.pathname!=='/api/v15/library')return reply({error:'Ruta desconocida'},404);
 if(!['GET','POST'].includes(req.method))return reply({error:'Método no admitido'},405,{'Allow':'GET, POST'});
 let body=null;
 if(req.method==='POST'){
  if(!req.headers.get('Content-Type')?.includes('application/json'))return reply({error:'Se requiere JSON'},415);
  try{const text=await req.text();if(text.length>300000)return reply({error:'Selección demasiado grande'},413);body=JSON.parse(text)}catch{return reply({error:'JSON inválido'},400)}
  if(!body||typeof body!=='object'||Array.isArray(body))return reply({error:'Selección inválida'},400);
 }
 const profile=body?.profile??url.searchParams.get('profile');
 if(!v12ValidProfile(profile))return reply({error:'Perfil inválido'},400);
 if(body&&(!['add','remove'].includes(body.action)||!Array.isArray(body.trackIds)||body.trackIds.length>5000||body.trackIds.some(k=>!v12ValidId(k))))return reply({error:'Selección inválida'},400);
 try{
  await sj15Ensure(env.DB);
  const row=await env.DB.prepare("SELECT payload FROM libraries WHERE id='main'").first();
  const catalog=row?JSON.parse(row.payload):null;
  const known=new Set((Array.isArray(catalog?.tracks)?catalog.tracks:[]).filter(t=>t?.type==='url').map(t=>t.id));
  if(body){
   const ids=[...new Set(body.trackIds)];
   if(body.action==='add'&&ids.some(k=>!known.has(k)))return reply({error:'Hay canciones que aún no están guardadas en el catálogo. Sincroniza y vuelve a intentarlo.'},409);
   if(ids.length&&body.action==='add')await env.DB.prepare('INSERT OR IGNORE INTO sj15_user_library(profile_id,track_id,added_at) SELECT ?,value,? FROM json_each(?)').bind(profile,Date.now(),JSON.stringify(ids)).run();
   if(ids.length&&body.action==='remove')await env.DB.prepare('DELETE FROM sj15_user_library WHERE profile_id=? AND track_id IN (SELECT value FROM json_each(?))').bind(profile,JSON.stringify(ids)).run();
  }
  const rows=await env.DB.prepare('SELECT track_id FROM sj15_user_library WHERE profile_id=? ORDER BY added_at,track_id').bind(profile).all();
  return reply({ok:true,profile,trackIds:(rows.results||[]).map(r=>r.track_id).filter(k=>known.has(k))});
 }catch{return reply({error:'No se pudo guardar o consultar tu biblioteca personal. Comprueba la conexión con D1.'},500)}
}



// Space Jam · servidor compatible con la biblioteca y perfiles V12.
// PAGE_HTML se incorpora al generar el Worker final. APP_KEY permanece como secreto.
const noCache={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY'};
function reply(data,status=200,headers={}){return new Response(JSON.stringify(data),{status,headers:{...noCache,'Content-Type':'application/json; charset=utf-8',...headers}})}
function sameOrigin(req){const origin=req.headers.get('Origin');return !origin||origin===new URL(req.url).origin}
function extractBearer(req){const m=(req.headers.get('Authorization')||'').match(/^Bearer\s+(.+)$/i);return m?m[1]:''}
function hex(bytes){return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')}
async function digest(s){return new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))}
async function equalSecret(a,b){if(typeof a!=='string'||typeof b!=='string'||!a||!b||a.length>512)return false;const [x,y]=await Promise.all([digest(a),digest(b)]);let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0}
const V12_SQL=[
 `CREATE TABLE IF NOT EXISTS sj12_favorites (profile_id TEXT NOT NULL CHECK(profile_id IN ('hesu','pey')), track_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(profile_id,track_id))`,
 `CREATE TABLE IF NOT EXISTS sj12_history (event_id TEXT PRIMARY KEY, profile_id TEXT NOT NULL CHECK(profile_id IN ('hesu','pey')), track_id TEXT NOT NULL, title TEXT NOT NULL, artist TEXT NOT NULL, played_at INTEGER NOT NULL)`,
 `CREATE INDEX IF NOT EXISTS sj12_history_date ON sj12_history(played_at DESC)`,
 `CREATE TABLE IF NOT EXISTS sj12_presence (profile_id TEXT PRIMARY KEY CHECK(profile_id IN ('hesu','pey')), track_id TEXT NOT NULL DEFAULT '', title TEXT NOT NULL DEFAULT '', artist TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'offline', updated_at INTEGER NOT NULL DEFAULT 0)`,
 `CREATE TABLE IF NOT EXISTS sj12_queues (profile_id TEXT PRIMARY KEY CHECK(profile_id IN ('hesu','pey')), queue_json TEXT NOT NULL DEFAULT '[]', revision INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL DEFAULT 0)`
];
let v12SchemaPromise=null;
async function v12Ensure(env){if(!v12SchemaPromise)v12SchemaPromise=(async()=>{for(const sql of V12_SQL)await env.DB.prepare(sql).run();for(const p of ['hesu','pey'])await env.DB.prepare('INSERT OR IGNORE INTO sj12_queues(profile_id,queue_json,revision,updated_at) VALUES (?, ?, 0, 0)').bind(p,'[]').run()})();try{await v12SchemaPromise}catch(e){v12SchemaPromise=null;throw e}}
const v12ValidProfile=p=>p==='hesu'||p==='pey';
const v12ValidId=x=>typeof x==='string'&&x.length>0&&x.length<=500;
async function v12Json(req,max=200000){if(!req.headers.get('Content-Type')?.includes('application/json'))throw Error('Se requiere JSON');const raw=await req.text();if(raw.length>max)throw Error('Solicitud demasiado grande');return JSON.parse(raw)}
async function v12Api(req,env,path){
 try{
  await v12Ensure(env);
  if(path==='/api/v12/state'&&req.method==='GET'){
   const [favs,hist,pres,queues]=await Promise.all([
    env.DB.prepare('SELECT profile_id,track_id FROM sj12_favorites').all(),
    env.DB.prepare('SELECT event_id,profile_id,track_id,title,artist,played_at FROM sj12_history ORDER BY played_at DESC LIMIT 500').all(),
    env.DB.prepare('SELECT profile_id,track_id,title,artist,status,updated_at FROM sj12_presence').all(),
    env.DB.prepare('SELECT profile_id,queue_json,revision FROM sj12_queues').all()
   ]);
   return reply({favorites:favs.results||[],history:hist.results||[],presence:pres.results||[],queues:(queues.results||[]).map(q=>({profile_id:q.profile_id,revision:q.revision,queue:JSON.parse(q.queue_json)})),serverTime:Date.now()});
  }
  if(path==='/api/v12/favorite'&&req.method==='POST'){
   const b=await v12Json(req);if(!v12ValidProfile(b.profile)||!v12ValidId(b.trackId)||typeof b.active!=='boolean')return reply({error:'Favorito inválido'},400);
   if(b.active)await env.DB.prepare('INSERT OR IGNORE INTO sj12_favorites(profile_id,track_id,created_at) VALUES (?,?,?)').bind(b.profile,b.trackId,Date.now()).run();
   else await env.DB.prepare('DELETE FROM sj12_favorites WHERE profile_id=? AND track_id=?').bind(b.profile,b.trackId).run();return reply({ok:true});
  }
  if(path==='/api/v12/history'&&req.method==='POST'){
   const b=await v12Json(req);if(!v12ValidProfile(b.profile)||!v12ValidId(b.id)||!v12ValidId(b.trackId)||typeof b.title!=='string'||typeof b.artist!=='string')return reply({error:'Reproducción inválida'},400);
   const now=Date.now();await env.DB.prepare('INSERT OR IGNORE INTO sj12_history(event_id,profile_id,track_id,title,artist,played_at) VALUES (?,?,?,?,?,?)').bind(b.id,b.profile,b.trackId,b.title.slice(0,300),b.artist.slice(0,300),now).run();
   await env.DB.prepare('DELETE FROM sj12_history WHERE played_at<?').bind(now-400*86400000).run();return reply({ok:true,played_at:now});
  }
  if(path==='/api/v12/history'&&req.method==='DELETE'){
   const b=await v12Json(req);if(!v12ValidProfile(b.profile))return reply({error:'Perfil inválido'},400);await env.DB.prepare('DELETE FROM sj12_history WHERE profile_id=?').bind(b.profile).run();return reply({ok:true});
  }
  if(path==='/api/v12/presence'&&req.method==='POST'){
   const b=await v12Json(req);if(!v12ValidProfile(b.profile)||!['playing','paused','offline'].includes(b.status))return reply({error:'Estado inválido'},400);
   await env.DB.prepare('INSERT INTO sj12_presence(profile_id,track_id,title,artist,status,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(profile_id) DO UPDATE SET track_id=excluded.track_id,title=excluded.title,artist=excluded.artist,status=excluded.status,updated_at=excluded.updated_at').bind(b.profile,String(b.trackId||'').slice(0,500),String(b.title||'').slice(0,300),String(b.artist||'').slice(0,300),b.status,Date.now()).run();return reply({ok:true});
  }
  if(path==='/api/v12/queue'&&req.method==='POST'){
   const b=await v12Json(req);if(!v12ValidProfile(b.profile)||!Number.isSafeInteger(b.revision)||b.revision<0||!Array.isArray(b.queue)||b.queue.length>300||b.queue.some(x=>!v12ValidId(x)))return reply({error:'Cola inválida'},400);
   const result=await env.DB.prepare('UPDATE sj12_queues SET queue_json=?,revision=revision+1,updated_at=? WHERE profile_id=? AND revision=? RETURNING revision').bind(JSON.stringify(b.queue),Date.now(),b.profile,b.revision).first();
   if(!result){const actual=await env.DB.prepare('SELECT queue_json,revision FROM sj12_queues WHERE profile_id=?').bind(b.profile).first();return reply({error:'La cola cambió en otra sesión. Vuelve a cargarla.',revision:actual?.revision,queue:actual?JSON.parse(actual.queue_json):[]},409)}return reply({ok:true,revision:result.revision});
  }
  return reply({error:'Ruta V12 desconocida'},404);
 }catch(e){return reply({error:'No se pudo completar la operación V12. Revisa D1 y los permisos de escritura.'},500)}
}
async function sign(secret,text){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(text))))}
async function hasSession(req,secret){const raw=(req.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('mi_espacio_session='));if(!raw)return false;const value=raw.slice('mi_espacio_session='.length),parts=value.split('.');if(parts.length!==2||!/^\d{13}$/.test(parts[0])||!Number.isFinite(Number(parts[0]))||Number(parts[0])<Date.now())return false;return equalSecret(parts[1],await sign(secret,parts[0]))}
async function authenticated(req,env){if(await hasSession(req,env.APP_KEY))return true;return equalSecret(extractBearer(req),env.APP_KEY)}
function validData(data){if(!data||typeof data!=='object'||Array.isArray(data))return false;if(!Array.isArray(data.tracks)||data.tracks.length>5000)return false;if(!Array.isArray(data.playlists)||data.playlists.length>500)return false;if(!Array.isArray(data.listeningHistory)||data.listeningHistory.length>500)return false;if(data.tracks.some(t=>!t||t.type!=='url'||typeof t.url!=='string'||!/^https?:\/\//i.test(t.url)||typeof t.id!=='string'||t.id.length>500))return false;return true}

export default {
 async fetch(request,env){
  const url=new URL(request.url),path=url.pathname;
  if((path==='/'||path==='/index.html')&&request.method==='GET')return new Response(PAGE_HTML,{headers:{...noCache,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'self' https: data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"}});
  if(!path.startsWith('/api/'))return reply({error:'No encontrado'},404);
  if(!env.DB||typeof env.APP_KEY!=='string'||env.APP_KEY.length<24)return reply({error:'Falta configurar DB o el secreto APP_KEY (mínimo 24 caracteres).'},503);
  if(!sameOrigin(request))return reply({error:'Origen no permitido'},403);
  if(path==='/api/login'&&request.method==='POST'){
   if(!request.headers.get('Content-Type')?.includes('application/json'))return reply({error:'Se requiere JSON'},415);
   let body;try{body=await request.json()}catch{return reply({error:'JSON inválido'},400)}
   if(!await equalSecret(body?.key,env.APP_KEY))return reply({error:'Clave incorrecta'},401);
   const expiry=Date.now()+7*86400000,cookie='mi_espacio_session='+expiry+'.'+await sign(env.APP_KEY,String(expiry))+'; Path=/; Max-Age=604800; HttpOnly; Secure; SameSite=Strict';return reply({ok:true},200,{'Set-Cookie':cookie});
  }
  if(!await authenticated(request,env))return reply({error:'No autorizado: conecta tu biblioteca con la clave privada.'},401);
  if(path==='/api/session'&&request.method==='GET')return reply({ok:true});
  if(path==='/api/logout'&&request.method==='POST')return reply({ok:true},200,{'Set-Cookie':'mi_espacio_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict'});
  if(path.startsWith('/api/v16/')){if(path==='/api/v16/stats')try{await v12Ensure(env)}catch{return reply({error:'No se pudo consultar D1.'},500)}return socialApi(request,env,url,reply)}
  if(path.startsWith('/api/v15/'))return sj15LibraryApi(request,env,url);
  if(path.startsWith('/api/v12/'))return v12Api(request,env,path);
  if(path==='/api/library'&&request.method==='GET'){
   try{const row=await env.DB.prepare('SELECT revision,payload,updated_at FROM libraries WHERE id = ?').bind('main').first();if(!row)return reply({revision:0,data:null,updatedAt:null});return reply({revision:row.revision,data:JSON.parse(row.payload),updatedAt:row.updated_at})}catch(e){return reply({error:'Error de base de datos. Revisa que hayas ejecutado schema.sql.'},500)}
  }
  if(path==='/api/library'&&request.method==='PUT'){
   if(!request.headers.get('Content-Type')?.includes('application/json'))return reply({error:'Se requiere JSON'},415);
   let body;try{const raw=await request.text();if(raw.length>1500000)return reply({error:'Biblioteca demasiado grande (máximo 1.5 MB).'},413);body=JSON.parse(raw)}catch{return reply({error:'JSON inválido'},400)}
   if(!Number.isSafeInteger(body?.revision)||body.revision<0||!validData(body.data))return reply({error:'Formato de biblioteca inválido'},400);
   try{const row=await env.DB.prepare("UPDATE libraries SET revision=revision+1,payload=?,updated_at=CURRENT_TIMESTAMP WHERE id='main' AND revision=? RETURNING revision,updated_at").bind(JSON.stringify(body.data),body.revision).first();if(!row)return reply({error:'Conflicto: la biblioteca cambió en otra pestaña o equipo.'},409);return reply({ok:true,revision:row.revision,updatedAt:row.updated_at})}catch(e){return reply({error:'No se pudo guardar en D1. Revisa el esquema y los límites.'},500)}
  }
  return reply({error:'Ruta o método no admitido'},404);
 }
};
