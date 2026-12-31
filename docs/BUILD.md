[LIM home](../README.md) / [Verification](VERIFICATION.md) / Build

# Build and release guide

Run the commands from the indicated directory inside the repository. Keep generated packages outside the source tree. The plugin and standalone Worker have independent versions. Updating one does not automatically change the other.

## Plugin

Use Node.js 26 and Python 3 on macOS. Run these commands in `plugin/`.

```sh
node --test tests/*.test.mjs
python3 -B -m unittest discover -s tests -p '*.py'
node tests/lim-loopback.mjs
node tests/router-local.mjs
npm pack --offline --ignore-scripts
```

npm prefixes the tarball name with the package scope. Rename it to local-inference-manager-6.3.0.tgz for this release. Keep the archive compressed for Harness. Git preserves exact bytes under plugin/ so the existing license texts retain their line endings. Install only one plugin version.

## Worker

Use a fresh checkout per OS. Install stable Rust, Cargo, CMake, tar, Node.js with npm and [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/). Use the official Node 24.24.0 distribution for parity with the Worker workflow, since the current Node executable ships in the resulting app. A Node build linked against local package-manager libraries may fail on another machine. Set NODE_LICENSE to the absolute path of the matching distribution's LICENSE file if detection fails.

| Target | Build prerequisites | Product |
|---|---|---|
| Apple silicon Mac | Xcode tools, SDK, Metal toolchain | .app and .dmg |
| Linux x86-64 | GCC/G++, GTK 3, WebKitGTK 4.1, Ayatana AppIndicator, OpenSSL, patchelf, curl, squashfs-tools | DEB and thin AppImage |
| Windows x64 | Visual Studio C++ Build Tools, MSVC Rust target, Windows SDK, WebView2, NSIS | NSIS installer |

Run these commands in `worker/`.

```sh
npm ci --ignore-scripts
cargo fetch --locked
node scripts/check-licenses.mjs
npm test
npm run build
```

The build generates notices, extracts the original backend sources into temporary storage, applies the [startup changes](../worker/runtime/prepare-native.mjs) to the extracted copy, builds GGML RPC, copies Node and its license, runs isolated startup and localhost pairing tests, and packages the native app. The output is `../../Builds/Worker/<version>` relative to worker/. Set LIM_OUTPUT to a fresh absolute directory when rebuilding the same version. Existing outputs are protected. On macOS use `npm run build -- --app-only` for the application alone.

On Linux the AppImage script verifies the SHA-256 of the outer runtime. If the moving upstream download no longer matches, point APPIMAGE_RUNTIME to the verified fedfad5 binary or review the updated source, license and checksum together. Do not silently drop verification. Host WebKitGTK and GTK are required. On Windows the workflow also attempts a disposable installation and creates a portable ZIP.

To reproduce the hosted CPU test on macOS, run `LIM_TEST_RPC_DEVICE=CPU node scripts/pair.mjs runtime ../plugin/drivers/rpc.js` after the build. The macOS workflow repeats the check with the Node executable and RPC server inside the app. CPU mode skips Metal registration without removing Metal support from the binary. The test checks a real loopback RPC HELLO response, then TLS pairing and lease exclusivity.

### Project map

- src/main.rs, build.rs and tauri.conf.json implement the desktop shell, tray and IPC. ui/ contains the frontend. runtime/app.mjs manages local settings and starts the backend.
- runtime/rpc*.js covers pairing, device reports, usage, cache and transport. runtime/rpc-deps.js is a vendored JavaScript bundle. Preserve its notices and coordinate protocol changes with plugin/drivers.
- runtime/backend.tar.gz contains CMake, ggml and rpc-server.cpp sources. Inspect in an empty directory with `tar -xzf runtime/backend.tar.gz`. If replacing it, review the protocol, compatibility, license files and hashes. The application uses this same source archive for optional hardware builds.
- Keep Cargo.lock and package-lock.json with the sources. The [license inventory](LICENSES.md) covers the pinned dependencies.

## Update compatibility

Keep the plugin package name, entry points and the `local-inference-manager-X.Y.Z.tgz` filename stable. The updater checks the published asset digest and the matching SHA256SUMS line. A new dependency, installation script or platform requirement calls for manual review. Test a new version on an isolated profile, including a failed install and a recovery. Never publish a dummy release to exercise notifications.

## Workflows

The [plugin](../.github/workflows/plugin.yml), [Worker](../.github/workflows/worker.yml) and [audit](../.github/workflows/audit.yml) workflows describe the test environments. The Worker job sets `LIM_OUTPUT` to `../Builds/Worker`. The [release workflow](../.github/workflows/release.yml) packages the outputs and checksums. Its tag path creates a draft for review. Publishing is a separate action.

### Push and release events

| Event | Actions result | GitHub release |
|---|---|---|
| Branch push affecting only the root README or `docs/` | License audit and the documentation site on main | Unchanged |
| Branch push including `plugin/` or `worker/` | Audit and the build for each affected component, including Markdown changes | Unchanged |
| Run **Draft release** manually on `main` | Audit, both builds and a `verified-candidates` artifact with six packages and checksums | No draft |
| Push a new matching `lim-v*` or `worker-v*` tag | Both builds and validation must succeed. The tag must match the corresponding package version. | Draft with both components and notes from `CHANGELOG.md` |

On main, the [site workflow](../.github/workflows/pages.yml) also runs for changes to the site, guides, root README, release notes and selected component documentation. It looks up published assets. A draft does not change the download target.

### Publish LIM 6.3.0 with GitHub Desktop

1. Open the clone on **main**, fetch and pull. Keep its hidden .git directory intact. Copy only the reviewed changes from Source. Exclude model files, builds, dependencies, local caches and release archives.
2. Review **Changes**. Verify plugin/package.json is 6.3.0 and worker/package.json is 1.0.4. Commit to main, then **Push origin**. Wait for the branch checks.
3. For an optional rehearsal, run **Actions → Draft release → Run workflow** on main. Inspect the verified-candidates artifact. This run does not publish or create a release.
4. In **History**, right-click the reviewed commit, choose **Create Tag…**, enter `lim-v6.3.0` and push the tag to origin. Do not tag the Worker separately.
5. Check the tag run of **Draft release**. Under **Releases**, edit its draft. Check the six packages and SHA256SUMS, the version and the release notes before choosing **Publish release**. Keep the two automatically generated source links separate from the six packages.
6. Verify **Documentation site** finishes after publication. If needed, run it manually on main. Open the public download links and check the archive against the published SHA256SUMS.

For documentation alone, push the branch without a tag. Review build artifacts under **Actions**. The README on the branch updates immediately after the push. Existing release notes, tagged sources and downloadable packages retain their original contents.

[Verification scope](VERIFICATION.md) · [Release notes](../CHANGELOG.md)
