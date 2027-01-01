import { build } from 'esbuild';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

import { mkdirSync } from 'node:fs';
mkdirSync('dist', { recursive: true });
writeFileSync('dist/client.css', ['app/globals.css', 'app/provider-studio.css', 'app/studio-home.css', 'app/workspace-refresh.css', 'app/trading-portal.css', 'app/account-portal.css', 'app/studio-suite.css']
  .map(path => readFileSync(path, 'utf8')).join('\n'));
await build({
  entryPoints: ['app/client.tsx'],
  bundle: true,
  jsx: 'automatic',
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  outfile: 'dist/client.js',
});
await build({
  entryPoints: ['api.ts'],
  platform: 'node',
  packages: 'external',
  bundle: true,
  format: 'esm',
  outfile: 'dist/api.mjs',
  define: { 'import.meta.env.DEV': 'false' },
  alias: { 'cloudflare:workers': './runtime.mjs' },
});

// Only extract browser runtime files after verifying the pinned package.
const file = 'dist/huggingface-transformers-3.8.1.tgz';
// npm is a shell script on some platforms and a .cmd shim on Windows. A .cmd cannot
// be spawned without a shell, and shell: true with an argument array raises DEP0190,
// so build one quoted command line for Windows and keep the argv form elsewhere.
const packArgs = [
  'pack',
  '@huggingface/transformers@3.8.1',
  '--ignore-scripts',
  '--silent',
  '--pack-destination',
  'dist',
];
if (process.platform === 'win32')
  execFileSync(
    [process.env.ComSpec || 'cmd.exe', '/d', '/s', '/c',
      ['npm.cmd', ...packArgs.map((a) => '"' + a.replaceAll('"', '""') + '"')].join(' ')].join(' '),
    { shell: true, windowsVerbatimArguments: true },
  );
else execFileSync('npm', packArgs);
if (
  createHash('sha256').update(readFileSync(file)).digest('hex') !==
  '207714c36765b87accfd9b7b0672c3505805af97140990e0d9f8ac6e3cd5471e'
)
  throw Error('Unexpected engine archive');
execFileSync('tar', [
  '-xzf',
  file,
  '--strip-components=2',
  '-C',
  'public/engine',
  'package/dist/transformers.min.js',
  'package/dist/ort-wasm-simd-threaded.jsep.mjs',
  'package/dist/ort-wasm-simd-threaded.jsep.wasm',
]);
rmSync(file);
