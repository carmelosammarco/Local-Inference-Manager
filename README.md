# Local Inference Manager

**LIM 6.1.3 for DeepSeek Harness · Optional LIM Worker 1.0.3**

Run a local model on an Apple silicon Mac. Decide how much chat history, reasoning and tool information to send. When a larger model needs another computer, pair a Worker over a trusted network.

[Plugin manual](plugin/README.md) · [Worker guide](worker/README.md) · [Verification](docs/VERIFICATION.md) · [Licenses](docs/LICENSES.md) · [Changes](CHANGELOG.md)

## Choose what to install

| Computer | Install | Purpose |
|---|---|---|
| Apple silicon Mac with DeepSeek Harness | `local-inference-manager-6.1.3.tgz` | Select models and engines, manage communication profiles, coordinate llama.cpp RPC or share resources |
| Another Apple silicon Mac with Harness and LIM | Use the built-in Worker role | A second application is optional |
| Another Apple silicon Mac without Harness | Worker DMG | Share Metal or CPU resources |
| Linux x86-64 | Worker DEB or AppImage | Share CPU resources, with optional hardware builds |
| Windows x64 | Worker installer or portable ZIP | Share CPU resources, with optional hardware builds |

For a local delivery the installers are under `Builds/Plugin/6.1.3` and `Builds/Worker/1.0.3` alongside this source tree. Use one Worker installation per donor. No Worker is required for ordinary local chat.

## First conversation

1. Open DeepSeek Harness → Plugins. Install the compressed plugin package directly. Enable one LIM version.
2. Open LIM → Overview. Select **Manage** on an engine. Check its installation and select a compatible model. Start with one engine and a short conversation.
3. Choose the **Local Inference Manager** preset in chat. Select the local engine and model. Keep tools disabled for straightforward conversation. Enable only the capabilities the task needs.
4. To add compute, follow [Pair a computer](worker/README.md#pair-a-computer). The coordinator holds the model. The remote computer offers compute and memory. A network connection can introduce latency.

## How LIM manages local inference

The communication profile controls the request before it reaches the engine. A stable prefix can let compatible engines reuse earlier calculations. Local compaction can reduce context pressure without asking another model for a summary. Reuse depends on the selected backend, model, template and settings. A requested setting and an observed result are different signals.

The plugin manages nine integrations. Colibrì, llama.cpp, oMLX, EXO and Splash can use source installations. Ollama, LM Studio, Unsloth Studio and Strata have independent application libraries. EXO manages its own cluster. LIM Worker belongs to llama.cpp RPC. See the [engine comparison](plugin/README.md#engine-comparison) and [communication profiles](plugin/README.md#communication-profiles).

## Repository layout

| Directory | Contents |
|---|---|
| `plugin/` | Exact unpacked LIM 6.1.3 package, tests and original manual |
| `worker/` | Desktop shell, UI, RPC bridge, bundled backend sources, lockfiles, license inventory and build scripts |
| `docs/` | Distribution review, verification limits and release instructions |
| `.github/workflows/` | Independent plugin, Worker, license and draft release checks |

The plugin is frozen at 6.1.3. Its bundled manual and audit describe Worker 1.0.2 at the time of that release. For standalone installations use the [1.0.3 guide](worker/README.md). The [release procedure](docs/BUILD.md) keeps both version numbers independent.

## Attribution

Copyright 2026 Carmelo Sammarco. Original project code is licensed under [Apache-2.0](LICENSE). Please cite the component and version used. See [NOTICE](NOTICE) and [third-party obligations](docs/LICENSES.md). Thank you to DeepSeek Harness, the [nine engine teams](plugin/README.md#credits-and-upstream-projects), GGML, Tauri, Node.js and the authors of the libraries listed with each release.
