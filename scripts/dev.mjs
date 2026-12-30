// Sirve la interfaz y, bajo /api/, el Worker real con una base SQLite local.
// Solo escucha en este equipo; por eso puede poner la clave él mismo.
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { localD1 } from './local-d1.mjs';

const root = fileURLToPath(new URL('../web', import.meta.url));
const data = fileURLToPath(new URL('../.data/', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
const port = Number(process.env.PORT) || 4173;
// Las mismas cabeceras que pondrá Cloudflare.
const security = Object.fromEntries((await readFile(join(root, '_headers'), 'utf8')).split(/\r?\n/)
  .filter(line => /^\s+\S/.test(line)).map(line => line.trim().split(/:\s(.*)/s).slice(0, 2)));
mkdirSync(data, { recursive: true });
const env = { DB: localD1(process.env.DB_FILE ?? join(data, 'local.sqlite')), APP_KEY: process.env.PEDIR_CLAVE || randomUUID() };

async function api(request, response) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const { connection, ...headers } = request.headers;
  const result = await worker.fetch(new Request(new URL(request.url, `http://${request.headers.host}`), {
    method: request.method, headers: { ...headers, ...(!process.env.PEDIR_CLAVE && { authorization: `Bearer ${env.APP_KEY}` }) },
    body: chunks.length ? Buffer.concat(chunks) : undefined,
  }), env);
  response.writeHead(result.status, Object.fromEntries(result.headers)).end(Buffer.from(await result.arrayBuffer()));
}

createServer(async (request, response) => {
  try {
    // Evita que otra web llegue a este servidor con un dominio que apunte a 127.0.0.1.
    if (!/^(localhost|127\.0\.0\.1):\d+$/.test(request.headers.host ?? '')) throw Error('Host no permitido');
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (path.startsWith('/api/')) return await api(request, response);
    const file = normalize(join(root, path === '/' ? 'index.html' : path));
    if (!file.startsWith(root + sep)) throw Error('Fuera de la carpeta');
    const body = await readFile(file);
    response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store', ...security }).end(body);
  } catch { if (!response.headersSent) response.writeHead(404).end('No encontrado'); }
}).listen(port, '127.0.0.1', () => console.log(`Peysu.fy: http://localhost:${port}`));
