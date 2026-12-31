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

| Event | Checks and output | Published release |
|---|---|---|
| Push to a branch | License audit and release safeguards. Plugin and Worker builds run for changes to their respective trees or workflow files. | Unchanged |
| Push site or documentation changes to main | Documentation site builds, deploys and verifies public links against the published release. | Unchanged |
| Run **Draft release** manually on main | Audit, package selection, native checks and a downloadable verified-candidates artifact with six packages and SHA256SUMS. | No draft or publication |
| Push a new matching lim-vX.Y.Z or worker-vX.Y.Z tag | The same checks plus version matching and a draft with both components and the changelog. | Manual publication required |
| Publish a stable release | Pages checks the published tag, packages and public links. | Downloads follow the new stable release |

### Runner selection

[Plugin build](../.github/workflows/plugin.yml) runs the portable Node.js suite, Python tests, loopback gateways and offline npm packaging on Ubuntu 24.04. A guard checks the names of all five Apple-only skips. Keep that list and the macOS test selection in sync. A plugin-only branch push covers portable behavior. Use the release rehearsal to include Apple silicon.

[Worker build](../.github/workflows/worker.yml) runs the Apple test files on one macOS 15 ARM64 runner per release run, with zero skips allowed. Full builds use that same runner for native macOS packaging and RPC checks. Ubuntu and Windows produce the other installers. The output directory is controlled by LIM_OUTPUT. The [audit](../.github/workflows/audit.yml), package selection, checksum validation and job summary run on Ubuntu.

### When Worker packages can be reused

[Draft release](../.github/workflows/release.yml) always packages the plugin. It can reuse the complete set of five Worker binaries from the latest stable release in the official repository. The prior tag must be an ancestor with a successful tag workflow. The Worker version, source tree, packaging workflow, attribution files, Git attributes and relevant RPC drivers must be unchanged. The resolver checks each download against GitHub's SHA-256 digest and the published manifest. Reuse preserves the original binaries. It skips native Worker compilation and RPC execution while retaining Apple plugin checks.

Missing evidence, a failed download or any changed input selects a full build. A Worker tag always requests a full build. For a manual rehearsal, select **Rebuild all Worker packages** to exercise native builds and RPC even when reuse is available. The switch applies only to that run. See **Worker selection** in the run summary.

### Release checklist for GitHub Desktop

1. Fetch and pull main. Preserve the clone's hidden .git folder. Copy reviewed source changes including .github. Exclude builds, dependencies, caches, models and archives.
2. Review **Changes**, commit and **Push origin**. For documentation or CI maintenance, stop after checking the branch workflows. Keep existing tags intact.
3. Before releasing software, update the relevant version, guides and changelog. Run **Actions → Draft release → Run workflow** on main. Inspect verified-candidates and verify its SHA256SUMS. Confirm the tested commit is still the one you intend to tag.
4. In **History**, right-click that commit and choose **Create Tag…**. Use a new lim-vX.Y.Z or worker-vX.Y.Z matching the changed package and push the tag. One tag includes both components.
5. Review the draft, its six packages, SHA256SUMS and notes. GitHub lists two source archives separately. Publish as the latest stable release. Monitor **Documentation site** through the public verification job.
6. If a job is cancelled before any steps start, inspect runner allocation and annotations. Retry failed jobs after capacity returns. For a test failure, inspect the first failing step. If Pages still shows stale links, compare the released tag, latest release, package digests and main manifests before rerunning the site workflow.

[Verification scope](VERIFICATION.md) · [Release notes](../CHANGELOG.md)
