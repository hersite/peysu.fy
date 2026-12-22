# Space Jam

Biblioteca musical privada para dos perfiles. Reproduce audio de Archive.org y
otros enlaces, y sincroniza la colección. Funciona en Cloudflare Workers con D1.

## Estructura

| Ruta | Contenido |
|---|---|
| `src/worker.js` | API, sesión y entrega de la página |
| `src/social.js` | Actividad en vivo, escuchar juntos, envíos y resumen |
| `src/client/` | HTML, CSS y JavaScript de la interfaz |
| `scripts/build.mjs` | Incrusta CSS y JS en una sola página (`build/page.js`) |
| `db/schema.sql` | Tabla del catálogo; las demás las crea el Worker |
| `prototype/` | Nueva interfaz en prueba, con datos de ejemplo |
| `prototype/js/mascot-avatar.js` | Dibujos de las mascotas y cuál usa cada perfil |
| `prototype/js/mascot-companion.js` | Comportamiento según volumen, avance y reproducción |
| `test/` | Pruebas de la API y del reproductor |

`build/` se genera: no se edita ni se sube al repositorio.

## Desarrollo local

Requiere Node 22.13 o posterior.

```sh
npm install
cp .dev.vars.example .dev.vars   # y escribe una clave propia
npm run db:local
npm run dev
```

La base local es independiente de la de producción.

## Prototipo de la nueva interfaz

```sh
npm run prototype   # http://localhost:4173
```

La biblioteca se guarda en el navegador. La actividad en vivo, los envíos y el
resumen mensual usan el Worker real con una base local en `.data/`.
`node scripts/sample-data.mjs` regenera los álbumes de ejemplo.

## Pruebas

```sh
npm test
```

## Publicar

La primera vez, completa en `wrangler.toml` el nombre del Worker y los datos de
la base D1 **que ya existen** en Cloudflare, y haz una copia de la base:

```sh
npm run wrangler -- login
npm run wrangler -- d1 export NOMBRE_DE_LA_BASE --remote --output=respaldo.sql
```

El respaldo contiene datos privados: guárdalo fuera del repositorio.

Después:

```sh
npm run deploy
```

En una instalación nueva, además:

```sh
npm run wrangler -- d1 execute DB --remote --file=db/schema.sql
npm run wrangler -- secret put APP_KEY   # mínimo 24 caracteres
```
