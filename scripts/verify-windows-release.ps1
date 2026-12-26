param(
    [Parameter(Mandatory=$true)][string]$Artifact,
    [Parameter(Mandatory=$true)][string]$ChecksumFile,
    [switch]$RequireTrustedSignature
)
$ErrorActionPreference = 'Stop'
$file = Get-Item -LiteralPath $Artifact
if ($file.PSIsContainer -or $file.Extension -ne '.exe') { throw 'Expected an executable file.' }
$lines = @(Get-Content -LiteralPath $ChecksumFile | Where-Object { $_.Trim() })
if ($lines.Count -ne 1 -or $lines[0] -notmatch '^([a-fA-F0-9]{64})\s+\*?(.+)$') { throw 'Invalid checksum file.' }
$expected = $Matches[1]
if ($Matches[2] -cne $file.Name) { throw 'Checksum filename does not match artifact.' }
$actual = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash
if ($actual -ne $expected) { throw 'SHA-256 mismatch.' }
Write-Output "SHA-256 verified: $actual"
$signature = Get-AuthenticodeSignature -LiteralPath $file.FullName
Write-Output "Authenticode status: $($signature.Status)"
if ($signature.Status -ne 'Valid') {
    if ($RequireTrustedSignature -or $signature.Status -ne 'NotSigned') { throw 'Signature verification failed.' }
    Write-Warning 'Unsigned executable: checksum verification does not establish publisher identity.'
}
