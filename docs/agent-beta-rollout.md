# Agent Mode rollout

Agent Mode is part of the regular build since 1.7.0. A GitHub prerelease is a standalone review build and is not a live deployment. Test it with a disposable account and a separate data directory or volume first.

## Verify a staging install

1. From the GitHub release, download the archive and checksum and verify the checksum before extracting; every release carries them, stable tags included. Or clone the repository and check out the tag. Open the new folder and run `npm ci`, `npm run build` and `npm run test:entry` with Node.js 24. The integration checks start their own temporary servers.
2. Start without secrets or optional integrations. Check sign-in, existing chat and the Agent settings panel. Configure one tool-capable provider in staging and verify multiple tool calls, streaming, cancellation, and tool history. Use a temporary chat to check that preferences and server run history are skipped.
3. Test GitHub read access against one public repository. Verify that a stale README draft is rejected. If testing real publication, use a disposable repository and a token scoped only to it. Inspect the branch, patch and draft pull request, and confirm no write occurs without approval. Do not test with production credentials.
4. Leave daily paid tasks, fallback, publishing and Echo disabled until their individual checks pass. Set provider-side spending limits before enabling scheduled model calls. Verify two test accounts cannot see each other's agents, memory, schedules or logs.
5. Back up persistent data before upgrading a live instance. Keep the pre-upgrade backup and exact previous release together. If staging or production fails after a database migration, restore to a separate volume and verify it with the previous app version before switching traffic. Do not run older code against a migrated production volume without checking compatibility.

A prerelease does not confirm production credentials, OAuth, or a real GitHub write. Record those results separately before promoting a stable release.

## GitHub Releases, npm and GitHub Packages

- **Veyra AI** is a self-hosted app. Its package is marked private to prevent accidental npm publication. Install it from GitHub Releases, not an npm registry.
- **Veyra Support** is a separate installable SDK in [veyra-api](https://github.com/lowtidecoder/veyra-api). For public installations, use `npm install @lowtidecoder/veyra-support@1.0.0` from npmjs.org. The SDK is not the service that answers HTTP requests.
- **GitHub Packages** is an optional separate registry. For a mirror, create a manually triggered workflow in **veyra-api**, not this app. Grant just `contents: read` and `packages: write`; use its built-in `GITHUB_TOKEN`, set the registry to `https://npm.pkg.github.com` in that job only, and publish an explicitly selected, tested SDK tag. Keep the SDK's lowercase scope and its repository metadata. Review the generated tarball before publishing and inspect package visibility afterward. Do not commit tokens or switch the project's default npm registry. For details and authentication requirements see [GitHub's npm registry guide](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-npm-registry).
