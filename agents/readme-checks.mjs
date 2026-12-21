// Fixed checks on text only. Never interpret instructions, links or code from a README.
export function publicationProblem(text) {
  if (!text.trim()) return 'Add content before publishing an empty README.';
  if (!text.isWellFormed()) return 'Replace invalid Unicode characters before publishing.';
  const marker = text.split('\n').findIndex(line => /^(?:<{7,}|>{7,}|\|{7,})(?:\s|$)/.test(line));
  if (marker >= 0) return 'Resolve the conflict marker on line ' + (marker + 1) + ' before publishing.';
  return '';
}
