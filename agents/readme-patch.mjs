// Browser-only, deterministic unified diff for a bounded plain-text root README.
export const maxReadme = 45_000;
const maxLines = 1000;
const context = 3;
const encoder = new TextEncoder();

function lines(value) {
  if (typeof value !== 'string' || value.length > maxReadme || encoder.encode(value).length > maxReadme)
    throw Error('README text must be at most 45 KB.');
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]|\r(?!\n)/u.test(value))
    throw Error('Use plain text without hidden control characters.');
  const pieces = value.match(/[^\n]*\n|[^\n]+$/g) || [];
  if (pieces.length > maxLines) throw Error('README text must have at most 1,000 lines.');
  return pieces;
}

export function readmePatch(path, original, proposed) {
  if (typeof path !== 'string' || path.trim() !== path || !/^README(?:\.(?:md|markdown|rst|txt|adoc))?$/i.test(path))
    throw Error('Choose a supported root README.');
  // Textareas normalize line endings. Preserve uniformly CRLF source files.
  const old = lines(original);
  if (original.includes('\r\n')) {
    if (/(^|[^\r])\n/.test(original)) throw Error('Mixed line endings are not supported.');
    if (typeof proposed === 'string') proposed = proposed.replace(/\r?\n/g, '\r\n');
  }
  const next = lines(proposed);
  if (original === proposed) return { patch: '', added: 0, removed: 0 };

  // Bounded longest common subsequence. Rows and columns are capped above.
  const width = next.length + 1;
  const table = new Uint16Array((old.length + 1) * width);
  for (let i = old.length - 1; i >= 0; i--) {
    for (let j = next.length - 1; j >= 0; j--) {
      const cell = i * width + j;
      table[cell] = old[i] === next[j]
        ? 1 + table[cell + width + 1]
        : Math.max(table[cell + width], table[cell + 1]);
    }
  }

  const ops = [];
  let added = 0;
  let removed = 0;
  for (let i = 0, j = 0; i < old.length || j < next.length;) {
    if (i < old.length && j < next.length && old[i] === next[j]) {
      ops.push({ type: ' ', line: old[i], i, j });
      i++; j++;
    } else if (i < old.length && (j === next.length || table[(i + 1) * width + j] >= table[i * width + j + 1])) {
      ops.push({ type: '-', line: old[i], i, j });
      i++; removed++;
    } else {
      ops.push({ type: '+', line: next[j], i, j });
      j++; added++;
    }
  }

  const hunks = [];
  ops.forEach((op, i) => {
    if (op.type === ' ') return;
    const start = Math.max(0, i - context);
    const end = Math.min(ops.length, i + context + 1);
    const last = hunks.at(-1);
    if (last && start <= last.end) last.end = end;
    else hunks.push({ start, end });
  });
  const renderLine = ({ type, line }) => type + line + (line.endsWith('\n') ? '' : '\n\\ No newline at end of file\n');
  let patch = 'diff --git a/' + path + ' b/' + path + '\n--- a/' + path + '\n+++ b/' + path + '\n';
  for (const { start, end } of hunks) {
    const chunk = ops.slice(start, end);
    const before = chunk.filter((op) => op.type !== '+').length;
    const after = chunk.filter((op) => op.type !== '-').length;
    const { i, j } = ops[start];
    patch += '@@ -' + (i + Number(before > 0)) + ',' + before + ' +' + (j + Number(after > 0)) + ',' + after + ' @@\n';
    patch += chunk.map(renderLine).join('');
  }
  return { patch, added, removed };
}

// Preserve exact raw patch separately for downloads. This is only a display projection.
export function reviewRows(patch) {
  if (!patch) return [];
  let old = 0;
  let next = 0;
  let hunk = false;
  return patch.split('\n').slice(0, -1).map((text) => {
    const range = /^@@ -(\d+),\d+ \+(\d+),\d+ @@$/.exec(text);
    if (range) {
      old = Number(range[1]);
      next = Number(range[2]);
      hunk = true;
      return { kind: 'hunk', text };
    }
    if (!hunk) return { kind: 'file', text };
    const code = text.slice(1).replace(/\r$/, '');
    if (text[0] === '+') return { kind: 'add', text: code, old: null, next: next++ };
    if (text[0] === '-') return { kind: 'remove', text: code, old: old++, next: null };
    if (text[0] === ' ') return { kind: 'context', text: code, old: old++, next: next++ };
    return { kind: 'note', text };
  });
}
