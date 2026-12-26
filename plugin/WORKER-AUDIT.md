# LIM Worker 1.0.2 — artifact review for LIM 6.1.3

**Status — hold public redistribution of these standalone installers pending a native dependency review.** This is a static inspection of existing files. It does not establish provenance, validate signatures or test execution on the target operating systems. None of these installers is inside the plugin.

| Inspected artifact | SHA-256 |
|---|---|
| LIM-Worker-1.0.2-linux-amd64.deb | `2159d7c2e8920b7758f7ce2ad7d459511d28fbc9061e7b25108372b983b253c4` |
| LIM-Worker-1.0.2-linux-x86_64.AppImage | `42e06599cb67750605bbfa05cae6e70c165ed991d66e5982711721f0b7530b81` |
| LIM-Worker-1.0.2-mac-arm64.dmg | `e21020c4735ae1d3b8cdea08f46cd616a43e52bba674fb904347ccbfcabbd09a` |
| LIM-Worker-1.0.2-windows-x64.exe | `09b1e18ae77d662ce98eb95a8158ef82674905f34e3ecfbbe0e8ee426835ef43` |

## Verified contents

Each extracted runtime contains Node, a GGML RPC executable, JavaScript support and backend sources. All four copies of `NOTICE.txt` and `rpc-deps.js` match the corresponding plugin files byte for byte. The Node license files match after newline normalization. The four llama-LICENSE files match the MIT license at the root of the bundled source archive. The archive is identical across platforms, SHA-256 `a3c64371ea3959c337c59270f52dfc75b8bd40c52e42aa3da9b97c61571ad1cd`. Matching files do not establish that the compiled binaries were built from those sources.

## Open items before a public Worker release

1. Recover the native build project and Cargo.lock for each target. Binary strings indicate Tauri and Wry. Generate a target-specific dependency inventory including transitive Rust crates, build features and bundled libraries. Compare with [Tauri](https://github.com/tauri-apps/tauri) and [Wry](https://github.com/tauri-apps/wry) license files. No complete native dependency manifest was available in the release directory.
2. Check installer components separately, including the Windows WebView2 loader and NSIS plugins, Linux AppImage runtime and macOS app contents. Confirm redistribution permissions and include required license texts, notices and source offers where applicable.
3. Review the entire backend source archive, including unused backends. In addition to MIT, files declare Apache-2.0 and Apache-2.0 WITH LLVM-exception. Check [the LLVM terms](https://llvm.org/LICENSE.txt) and supply applicable texts and modification notices with the Worker itself. The top-level MIT file alone does not document these distinctions.
4. Match Node and GGML versions to their build inputs. Preserve embedded notices. Rebuild and inspect the resulting packages, then verify signatures and installation on each target. Keep a versioned inventory with each release.

The embedded RPC support in the LIM plugin is distinct from these native shells. This review does not change existing installations or grant new rights to third-party binaries.
