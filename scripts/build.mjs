// Une HTML, CSS y JS en build/page.js. Deben ir incrustados: la función
// «Copia HTML» de la app clona el documento para que funcione sin servidor.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = async path =>
  (await readFile(new URL(path, root), 'utf8')).replace(/\r\n/g, '\n');

function inline(html, marker, content) {
  if (html.split(marker).length !== 2) throw Error(`Se esperaba un único ${marker} en index.html`);
  return html.replace(marker, () => content);
}

const [template, css, js] = await Promise.all(
  ['src/client/index.html', 'src/client/styles.css', 'src/client/app.js'].map(read),
);
if (/<\/script/i.test(js)) throw Error('app.js no puede contener "</script": cerraría la etiqueta.');

const html = inline(inline(template, '/*__STYLES__*/', css), '/*__APP__*/', js);
await mkdir(new URL('build/', root), { recursive: true });
await writeFile(new URL('build/page.js', root), `export default ${JSON.stringify(html)};\n`);
console.log(`build/page.js: ${(html.length / 1024).toFixed(0)} KB`);
