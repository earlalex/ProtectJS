import { build } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const entryPoint = resolve(rootDir, 'src/protect.js');
const distDir = resolve(rootDir, 'dist');
const legacyJsDir = resolve(rootDir, 'js');

mkdirSync(distDir, { recursive: true });
mkdirSync(legacyJsDir, { recursive: true });

const banner = `/*! ProtectJS v2.0.0 | (c) Earl Alexander | MIT License */`;

// 1. ES Module build
await build({
  entryPoints: [entryPoint],
  outfile: resolve(distDir, 'protect.esm.js'),
  format: 'esm',
  platform: 'neutral',
  target: ['es2020'],
  bundle: true,
  sourcemap: true,
  banner: { js: banner },
});

// 2. CommonJS build
await build({
  entryPoints: [entryPoint],
  outfile: resolve(distDir, 'protect.cjs'),
  format: 'cjs',
  platform: 'node',
  target: ['es2020'],
  bundle: true,
  sourcemap: true,
  banner: { js: banner },
});

// 3. Minified Universal Browser IIFE bundle (attaches globalThis.__Protect__)
await build({
  entryPoints: [entryPoint],
  outfile: resolve(distDir, 'protect.min.js'),
  format: 'iife',
  globalName: 'ProtectJS',
  platform: 'browser',
  target: ['es2020'],
  bundle: true,
  minify: true,
  sourcemap: true,
  banner: { js: banner },
});

// Keep legacy js/protect.min.js (+ source map) synchronized so existing `<script src="js/protect.min.js">` tags work
copyFileSync(
  resolve(distDir, 'protect.min.js'),
  resolve(legacyJsDir, 'protect.min.js')
);
copyFileSync(
  resolve(distDir, 'protect.min.js.map'),
  resolve(legacyJsDir, 'protect.min.js.map')
);

// Report bundle size metrics
const artifacts = [
  'dist/protect.esm.js',
  'dist/protect.cjs',
  'dist/protect.min.js',
  'js/protect.min.js',
];

console.log('\nProtectJS Build Complete:\n');
for (const relPath of artifacts) {
  const fullPath = resolve(rootDir, relPath);
  const raw = readFileSync(fullPath);
  const gz = gzipSync(raw);
  const rawKB = (statSync(fullPath).size / 1024).toFixed(2);
  const gzKB = (gz.length / 1024).toFixed(2);
  console.log(`  ${relPath.padEnd(24)} ${rawKB.padStart(6)} KB  (gzip: ${gzKB} KB)`);
}
console.log('');
