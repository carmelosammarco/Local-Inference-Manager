# Standalone Worker distribution

[Plugin manual](README.md#external-compute) · [Worker installation](https://github.com/carmelosammarco/Local-Inference-Manager/blob/main/worker/README.md) · [License inventory](https://github.com/carmelosammarco/Local-Inference-Manager/blob/main/docs/LICENSES.md)

**LIM 6.1.3** includes an integrated llama.cpp Worker role for Macs running Harness. **LIM Worker 1.0.3** is a separate desktop app for contributors without Harness. Its installers are distributed as [release assets](https://github.com/carmelosammarco/Local-Inference-Manager/releases/tag/lim-v6.1.3). The plugin archive contains no standalone installer.

## Verify the package

Compare the download with the matching entry in `SHA256SUMS`. The plugin, DMG, DEB, AppImage, installer and portable ZIP each have an independent hash. These files are not publisher-signed. A matching checksum confirms consistency with the trusted manifest.

## What ships with the Worker

The Tauri shell runs the Node bridge and the bundled GGML RPC server. The runtime directory contains the Node license, JavaScript notices, backend source archive and license files, Rust notices and corresponding source packages for reviewed MPL crates. AppImage adds runtime-specific materials. Windows uses a WebView2 loader and requires a system WebView2 runtime.

For the discovery and pairing code in this plugin, see [bundled RPC notices](drivers/RPC-NOTICES.txt). The separate installers have their own [verification record](https://github.com/carmelosammarco/Local-Inference-Manager/blob/main/docs/VERIFICATION.md). Passing a pairing test verifies the control path. Use the [distribution checks](README.md#distribution-and-telemetry) to test work on a second machine.
