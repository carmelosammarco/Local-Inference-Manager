# Release notes

## LIM Worker 1.0.3

- Rebuilt the native shell and GGML RPC runtime from the recovered project with locked dependencies. The wire protocol remains 12.0.0.
- Included dependency texts, matching MPL source packages and AppImage runtime source materials. Added inventory and checksum checks.
- Added pairing tests covering exclusive access, refusal to stop a busy Worker and release after disconnect.
- Included an x64 portable Windows package alongside the NSIS installer. Use only one.
- Fixed the AppImage assembly sequence so writing SquashFS cannot erase its executable header.

## Local Inference Manager 6.1.3

The original installer and source files are unchanged. Existing 6.1.3 users can upgrade just the standalone Worker. No change to model libraries or communication profiles is required.
