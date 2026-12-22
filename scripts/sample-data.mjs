// Regenera los datos de ejemplo del prototipo (música con licencia Creative Commons).
import { writeFile } from 'node:fs/promises';
import { loadItem } from '../prototype/js/archive.js';

const ids = ['DWK123', 'DWK149', 'foot149', 'mia049', 'kzz002', 'badpanda018', '001netlabel-jazz-01-recorcholis', 'MIXG032'];
const albums = await Promise.all(ids.map(id => loadItem(id)));
await writeFile(new URL('../prototype/data/sample.json', import.meta.url), JSON.stringify(albums, null, 1) + '\n');
for (const a of albums) console.log(`${a.title} · ${a.artist} · ${a.year} · ${a.tracks.length} · ${a.cover}\n   ${a.tracks.slice(0, 3).map(t => `${t.title} [${t.artist}] ${t.duration}`).join(' / ')}`);
