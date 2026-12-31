# Peysu.fy

Biblioteca musical privada para dos perfiles. Reproduce audio de Archive.org y
otros enlaces, y sincroniza la colección. Funciona en Cloudflare Workers con D1.

## Estructura

| Ruta | Contenido |
|---|---|
| `src/worker.js` | Sesión, biblioteca, favoritas e historial |
| `src/social.js` | Actividad en vivo, escuchar juntos, envíos y resumen |
| `web/` | Interfaz; Cloudflare la sirve como archivos |
| `web/js/library.js` | Formato de la biblioteca y operaciones sobre ella |
| `web/js/store.js` | Carga, guardado y conflictos con el otro perfil |
| `db/schema.sql` | Tabla del catálogo; las demás las crea el Worker |
| `web/js/genre.js` | Género de cada canción |
| `web/js/theme.js` | Colores elegidos, con texto siempre legible |
| `web/js/mascot-avatar.js` | Dibujos y medidas de las mascotas |
| `web/js/mascot-dances.js` | Coreografías y qué baile y ropa va con cada género |
| `web/js/mascot-props.js` | Instrumentos, objetos y ropa |
| `web/js/mascot-rig.js` | Esqueleto: codos, rodillas, pies y manos |
| `web/js/mascot-companion.js` | Qué baile o reacción toca en cada momento |
| `web/mascots.css` | Colores y detalles de las mascotas |
| `test/` | Pruebas de la API, la biblioteca y el reproductor |

## Desarrollo local

Requiere Node 22.13 o posterior.

```sh
npm install
npm run dev   # http://localhost:4173
```

Usa el Worker real con una base local en `.data/`, independiente de la de
producción, y entra sin pedir la clave.

Cada canción guardada es de los dos perfiles o, si tiene `owner`, solo de uno.

## Pruebas

```sh
npm test
```

## Publicar

Cloudflare publica cada cambio que llega a `main`. A mano: `npm run deploy`.

Copia de la base (contiene datos privados, guárdala fuera del repositorio):

```sh
npm run wrangler -- login
npm run wrangler -- d1 export space-jam-db --remote --output=respaldo.sql
```

En una instalación nueva, además:

```sh
npm run wrangler -- d1 execute DB --remote --file=db/schema.sql
npm run wrangler -- secret put APP_KEY   # mínimo 24 caracteres
```
