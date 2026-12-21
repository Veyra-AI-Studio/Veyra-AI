import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Both the source module and the bundled dist/api.mjs live one level below root.
const script = name => fileURLToPath(new URL('../agents/' + name + '.mjs', import.meta.url));
const runner = script('readme-runner');
const flags = ['--permission', '--max-old-space-size=32', '--disallow-code-generation-from-strings',
  ...[runner, script('readme-patch'), script('readme-checks')].map(path => '--allow-fs-read=' + path), runner];

export function runReadmeTests({ path, text, draft, patch }, signal) {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const child = execFile(process.execPath, flags, {
      env: {}, timeout: 3000, killSignal: 'SIGKILL', maxBuffer: 1024, signal,
    }, (error, output) => {
      if (error || !['pass', 'fail'].includes(output)) reject(Error('README runner unavailable'));
      else resolve(output === 'pass');
    });
    child.stdin.on('error', () => reject(Error('README runner input failed')));
    child.stdin.end(JSON.stringify({ path, text, draft, patch }));
  });
}
