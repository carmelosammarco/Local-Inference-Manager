# License and distribution record

## Scope

The original work of Carmelo Sammarco in LIM and LIM Worker is offered under [Apache-2.0](../LICENSE). Preserve the applicable NOTICE and license files. Mark changes to modified files prominently and retain applicable attribution notices when redistributing. Citation is welcome. No additional branding condition is imposed. See [Section 4](https://www.apache.org/licenses/LICENSE-2.0).

The plugin and Worker are separate distribution units. Engine downloads, applications, models, runtimes and third-party libraries keep their own terms. See [plugin notices](../plugin/THIRD-PARTY-NOTICES.md). In particular, LM Studio is installed separately and accessed through its public interfaces. Its [application terms](https://lmstudio.ai/app-terms) are independent.

## Worker 1.0.3 review

| Contents | Evidence and delivery |
|---|---|
| Rust shell | [377 locked third-party packages](../worker/licenses.json), including optional and build dependencies. The inventory includes more than the code linked on a single OS. The [full text collection](RUST-NOTICES-1.0.3.txt) is generated as runtime/RUST-NOTICES.txt. |
| Missing crate-level license files | [Supplemental texts](../worker/runtime/Additional-notices.txt) cover alloc-stdlib, objc2, dlopen2, webview2-rs and related packages. For missing dual-licensed Apache alternatives use the included Apache-2.0 text. The r-efi entries offer Apache-2.0 as an alternative to LGPL. For combined obligations preserve both applicable notices. |
| Mozilla Public License | cssparser 0.38.0, cssparser-macros 0.7.1, dtoa-short 0.3.5, option-ext 0.2.0 and selectors 0.41.0. Exact, unmodified Cargo source packages are in [MPL-SOURCES.tar.gz](../worker/runtime/MPL-SOURCES.tar.gz) and in each installed runtime. Each .crate is a gzip tar archive. Checksums are verified against Cargo.lock. See [MPL 2.0](https://www.mozilla.org/en-US/MPL/2.0/). |
| JavaScript and Node | [RPC notices](../worker/runtime/NOTICE.txt) cover 28 entries and match the plugin. Node ships with its own license collection. These builds used Node 26.14.0 on macOS and official 24.24.0 x64 packages on Windows and Linux. |
| GGML and llama.cpp | Backend archive includes source for the RPC executable. Preserve llama-LICENSE, APACHE-LICENSE and LLVM-LICENSE. Source inspection included optional SYCL files marked Apache-2.0 WITH LLVM-exception. |
| Windows | The loader DLL matched the file in Microsoft.Web.WebView2 1.0.3800.47. Its license and notice are included separately. The installed WebView2 browser runtime remains a system prerequisite. The supplemental notices include NSIS, MinGW and the GCC Runtime Library Exception with GPLv3. This installer uses the zlib compressor. |
| Linux | The DEB uses system GTK, WebKitGTK, AppIndicator and other shared libraries. The thin AppImage uses the same host libraries and adds [type2-runtime fedfad5](https://github.com/AppImage/type2-runtime/commit/fedfad5). Its [notices](../worker/packaging/AppImage-notices.txt) and [source archive](../worker/packaging/AppImage-sources.tar.gz) are also inside the AppImage. The archive includes upstream runtime source and build scripts, the libfuse patch, libfuse 3.15.0, squashfuse 0.5.2, LGPL 2.1 and relinking instructions. Preserve the right to modify and debug the library. |
| Apple | Metal and macOS frameworks are system components. No Xcode SDK is distributed. The objc2 upstream licensing discussion is preserved in the supplemental notices. Review applicable Apple SDK and signing terms for your distribution channel. |

To locate runtime files, use Show Package Contents → Contents/Resources/runtime on macOS, the runtime folder next to the executable on Windows or /usr/lib/lim-worker/runtime on Linux. For AppImage use the extracted usr/lib/lim-worker/runtime directory.

## Limits

This is a technical inventory and attribution review of the supplied 1.0.3 artifacts. It does not certify third-party ownership, grant rights over model weights or provide a legal opinion. Do not extend these findings to the historical Worker 1.0.2 installers. The [older inspection](../plugin/WORKER-AUDIT.md) is retained unchanged inside the original plugin. Public distribution of future builds requires checking any differences in runtimes, packaging, notices and source availability. Keep credentials and user data outside release archives.
