# Veyra 1.8.0-beta.2 release gates

Review candidate only. Do not publish or deploy until the gates below pass.

## Integration

- [x] Port reviewed footer, auth CSS and public page updates into the beta branch.
- [ ] Reconcile branch history with `fix/gateway-footer-responsive-links`; preserve beta-specific CSS and features.
- [ ] Confirm PR #41 is mergeable and review the resulting diff.

## Automated validation

- [ ] Run `npm ci`, `npm run check`, `npm test` and `npm run test:entry` on the reconciled commit.
- [ ] Confirm PR validation passes on Linux and Windows, including Docker guest-access smoke test.
- [ ] Build Local ZIP and Windows x64 executable; verify SHA-256 and artifact provenance.

## Staging and visual QA

- [ ] Check footer and navigation at 320, 375, 768 and 1440 CSS pixels, including keyboard focus and no horizontal overflow.
- [ ] Verify registration, login, logout, username display and account isolation with disposable staging accounts.
- [ ] Verify persistence across restarts before enabling real accounts.
- [ ] Verify Local works without an account; optional Cloud link opens a separate session without sending local secrets.
- [ ] Confirm public links, canonical URLs and legacy billing support on the actual host.
- [ ] Confirm portfolio snapshots and virtual wallet remain separate from real funds; no live brokerage connection is implied.

## Windows and release

- [ ] Smoke test executable on actual Windows. Verify Authenticode before describing it as signed; otherwise label it unsigned.
- [ ] Review release notes, version consistency and checksums.
- [ ] Publish prerelease only after review; retain prior production release for rollback.
- [ ] Deploy separately after staging approval and verify health endpoints.

PRs: [website fixes #40](https://github.com/Veyra-AI-Studio/Veyra-AI/pull/40), [beta #41](https://github.com/Veyra-AI-Studio/Veyra-AI/pull/41).
