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
Get-FileHash -Algorithm SHA256 .\Veyra-Local-1.8.0-beta.2-windows-x64.exe
Get-AuthenticodeSignature .\Veyra-Local-1.8.0-beta.2-windows-x64.exe
```

Compare the SHA-256 with the release's checksum file. A signature result of
`NotSigned` means the binary is not publicly signed; do not interpret a matching
hash as a Windows trust approval.

## Free public signing path

The project intends to evaluate the [SignPath Foundation OSS program](https://signpath.org/)
after publishing its reproducible Windows build. SignPath must independently
approve the application and its [terms](https://signpath.org/terms); no
certificate has been obtained and no affiliation is claimed. A signed release
would identify the actual publisher and signing method on its release page.

Before applying, establish documented contributor and release-approver roles,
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
