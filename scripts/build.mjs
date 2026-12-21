import { build } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const entryPoint = resolve(rootDir, 'src/protect.js');
const noopEntry = resolve(rootDir, 'src/noop.js');
const boundaryEntry = resolve(rootDir, 'src/boundary.js');
const signalsEntry = resolve(rootDir, 'src/signals.js');
const distDir = resolve(rootDir, 'dist');
const legacyJsDir = resolve(rootDir, 'js');

mkdirSync(distDir, { recursive: true });
mkdirSync(legacyJsDir, { recursive: true });

const banner = `/*! ProtectJS v3.2.0 | (c) Earl Alexander | MIT License */`;

// 1. Full Engine — ESM, Minified ESM (for zero-build browser apps), CJS, Minified Browser IIFE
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

await build({
  entryPoints: [entryPoint],
  outfile: resolve(distDir, 'protect.esm.min.js'),
  format: 'esm',
  platform: 'neutral',
  target: ['es2020'],
  bundle: true,
  minify: true,
  sourcemap: true,
  banner: { js: banner },
});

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

// 2. Zero-Overhead Production Strip Entry (`protectjs/noop`)
await build({
  entryPoints: [noopEntry],
  outfile: resolve(distDir, 'protect.noop.esm.js'),
  format: 'esm',
  platform: 'neutral',
  target: ['es2020'],
  bundle: true,
  minify: true,
  banner: { js: banner },
});

await build({
  entryPoints: [noopEntry],
  outfile: resolve(distDir, 'protect.noop.cjs'),
  format: 'cjs',
  platform: 'node',
  target: ['es2020'],
  bundle: true,
  minify: true,
  banner: { js: banner },
});

// 3. Pure Boundary-Only Entry (`protectjs/boundary` — zero signals, zero class wrappers)
await build({
  entryPoints: [boundaryEntry],
  outfile: resolve(distDir, 'protect.boundary.esm.js'),
  format: 'esm',
  platform: 'neutral',
  target: ['es2020'],
  bundle: true,
  minify: true,
  treeShaking: true,
  banner: { js: banner },
});

await build({
  entryPoints: [boundaryEntry],
  outfile: resolve(distDir, 'protect.boundary.cjs'),
  format: 'cjs',
  platform: 'node',
  target: ['es2020'],
  bundle: true,
  minify: true,
  treeShaking: true,
  banner: { js: banner },
});

// 4. Standalone Zero-Proxy Signals Entry (`protectjs/signals` — zero class wrappers, zero schema compiler)
await build({
  entryPoints: [signalsEntry],
  outfile: resolve(distDir, 'protect.signals.esm.js'),
  format: 'esm',
  platform: 'neutral',
  target: ['es2020'],
  bundle: true,
  minify: true,
  treeShaking: true,
  banner: { js: banner },
});

await build({
  entryPoints: [signalsEntry],
  outfile: resolve(distDir, 'protect.signals.cjs'),
  format: 'cjs',
  platform: 'node',
  target: ['es2020'],
  bundle: true,
  minify: true,
  treeShaking: true,
  banner: { js: banner },
});

// Keep legacy js/protect.min.js synchronized
copyFileSync(resolve(distDir, 'protect.min.js'), resolve(legacyJsDir, 'protect.min.js'));
copyFileSync(resolve(distDir, 'protect.min.js.map'), resolve(legacyJsDir, 'protect.min.js.map'));

const artifacts = [
  'dist/protect.esm.js',
  'dist/protect.esm.min.js',
  'dist/protect.cjs',
  'dist/protect.min.js',
  'dist/protect.noop.esm.js',
  'dist/protect.boundary.esm.js',
  'dist/protect.signals.esm.js',
  'js/protect.min.js',
];

console.log('\nProtectJS v3.2.0 Build Complete:\n');
for (const relPath of artifacts) {
  const fullPath = resolve(rootDir, relPath);
  const raw = readFileSync(fullPath);
  const gz = gzipSync(raw);
  const rawKB = (statSync(fullPath).size / 1024).toFixed(2);
  const gzKB = (gz.length / 1024).toFixed(2);
  console.log(`  ${relPath.padEnd(30)} ${rawKB.padStart(6)} KB  (gzip: ${gzKB} KB)`);
}
console.log('');
