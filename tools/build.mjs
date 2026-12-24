// Bundles src/ and assets/ into one self-contained index.html that opens straight from disk.
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';

const { outputFiles } = await build({
  entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, outdir: 'out', legalComments: 'none',
  loader: { '.glb': 'binary', '.webp': 'dataurl', '.woff2': 'binary', '.mp3': 'binary' },
});
const pick = ext => outputFiles.find(f => f.path.endsWith(ext)).text;
const version = `v${JSON.parse(readFileSync('package.json', 'utf8')).version}, built ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`;
const html = readFileSync('src/index.html', 'utf8')
  .replace('<!--VERSION-->', version)
  .replace('/*CSS*/', () => pick('.css'))
  .replace('/*JS*/', () => pick('.js').replaceAll('</script', '<\\/script'));
writeFileSync('index.html', html);
console.log(`index.html ${version}, ${(html.length / 1e6).toFixed(1)} MB`);
