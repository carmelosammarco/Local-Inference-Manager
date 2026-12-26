# Verification record

## Delivered versions

Local Inference Manager 6.1.3 and LIM Worker 1.0.3. No live Harness settings, shared libraries or installed Worker profiles were changed.

| Area | Result |
|---|---|
| Plugin | 1,480 Node tests, 7 Python tests, 30 loopback cases and a separate Colibrì gateway isolation check passed. The repacked archive matched the original bytes. |
| Worker baseline | Source archive hash, JavaScript syntax, isolated status and quit, locked metadata, license inventory, notice hashes, MPL source checks and a disposable version bump passed. |
| macOS arm64 | Compiled the Metal backend, Tauri app and DMG. Disk image verification passed. Launched the app with a temporary home and observed its Node helper. Pairing with the plugin coordinator module reported MTL0. The local Rust toolchain warned that optional debug stripping failed. The executable was produced and ran. |
| Linux amd64 | Built under Docker x64 emulation. Installed the DEB, tested the 1.0.2 → 1.0.3 upgrade, verified the package and purged it. Both the installed app and extracted AppImage started their Node helper under Xvfb. The virtual session lacked a desktop accessibility bus. |
| AppImage | Fixed assembly to restore the executable header. QEMU ran the official runtime, reported offset 944632 and extracted its filesystem. The default Docker translator rejected the static runtime, including the unmodified upstream executable. No live FUSE mount was tested. |
| Windows x64 | Cross-compiled Tauri and RPC. Extracted the NSIS payload and compared the executable, loader and runtime with the staged files. Wine64 ran the Windows RPC server. The loopback test used a Linux Node bridge and the Windows backend. Wine64 could not run the 32-bit installer launcher. Test installation, WebView2, tray and removal on native Windows. The portable ZIP avoids the installer. |
| Pairing | The actual LIM 6.1.3 coordinator module paired over loopback. Tests verified the comparison code, Ready status, device reporting, exclusive lease, refusal to stop while busy and release after disconnect. CPU was reported for both Linux packages and the Windows RPC executable. |
| GitHub | Checked all four workflow definitions with actionlint. No remote workflow was run. |

## Before a public release

Verify on separate physical computers, including a real model with layers assigned to the donor, sustained generation, cache reuse, network loss and reconnection. These tests did not benchmark performance or verify optional GPU SDKs on Windows or Linux. Check all installer prompts, file signatures, desktop integration and uninstall behavior on the target systems. Hosted builds can use different SDKs and installer tools.
