# Windows release verification

Download only from the project's official GitHub Releases page. Until a trusted certificate is available, Windows binaries are unsigned. A checksum verifies integrity against the published checksum, not publisher identity. Do not disable SmartScreen or antivirus.

## Verify a download

In PowerShell, run `Get-FileHash -Algorithm SHA256 -LiteralPath .\Veyra-Local.exe` (replace the filename with the actual downloaded asset). Compare the complete hash with the checksum published for that exact release. If it differs, do not run the file.

## Maintainer release gate

- Build from the exact public release tag in GitHub Actions.
- Inventory actual archive and executable contents, including embedded runtime, scripts, assets, models and notices.
- Verify licenses and redistribution terms for every included component; retain required notices.
- Generate SHA-256 checksums from the final artifacts and retain CI provenance.
- Test on a clean Windows environment, including installation, startup, removal and upgrade.
- Publish the CI run link and exact source revision alongside the release.
- Clearly label unsigned binaries until trusted signing is available.

This checklist is not evidence that any particular release has passed these checks.
