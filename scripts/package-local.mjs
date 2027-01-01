import { build } from 'esbuild';
import { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const version = JSON.parse(readFileSync('package.json','utf8')).version;
if (!/^\d+\.\d+\.\d+(?:-beta\.\d+)?$/.test(version) || JSON.parse(readFileSync('public/release.json','utf8')).version!==version) throw Error('Package and release versions must match');
const root = 'dist/Veyra-Local';
rmSync(root, { recursive: true, force: true });
mkdirSync(root, { recursive: true });
cpSync('local', root, { recursive: true });
copyFileSync('LICENSE', root + '/LICENSE');
writeFileSync(root + '/VERSION.txt', version + '\n');
const www = root + '/www';
cpSync('public', www, { recursive: true, filter: (f) => !f.endsWith('.zip') });
writeFileSync(www + '/client.css', ['app/globals.css', 'app/provider-studio.css', 'app/studio-home.css', 'app/workspace-refresh.css', 'app/studio-suite.css']
  .map(path => readFileSync(path, 'utf8')).join('\n'));
await build({
  bundle: true,
  jsx: 'automatic',
  minify: true,
  legalComments: 'external',
  define: { 'process.env.NODE_ENV': '"production"' },
  entryPoints: ['app/portable.tsx'],
  outfile: www + '/client.js',
});
const data = await build({
  entryPoints: ['app/shared.ts', 'app/plans.ts'],
  bundle: true,
  write: false,
  outdir: 'dist/portable-data',
  format: 'esm',
});
const [shared, plans] = await Promise.all(
  data.outputFiles.map(
    (f) => import('data:text/javascript;base64,' + Buffer.from(f.text).toString('base64')),
  ),
);
mkdirSync(www + '/api');
writeFileSync(
  www + '/api/config.json',
  JSON.stringify({ brand: shared.defaults, admin: false, scope: 'local', cloud: false }),
);
writeFileSync(www + '/api/billing.json', JSON.stringify(plans.initial));
rmSync('dist/Veyra-Local.zip', { force: true });
execFileSync('zip', ['-q', '-r', 'Veyra-Local.zip', 'Veyra-Local'], { cwd: 'dist' });

const hash = createHash('sha256').update(readFileSync('dist/Veyra-Local.zip')).digest('hex');
writeFileSync('dist/Veyra-Local.zip.sha256', hash + '  Veyra-Local.zip\n');
