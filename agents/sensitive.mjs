// Best-effort screening. Never treat absence of a match as approval to publish.
export function looksSensitive(value) {
  return /(?:[rs]k_(?:live|test)_|whsec_|sk-(?:proj-|or-v1-)?|gh[pousr]_|github_pat_|xox[baprs]-)[a-zA-Z0-9_-]{16,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\bBearer\s+[a-zA-Z0-9._~-]{16,}/i.test(value);
}
