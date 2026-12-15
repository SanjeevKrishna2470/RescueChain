import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const outDir = path.resolve('dist-electron');
fs.mkdirSync(outDir, { recursive: true });

await esbuild.build({
  entryPoints: ['electron/main.ts', 'electron/preload.ts'],
  outdir: outDir,
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  external: ['electron'],
  outExtension: { '.js': '.cjs' },
  sourcemap: false,
});

console.log('[build-electron] Compiled main.cjs and preload.cjs');
