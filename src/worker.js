// Peysu.fy · sesión, biblioteca compartida, favoritas e historial.
// La interfaz (web/) la sirve Cloudflare. Requiere el binding DB y el secreto APP_KEY.
import { loginLimiter, socialApi } from './social.js';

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
 `CREATE INDEX IF NOT EXISTS sj12_history_date ON sj12_history(played_at DESC)`
];
let v12SchemaPromise=null;
async function v12Ensure(env){if(!v12SchemaPromise)v12SchemaPromise=(async()=>{for(const sql of V12_SQL)await env.DB.prepare(sql).run();})();try{await v12SchemaPromise}catch(e){v12SchemaPromise=null;throw e}}
const v12ValidProfile=p=>p==='hesu'||p==='pey';
const v12ValidId=x=>typeof x==='string'&&x.length>0&&x.length<=500;
async function v12Json(req,max=200000){if(!req.headers.get('Content-Type')?.includes('application/json'))throw Error('Se requiere JSON');const raw=await req.text();if(raw.length>max)throw Error('Solicitud demasiado grande');return JSON.parse(raw)}
async function v12Api(req,env,path){
 try{
  await v12Ensure(env);
  if(path==='/api/v12/state'&&req.method==='GET'){
   const favorites=await env.DB.prepare('SELECT profile_id,track_id FROM sj12_favorites ORDER BY created_at DESC').all();
   return reply({favorites:favorites.results||[]});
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
  if(!path.startsWith('/api/'))return reply({error:'No encontrado'},404);
  if(!env.DB||typeof env.APP_KEY!=='string'||env.APP_KEY.length<24)return reply({error:'Falta configurar DB o el secreto APP_KEY (mínimo 24 caracteres).'},503);
  if(!sameOrigin(request))return reply({error:'Origen no permitido'},403);
  if(path==='/api/login'&&request.method==='POST'){
   if(!request.headers.get('Content-Type')?.includes('application/json'))return reply({error:'Se requiere JSON'},415);
   let body;try{body=await request.json()}catch{return reply({error:'JSON inválido'},400)}
   let limiter;try{limiter=await loginLimiter(request,env)}catch{return reply({error:'No se pudo consultar D1.'},500)}
   if(limiter.blocked)return reply({error:'Demasiados intentos. Espera 15 minutos.'},429);
   if(!await equalSecret(body?.key,env.APP_KEY)){await limiter.fail();return reply({error:'Clave incorrecta'},401)}
   await limiter.clear();
   const expiry=Date.now()+7*86400000,cookie='mi_espacio_session='+expiry+'.'+await sign(env.APP_KEY,String(expiry))+'; Path=/; Max-Age=604800; HttpOnly; Secure; SameSite=Strict';return reply({ok:true},200,{'Set-Cookie':cookie});
  }
  if(!await authenticated(request,env))return reply({error:'No autorizado: conecta tu biblioteca con la clave privada.'},401);
  if(path==='/api/session'&&request.method==='GET')return reply({ok:true});
  if(path==='/api/logout'&&request.method==='POST')return reply({ok:true},200,{'Set-Cookie':'mi_espacio_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict'});
  if(path.startsWith('/api/v16/')){if(path==='/api/v16/stats')try{await v12Ensure(env)}catch{return reply({error:'No se pudo consultar D1.'},500)}return socialApi(request,env,url,reply)}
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
