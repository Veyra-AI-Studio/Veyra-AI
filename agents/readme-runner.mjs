import { publicationProblem } from './readme-checks.mjs';
import { verifyReadmePreview } from './readme-patch.mjs';

// This program receives only bounded README data on stdin. No repository code runs.
if (!process.permission || ['fs.write', 'child', 'worker', 'addons'].some(scope => process.permission.has(scope)))
  process.exit(2);
let input = '';
process.stdin.setEncoding('utf8');
for await (const chunk of process.stdin) {
  input += chunk;
  if (input.length > 600_000) process.exit(2);
}
const { path, text, draft, patch } = JSON.parse(input);
const source = { path, text };
const passed = verifyReadmePreview(source, source, draft, patch) === 'verified' && !publicationProblem(draft);
process.stdout.write(passed ? 'pass' : 'fail');
