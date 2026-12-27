import fs from 'node:fs';
import path from 'node:path';

const browserDir = path.resolve('dist/space-gallery/browser');
const rootHtmlPath = path.join(browserDir, 'index.html');

if (!fs.existsSync(browserDir) || !fs.existsSync(rootHtmlPath)) {
  process.exit(0);
}

const files = fs.readdirSync(browserDir).filter((f) => /^chunk-[A-Z0-9]+\.js$/i.test(f));
let globeRuntimeChunk = null;

for (const file of files) {
  const code = fs.readFileSync(path.join(browserDir, file), 'utf8');
  if (code.includes('satellite-streets-v12')) {
    globeRuntimeChunk = file;
    break;
  }
}

if (!globeRuntimeChunk) {
  process.exit(0);
}

const runtimeCode = fs.readFileSync(path.join(browserDir, globeRuntimeChunk), 'utf8');
const depChunks = Array.from(runtimeCode.matchAll(/\.\/(chunk-[A-Z0-9]+\.js)/g)).map((m) => m[1]);
const preloadOrder = Array.from(new Set([...depChunks, globeRuntimeChunk]));

let html = fs.readFileSync(rootHtmlPath, 'utf8');
const tags = preloadOrder
  .filter((chunk) => !html.includes(`href="${chunk}"`))
  .map((chunk) => `<link rel="modulepreload" href="${chunk}">`)
  .join('');

if (tags) {
  // Inject globe runtime + Three.js preloads only into root `/` HTML so other routes stay lean
  html = html.replace('</head>', `${tags}</head>`);
  fs.writeFileSync(rootHtmlPath, html, 'utf8');
  console.log(`Injected root globe modulepreloads: ${preloadOrder.join(', ')}`);
}
