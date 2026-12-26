#!/usr/bin/env bash
set -euo pipefail

version=$(node -p 'require("./package.json").version')
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || {
  echo "archive-release.sh builds stable releases only; use scripts/archive-beta.sh for a prerelease." >&2
  exit 1
}
bundle="veyra-ai-$version"
output="${1:?provide an output directory}"
mkdir -p "$output"
output=$(cd "$output" && pwd)
archive="$output/$bundle.tar.gz"
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT

# Export exactly the tagged commit, not the runner's working directory.
# Explicit paths keep CI, runner configuration, and local data out of the bundle.
git archive --format=tar --prefix="$bundle/" HEAD -- \
  README.md LICENSE ARCHITECTURE.md CHANGELOG.md CONTRIBUTING.md TRADING.md \
  .env.example .gitignore .dockerignore Dockerfile compose.yaml \
  package.json package-lock.json build.mjs server.mjs accounts.mjs member-pool.mjs member-postgres.mjs member-postgres.test.mjs runtime.mjs updater.mjs updater.test.mjs api.ts \
  agents app companion docs drizzle echo local migrations public scripts | gzip -n > "$archive"
tar -xzf "$archive" -C "$scratch"
(
  cd "$scratch/$bundle"
  [[ $(node -p 'require("./package.json").version') == "$version" ]]
  [[ $(node -p 'require("./public/release.json").version') == "$version" ]]
  [[ ! -e .git && ! -e .github && ! -e .env && ! -e data && ! -e node_modules ]]
  npm ci --no-audit --no-fund
  npm run build
  npm run test:entry
)
(cd "$output" && sha256sum "$bundle.tar.gz" > "$bundle.tar.gz.sha256")
echo "$archive"
