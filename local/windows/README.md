# Standalone Windows x64 launcher

Veyra Local uses a single executable that embeds the reviewed local browser app.
No Node.js or Go installation is required to **run** the executable. It starts an
IPv4 loopback-only HTTP server at `127.0.0.1:47831` and opens the default browser.
Keep the console open while using Veyra; press Ctrl+C to stop. No local account
or credential material is included. Optional cloud sign-in opens the hosted
site separately; the launcher does not transfer local browser data to it.
The browser may still need to download model files following the app's existing
user-facing model flow.

## Build from source

Install Go 1.23+ from https://go.dev/dl/ and verify its distribution checksum.
Use the same reviewed local build that produces the ZIP:

```sh
npm ci
npm run build
npm run package:local
node scripts/build-windows.mjs
```

The compiler can be overridden with `GO_BINARY` (use an absolute Go compiler
path). This command cross-builds Windows amd64 with the Go standard library only,
without fetching Go modules. It embeds a fixed allowlist of public assets and
checks the local release and guest config. The outputs are
`dist/Veyra-Local-windows-x64.exe` and its adjacent `.sha256` file. For a Linux
smoke build only, set `VEYRA_LAUNCHER_TEST_NATIVE=1` and supply a native output
filename as the second argument.

The executable is **unsigned** until a verified publisher applies Authenticode
signing using its own certificate. SHA-256 verifies file integrity, not publisher
identity or safety, and should be regenerated after signing. Windows may display
a SmartScreen warning. Do not bypass system security warnings or claim official
Windows trust without a verified signature. Test a release on actual Windows
before labeling it production-ready.

Veyra's MIT license and Go's license and patent text are embedded in the launcher
and available over its local server at `/LICENSE-VEYRA.txt`, `/LICENSE-GO.txt`,
and `/PATENTS-GO.txt`. The bundled browser asset licenses are also preserved.

The Windows binary includes an actual PE VERSIONINFO resource containing
ProductName (Veyra Local), ProductVersion, FileVersion and publisher-neutral
description fields. If ImageMagick is installed on the build machine, the
existing Veyra logo is converted to a 256×256 PNG icon and embedded in the PE
icon group. The resource generator is deterministic source code and does not
depend on a third-party resource compiler; missing ImageMagick omits only the
icon, not VERSIONINFO.
