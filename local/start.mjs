import { createServer } from 'node:http';
import { createReadStream, readdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
};
const files = new Map([['/', 'www/index.html']]);
for (const f of readdirSync('www', { recursive: true }))
  if (types[extname(f)]) files.set('/' + f.replaceAll('\\', '/'), 'www/' + f);
const port = 47831;
const host = '127.0.0.1:' + port;
const url = 'http://' + host + '/';
const server = createServer((req, res) => {
  if (req.headers.host !== host || req.method !== 'GET') {
    res.writeHead(403);
    res.end();
    return;
  }
  let path = req.url.split('?')[0];
  if (path === '/api/config' || path === '/api/billing') path += '.json';
  const file = files.get(path);
  if (!file) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.setHeader('Content-Type', types[extname(file)]);
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  createReadStream(file)
    .on('error', () => res.destroy())
    .pipe(res);
});
server.on('error', () => {
  console.error('Port 47831 is unavailable. Close any running Veyra Local window and try again.');
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => {
  console.log('Veyra Local  ' + url + '\nKeep this window open. Press Ctrl+C to stop.');
  if (process.argv.includes('--no-open')) return;
  const command =
    process.platform === 'win32'
      ? 'explorer.exe'
      : process.platform === 'darwin'
        ? 'open'
        : 'xdg-open';
  spawn(command, [url], { stdio: 'ignore' }).on('error', () =>
    console.log('Open ' + url + ' in your browser.'),
  );
});
