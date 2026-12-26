# Code signing policy

## Current status

The Windows Veyra Local executable is an **unsigned testing build** unless the
specific release explicitly states otherwise and Windows reports a valid
Authenticode signature. A SHA-256 checksum verifies file integrity against the
published checksum; it is not a publisher certificate. Unsigned downloads can
trigger Microsoft SmartScreen or Smart App Control. Never disable those
protections or install an unknown publisher certificate to run Veyra.

Use only artifacts linked from the [official GitHub Releases](https://github.com/Veyra-AI-Studio/Veyra-AI/releases).
Verify the matching checksum before opening an artifact:

```powershell
Get-FileHash -Algorithm SHA256 .\Veyra-Local-1.8.0-beta.4-windows-x64.exe
Get-AuthenticodeSignature .\Veyra-Local-1.8.0-beta.4-windows-x64.exe
```

Compare the SHA-256 with the release's checksum file. A signature result of
`NotSigned` means the binary is not publicly signed; do not interpret a matching
hash as a Windows trust approval.

## Free public signing path

The [SignPath Foundation OSS program](https://signpath.org/) is one possible
public signing path. The project has not received approval or a certificate;
no affiliation is claimed. Eligibility is subject to the foundation’s
[terms](https://signpath.org/terms) and independent review. A signed release
would identify the actual publisher and signing method on its release page.

Before requesting signing, establish documented contributor and release-approver roles,
MFA for repository/signing access, review every release, and provide a verified
CI build with correct product/version metadata. The proposed project owner and
release approver is [LowTideCoder](https://github.com/lowtidecoder), subject to
confirmation. Third-party browser runtime libraries remain separately licensed.
No signing request should use unreviewed code, credentials, or locally modified
unsigned artifacts. The local executable serves a loopback-only browser workspace;
no account or cloud model is required. Optional cloud sign-in and selected
network model/provider features use their respective service privacy policies.
The public app privacy policy is at [Veyra Privacy](https://veyra-ai-vn8e.onrender.com/?page=privacy).

A published signature establishes publisher identity and integrity; even a valid
signature does not guarantee SmartScreen reputation. See [Microsoft's Windows
signing options](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options).

## Readiness evidence and remaining gates

The [v1.8.0-beta.4 prerelease](https://github.com/Veyra-AI-Studio/Veyra-AI/releases/tag/v1.8.0-beta.4)
records the exact source revision, checksums, CI build provenance and a Windows
executable launch check. That is evidence for the published beta, not a
signature, a clean-machine installation/upgrade assessment, or proof that
SignPath eligibility has been met. The release remains unsigned.

The source repository uses MIT. Dependency license metadata in the lockfile is
not sufficient to establish the eligibility of the final executable. Before
any signing request:

- Inventory the actual packaged runtime, assets and dependencies and verify
  their licenses, redistribution conditions and applicable notices.
- Review the shipped feature set, privacy behavior, setup and removal
  instructions against the Foundation's published conditions; software
  designed to identify or exploit vulnerabilities or bypass safeguards is
  excluded from the certificate program.
- Confirm the team roles and MFA requirements, restrict signing to reviewed
  CI-built artifacts with correct product/version metadata, and require a
  manual approval for each release.
- Document genuine public use, maintenance and independent feedback. Published
  releases alone do not establish sufficient reputation.

To verify a downloaded executable against its exact release checksum with the
repository helper, use:

```powershell
./scripts/verify-windows-release.ps1 -Artifact .\Veyra-Local-1.8.0-beta.4-windows-x64.exe -ChecksumFile .\Veyra-Local-1.8.0-beta.4-windows-x64.exe.sha256
```

This reports Authenticode status as well as comparing SHA-256. Use
`-RequireTrustedSignature` when a release is explicitly claimed to have a valid
trusted signature. Do not bypass a failed verification.
