#!/usr/bin/env bash
set -euo pipefail
# Execute the workflow's actual Bash blocks against synthetic refs/assets.
# The stub tools deliberately cannot contact the network or publish anything.
root=$(cd "$(dirname "$0")/.." && pwd)
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
workflow="$root/.github/workflows/release-archive.yml"
extract() {
  awk -v name="$1" '
    $0 == "      - name: " name { found=1; next }
    found && /^        run: \|/ { body=1; next }
    body && /^          / { print substr($0,11); next }
    body { exit }
  ' "$workflow"
}
extract "Validate release tag" > "$scratch/validate.sh"
extract "Verify the tag and publish without replacing assets" > "$scratch/publish.sh"
test -s "$scratch/validate.sh" && test -s "$scratch/publish.sh"
bash -n "$scratch/validate.sh"
bash -n "$scratch/publish.sh"
export GITHUB_OUTPUT="$scratch/output" GITHUB_STEP_SUMMARY="$scratch/summary"
export GITHUB_REPOSITORY='Veyra-AI-Studio/Veyra-AI'
export RELEASE_TAG=v1.7.0
bash "$scratch/validate.sh"
grep -Fxq 'tag=v1.7.0' "$GITHUB_OUTPUT"
RELEASE_TAG=v1.8.0-beta.4 bash "$scratch/validate.sh"
grep -Fxq 'tag=v1.8.0-beta.4' "$GITHUB_OUTPUT"
for bad in main refs/heads/main v1.7.0-beta v1.7.0-beta.1.extra 'v1.7.0; echo bad' '--help' 'v1.7.0
tag=evil'; do
  if RELEASE_TAG="$bad" bash "$scratch/validate.sh" >/dev/null 2>&1; then
    echo "Unexpected accepted tag" >&2; exit 1
  fi
done
export RELEASE_COMMIT=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
export TEST_ASSETS='' TEST_TARGET="$RELEASE_COMMIT" TEST_ANNOTATED=0 TEST_UPLOAD="$scratch/uploads"
mkdir -p "$scratch/bin" "$scratch/dist-release"
cat > "$scratch/bin/git" <<'MOCK'
#!/usr/bin/env bash
set -eu
[[ "$1" == ls-remote && "$2" == --tags ]]
if [[ "$TEST_ANNOTATED" == 1 ]]; then
  printf 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\t%s\n' "$4"
  printf '%s\t%s\n' "$TEST_TARGET" "$5"
else
  printf '%s\t%s\n' "$TEST_TARGET" "$4"
fi
MOCK
cat > "$scratch/bin/gh" <<'MOCK'
#!/usr/bin/env bash
set -eu
if [[ "$1 $2" == 'release view' ]]; then printf '%s\n' "$TEST_ASSETS"
elif [[ "$1 $2" == 'release upload' ]]; then
  [[ "$3" == "$RELEASE_TAG" && "$4" == --repo && "$5" == Veyra-AI-Studio/Veyra-AI ]]
  [[ "$6" == "veyra-ai-${RELEASE_TAG#v}.tar.gz" && "$7" == "veyra-ai-${RELEASE_TAG#v}.tar.gz.sha256" && "$#" == 7 ]]
  printf 'upload\n' >> "$TEST_UPLOAD"
else exit 1
fi
MOCK
chmod +x "$scratch/bin/git" "$scratch/bin/gh"
export PATH="$scratch/bin:$PATH"
cd "$scratch"
printf 'synthetic archive\n' > dist-release/veyra-ai-1.7.0.tar.gz
(cd dist-release && sha256sum veyra-ai-1.7.0.tar.gz > veyra-ai-1.7.0.tar.gz.sha256)
bash "$scratch/publish.sh"
TEST_ANNOTATED=1 bash "$scratch/publish.sh"
for existing in veyra-ai-1.7.0.tar.gz veyra-ai-1.7.0.tar.gz.sha256; do
  if TEST_ASSETS="$existing" bash "$scratch/publish.sh" >/dev/null 2>&1; then
    echo 'Existing release asset was not refused' >&2; exit 1
  fi
done
if TEST_TARGET=cccccccccccccccccccccccccccccccccccccccc bash "$scratch/publish.sh" >/dev/null 2>&1; then
  echo 'Changed tag accepted' >&2; exit 1
fi
printf 'tampered' >> dist-release/veyra-ai-1.7.0.tar.gz
if bash "$scratch/publish.sh" >/dev/null 2>&1; then
  echo 'Tampered archive accepted' >&2; exit 1
fi
export RELEASE_TAG=v1.8.0-beta.4
printf 'synthetic beta archive\n' > dist-release/veyra-ai-1.8.0-beta.4.tar.gz
(cd dist-release && sha256sum veyra-ai-1.8.0-beta.4.tar.gz > veyra-ai-1.8.0-beta.4.tar.gz.sha256)
TEST_ANNOTATED=1 bash "$scratch/publish.sh"
if TEST_ASSETS=veyra-ai-1.8.0-beta.4.tar.gz bash "$scratch/publish.sh" >/dev/null 2>&1; then
  echo 'Existing beta asset was not refused' >&2; exit 1
fi
[[ $(wc -l < "$TEST_UPLOAD") == 3 ]]
echo 'Release tag validation, annotated/lightweight refs, immutable assets and checksum checks passed.'
