[LIM home](../README.md) / [Distributed inference](../docs/DISTRIBUTED-INFERENCE.md) / Worker

# LIM Worker 1.0.4

Offer a computer to a paired llama.cpp RPC coordinator in Local Inference Manager. The Worker has its own tray application. No DeepSeek Harness installation, model download or cloud account is required on a donor.

[Installation](#installation) · [Pair a computer](#pair-a-computer) · [Resource settings](#resource-settings) · [Build guide](../docs/BUILD.md) · [Test record](../docs/VERIFICATION.md)

[<img src="../docs/assets/screenshots/worker.png" width="100%" alt="LIM Worker ready to share with a coordinator, showing pairing and resource controls">](../docs/assets/screenshots/worker.png)

*Example device and network details. Select the screenshot for full resolution.*

**Which computer runs what?** Use Harness and LIM on the Mac where you chat. Install the Worker on the computer lending resources. Keep the GGUF on the Mac. For an EXO cluster, follow the [EXO guide](../docs/engines/EXO.md) instead.

## Installation

[Mac DMG](https://github.com/carmelosammarco/Local-Inference-Manager/releases/download/lim-v6.2.0/LIM-Worker-1.0.4-mac-arm64.dmg) · [Linux DEB](https://github.com/carmelosammarco/Local-Inference-Manager/releases/download/lim-v6.2.0/LIM-Worker-1.0.4-linux-amd64.deb) · [Linux AppImage](https://github.com/carmelosammarco/Local-Inference-Manager/releases/download/lim-v6.2.0/LIM-Worker-1.0.4-linux-x86_64.AppImage) · [Windows installer](https://github.com/carmelosammarco/Local-Inference-Manager/releases/download/lim-v6.2.0/LIM-Worker-1.0.4-windows-x64.exe) · [Windows ZIP](https://github.com/carmelosammarco/Local-Inference-Manager/releases/download/lim-v6.2.0/LIM-Worker-1.0.4-windows-x64-portable.zip) · [SHA256SUMS](https://github.com/carmelosammarco/Local-Inference-Manager/releases/download/lim-v6.1.3/SHA256SUMS)

Quit the previous Worker from its tray menu before upgrading. Closing the window hides it. Stop sharing first if a coordinator is active. Check the SHA256SUMS file before installing. The packages have no publisher signing certificate. A checksum verifies file integrity against a trusted copy of the list.

### macOS on Apple silicon

Open `LIM-Worker-1.0.4-mac-arm64.dmg`, drag LIM Worker to Applications and launch the installed copy. macOS may require approval for an unnotarized build. If the Mac already has Harness and LIM, you can instead select the built-in Worker role under llama.cpp → Cluster. Do not start both.

### Debian, Ubuntu and Linux Mint on x86-64

Save the DEB and SHA256SUMS in the same directory. Open a terminal there. Run the checksum command first and confirm the DEB is listed as **OK** before continuing.

```sh
sha256sum --ignore-missing -c SHA256SUMS
stage=$(mktemp -d)
chmod 755 "$stage"
sudo install -m 644 ./LIM-Worker-1.0.4-linux-amd64.deb "$stage/lim-worker.deb"
sudo apt install "$stage/lim-worker.deb"
sudo rm "$stage/lim-worker.deb"
rmdir "$stage"
```

The staging directory gives the apt sandbox access without opening your private download directory. The install command copies the file with read permissions. The apt command registers the application and resolves system dependencies. Launch LIM Worker from the desktop menu. To uninstall, quit the application and run `sudo apt remove lim-worker`.

### Linux AppImage

Keep the executable in a permanent location before enabling login startup. This is a thin package. It uses host GTK 3, WebKitGTK 4.1, Ayatana AppIndicator, OpenMP and compatible system libraries. The release workflow builds on Ubuntu 24.04. Verify compatible system libraries on your distribution.

```sh
chmod +x LIM-Worker-1.0.4-linux-x86_64.AppImage
./LIM-Worker-1.0.4-linux-x86_64.AppImage
```

If mounting is unavailable, extract into an empty working directory with `./LIM-Worker-1.0.4-linux-x86_64.AppImage --appimage-extract` and launch `APPDIR="$PWD/squashfs-root" ./squashfs-root/AppRun`. Keep the extracted directory together. Disable login startup before removing the file or directory.

### Windows x64

Use Windows 10 or 11 x64 with the Microsoft Edge WebView2 Runtime. Run `LIM-Worker-1.0.4-windows-x64.exe` as the intended user. The NSIS installer installs the 64-bit application. The per-user installation is listed in Installed apps.

Alternatively, extract the complete portable ZIP into a permanent directory and open `lim-worker.exe`. Keep WebView2Loader.dll and runtime beside it. Do not run directly from the ZIP viewer. To check a file, run `Get-FileHash .\\LIM-Worker-1.0.4-windows-x64.exe -Algorithm SHA256` in PowerShell and compare with SHA256SUMS.

## Pair a computer

1. Connect the coordinator and donor to the same trusted private network. Keep the donor awake. Do not forward RPC ports to the internet.
2. On the donor, open LIM Worker. Keep the default runtime for the first test. Choose **Start sharing**, inspect the devices, then choose **Allow pairing**. The pairing window lasts two minutes.
3. On the Mac open Local Inference Manager → llama.cpp → Cluster. Use a build with RPC enabled and select a coordinator role. Discover the donor or enter its displayed private IPv4 address. The default Worker port is TCP 50491.
4. Compare the code on both screens. Approve only the intended peer and confirm on the Mac. Select the paired Worker and start with automatic distribution.
5. Load a small GGUF first. Check the device, connection state and actual activity while generating. Ready indicates availability. In use indicates an assignment. A successful pairing alone does not establish how many layers were assigned.
6. Stop the model on the Mac before stopping sharing. One coordinator can hold the Worker at a time. If you interrupt an active owner, its inference can fail.

If discovery fails, check local network permissions, multicast DNS, firewall policy, subnet and port conflicts. If the identity changes, verify the peer before forgetting and pairing again. For two Macs with Harness, see the [two-Mac instructions](../plugin/README.md#connect-two-macs-with-harness-and-lim) and use the built-in donor role on the second Mac.

## Resource settings

- **Runtime and device.** Apple silicon ships with Metal and CPU support. The other installers ship with CPU. An optional local build can target CUDA, Vulkan or HIP with compatible drivers, compiler, CMake and SDK. Hardware detection does not guarantee a compatible build. Stop sharing before changes. Use only trusted absolute executable paths.
- **Weight cache.** Off by default. Enabling it allows large tensors to remain on local storage. Use trusted machines with enough free space. Disable reuse and clear the stored data while sharing is stopped if needed.
- **Startup.** Login startup and automatic sharing are separate choices. Disable both before moving a portable installation or uninstalling.
- **Privacy.** Settings, local identity and trust records live under `~/.lim-worker` on the donor. Keep this folder private. It is not part of the repository. An upgrade preserves the folder. Never copy a donor identity to another machine.



[RPC troubleshooting](../plugin/README.md#rpc-troubleshooting) · [Distribution and licenses](../docs/LICENSES.md) · [Back to LIM](../README.md)

## RPC startup diagnostics

Select **CPU** on a Mac without an accessible GPU. The bundled server bypasses Metal registration only for this explicit selection. Automatic selection still uses the normal backend discovery path. A custom executable must support the requested device itself.

Sharing starts after the server reports its protocol and devices and accepts a local TCP connection. The Worker waits up to 30 seconds locally or 60 seconds in CI. If only one of these checks succeeds, it allows up to 15 more seconds. Successful starts return immediately. An early exit reports the exit code or signal. A timeout reports TCP status, requested and detected devices, protocol and reported free/total memory in MiB. CPU backends may report physical capacity as free memory. This is not a measurement of idle RAM.

If TCP is open but the inventory is missing, check the selected runtime and try the bundled executable. If the device differs, check the IDs before retrying. Never expose the raw RPC port.
