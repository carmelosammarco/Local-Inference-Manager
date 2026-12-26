# Build and release guide

The repository root is the contents of Sources. Keep the sibling Builds folder outside Git. The plugin and standalone Worker have independent versions. Updating one does not automatically change the other.

## Plugin

Use Node.js 26 and Python 3 on macOS. Inside plugin/ run:

```sh
node --test tests/*.test.mjs
python3 -B -m unittest discover -s tests -p '*.py'
node tests/lim-loopback.mjs
node tests/router-local.mjs
npm pack --offline --ignore-scripts
```

npm prefixes the tarball name with the package scope. Rename it to local-inference-manager-6.1.3.tgz for this release. Keep the archive compressed for Harness. Git preserves exact bytes under plugin/ so the existing license texts retain their line endings. Install only one plugin version.

## Worker

Use a fresh checkout per OS. Install stable Rust, Cargo, CMake, tar, Node.js with npm and [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/). Use an official Node distribution, since the current Node executable ships in the resulting app. A Node build linked against local package-manager libraries may fail on another machine. Set NODE_LICENSE to the absolute path of the matching distribution's LICENSE file if detection fails.

| Target | Build prerequisites | Product |
|---|---|---|
| Apple silicon Mac | Xcode tools, SDK, Metal toolchain | .app and .dmg |
| Linux x86-64 | GCC/G++, GTK 3, WebKitGTK 4.1, Ayatana AppIndicator, OpenSSL, patchelf, curl, squashfs-tools | DEB and thin AppImage |
| Windows x64 | Visual Studio C++ Build Tools, MSVC Rust target, Windows SDK, WebView2, NSIS | NSIS installer |

From worker/ run:

```sh
npm ci --ignore-scripts
cargo fetch --locked
node scripts/check-licenses.mjs
npm test
npm run build
```

The build generates notices, extracts the original backend sources into temporary storage, builds GGML RPC, copies Node and its license, runs isolated startup and localhost pairing tests, and packages the native app. The output is ../../Builds/Worker/<version> relative to worker/. Set LIM_OUTPUT to a fresh absolute directory when rebuilding the same version. Existing outputs are protected. On macOS use `npm run build -- --app-only` for the application alone.

On Linux the AppImage script verifies the SHA-256 of the outer runtime. If the moving upstream download no longer matches, point APPIMAGE_RUNTIME to the verified fedfad5 binary or review the updated source, license and checksum together. Do not silently drop verification. Host WebKitGTK and GTK are required. On Windows the workflow also attempts a disposable installation and creates a portable ZIP.

### Project map

- src/main.rs, build.rs and tauri.conf.json implement the desktop shell, tray and IPC. ui/ contains the recovered frontend. runtime/app.mjs manages local settings and starts the backend.
- runtime/rpc*.js covers pairing, device reports, usage, cache and transport. runtime/rpc-deps.js is a vendored JavaScript bundle. Preserve its notices and coordinate protocol changes with plugin/drivers.
- runtime/backend.tar.gz contains CMake, ggml and rpc-server.cpp sources. Inspect in an empty directory with `tar -xzf runtime/backend.tar.gz`. If replacing it, review the protocol, compatibility, license files and hashes. The application uses this same source archive for optional hardware builds.
- Cargo.lock was reconstructed for this release. All 102 package/version strings recovered from 1.0.2 appear in it. The original lockfile was unavailable. Future builds should retain this new lockfile.
- packaging/pack.sh and installer.nsi record the cross-build packaging layout for this delivery. They require a prepopulated Debian build container. Use npm run build on native hosts for ordinary builds. The cross-build uses a MinGW header in packaging/compat.h for thread power declarations missing from Debian 12. The GGML source archive stays unchanged. Native Tauri packaging and cross-build packaging need not yield identical bytes or installation layouts.

### Next version

1. Run `npm run bump -- 1.0.4` from worker/ for the next patch. Review version changes to the manifests, locks, UI, Tauri config and runtime.
2. Review dependencies before regenerating licenses.json and notice-hashes.txt. Run the checks and build on every target. Update CHANGELOG.md, the component manuals, the inventory and the verification record.
3. After staging, test against the actual plugin module with `node scripts/pair.mjs runtime ../plugin/drivers/rpc.js`. On separate computers verify pairing, device assignment, a real model response, cancellation, cache clearing, reconnect and clean shutdown. Avoid logging private addresses, trust records or prompts.
4. Sign and notarize where appropriate. Test upgrades from existing installations and removal on each target. Keep the prior installers until verification is complete.

## Workflows

Plugin build and Worker build run on relevant branch pushes or manual dispatch. License audit checks lockfile coverage, required texts and source packages. Draft release combines them on version tags such as lim-v6.1.3 or worker-v1.0.3. Manual dispatch produces review artifacts. Tag runs create a draft only after the filename and version gates pass. Review artifacts, platform notices and signatures before publishing. No workflow publishes automatically.

The Worker native workflow uses hosted build tools. Review the actual tool versions and bundled files for future releases. Upload the entire source tree including .github, .gitattributes and .gitignore. Do not upload installed models, user settings or signing credentials.
