# Local Inference Manager 6.1.3

**DeepSeek Harness on Apple silicon · Nine inference engines · Optional LIM Worker 1.0.2**

Run local models inside [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness). Start one engine at a time, choose how much context and tooling to send, and tune memory use for each model.

[Install LIM](#first-run) · [Compare engines](#engine-comparison) · [Choose a chat profile](#communication-profiles) · [Troubleshoot](#recovery) · [Credits](#credits-and-upstream-projects)

## Why LIM exists

A short question should cost about as much as asking the local engine directly. An agent workspace can send tool schemas, runtime reminders, file selections and long command results before the model sees the question. On a Mac, processing that material competes with the model, its conversation cache and every other app for the same unified memory.

Local Inference Manager (LIM) gives you control over both sides of that cost. **Send only the information the task needs. Spend the available memory where it helps that particular model.** Start with plain conversation. Add file access when the task needs files, enable the terminal when you need to run something, then return to a lighter profile. Keep the conversation when switching engines.

The design favors predictable work. JavaScript can prepare a compact history without a second inference. You can name a chat yourself. Stable instructions help an engine recognize a prefix it has already processed. Each driver handles its own loading, sampling and cache controls. An MLX cache, a Metal expert buffer and a remote GGUF weight cache solve different problems.

> **Scope.** Choose **Local Inference Manager** as the task preset in Harness. LIM's chat filters and routing belong to that preset. The panel also manages real processes, files and provider registrations on the Mac. Stopping a service affects anyone using that process. Install engines and download weights separately. The optional standalone LIM Worker is distributed separately for computers contributing resources over llama.cpp RPC.

### Find your task

| Goal | Go to |
|---|---|
| Share models and customize storage | [Model Library](#model-library) |
| Choose a runtime | [Engine comparison](#engine-comparison) |
| Install, connect and send a first message | [First run](#first-run) · [Folders and builds](#folders-and-builds) · [Provider addresses](#provider-addresses) |
| Understand switching and status | [Panel and lifecycle](#panel-and-lifecycle) |
| Minimize input and preserve context | [Communication profiles](#communication-profiles) · [Context and caches](#context-and-caches) |
| Tune a specific model | [Model settings](#model-settings) · [Colibrì](#colibri) · [Ollama](#ollama) · [LM Studio](#lm-studio) · [llama.cpp](#llamacpp) · [oMLX](#omlx) · [Unsloth Studio](#unsloth-studio) · [EXO](#exo) · [Strata](#strata) · [Splash](#splash) |
| Combine computers | [EXO versus llama.cpp RPC](#external-compute) · [EXO cluster](#exo-cluster) · [RPC coordinator](#rpc-coordinator) · [Connect two Macs with Harness and LIM](#connect-two-macs-with-harness-and-lim) |
| Set up a contributor | [Linux Worker](#linux-worker) · [macOS and Windows](#other-workers) · [Pairing](#pairing) |
| Check resource use | [Distribution and telemetry](#distribution-and-telemetry) · [Recovery](#recovery) · [Acceptance checks](#acceptance-checks) |
| Control SSD writes and cache reuse | [Cache comparison](#cache-behavior-by-engine) · [Splash on a 24 GiB Mac](#recommended-starting-point-for-m4-pro-with-24-gib) |
| Review the project | [Source layout](#source-layout-and-verification) · [Credits and upstream projects](#credits-and-upstream-projects) · [Release history](#release-history) |

### What changed in 6.1.3

Use the models already in your LM Studio library. Start the engine, refresh the catalog and choose a model in Harness. [Compatibility check](#lm-studio) now reads the local server directly. Existing cards, weights and profiles stay in place. No extra download or new Worker installation is required.

LIM now includes an Apache-2.0 license, author attribution, citation metadata and a [distribution guide](#distribution-and-notices). Review the separate Worker checklist before publishing native installers.

> **Upgrading from 6.1.0 or earlier?** Splash uses Automatic SSD prefix caching when the profile has no explicit quota. Reusable conversation state can remain on disk. For sensitive work, select **Splash → Models → Advanced settings → Persistent prefix cache → Off** and save before starting that model. Stop Splash and use **Clear cache** to remove previous saves. [Review cache behavior](#prefix-reuse-and-storage).

## Engine comparison

These are the nine integrations. An entry on the overview means LIM knows how to manage that engine. Check **Manage → Installation** on this particular Mac for availability.

| Engine | Choose it when you want | Model source | Main trade-off |
|---|---|---|---|
| Colibrì | Control expert residency, CPU or Metal execution and compatible multi-token prediction | Colibrì model folders or supported GGUF imports | Capabilities depend on adapter, weights and compiled target |
| Ollama | A small set of controls and a native CLI catalog | Installed Ollama models | Straightforward lifecycle, fewer placement controls |
| LM Studio | An existing desktop library with headless operation when available | LM Studio downloads, including MLX and GGUF | Runtime and model definitions determine which controls work |
| llama.cpp | Fine control over GGUF offload, batches, KV precision and remote devices | Local GGUF files | Explicit memory planning and build compatibility |
| oMLX | MLX inference with a paged cache across RAM and SSD | Complete MLX directories | Hot blocks use RAM, persistence uses disk and can add writes |
| Unsloth Studio | Studio's existing downloads and supported speculative decoding | Local Studio or Hugging Face cache | Authenticated service with a separate managed account by default |
| EXO | Cooperating Macs with discovery and model placement | Per-node EXO libraries and model cards | Network and placement affect availability and latency |
| Splash | Draft-assisted text generation and adaptive expert placement on Metal | Supported GGUF or MLX targets plus a matched DFlash2 draft | Limited to families recognized by the selected build |
| Strata | Use Desktop-prepared Metal profiles and compare native draft decoding | Strata Desktop library | Model and component must match. Draft layers consume extra memory |

**Choose by workload first.** A compact dense model that fits comfortably is a useful starting point for chat. For coding, check that the model follows tool schemas before granting file or terminal access. For long documents, leave room for both the text and the response. A mixture-of-experts (MoE) model may activate only a subset of its weights per token while still needing storage for the rest. A model's parameter count alone cannot predict memory use or speed.

## First run

### Before you install

Use a Mac with Apple silicon and DeepSeek Harness with local plugin installation enabled. Install just one engine to get started. The Mac plugin and the optional cross-platform Worker have different roles. A single Mac needs only the plugin, an engine and compatible weights.

| Starting point | First action | How to tell you are ready |
|---|---|---|
| An existing app library | Install Ollama, LM Studio, Unsloth Studio or Strata Desktop. Open the corresponding **Manage** panel and check the CLI. | The engine catalog shows a local model. For Strata, finish preparation in Desktop and quit it first. |
| A GGUF file | Start with [llama.cpp](#llamacpp). For a supported family, also consider [Splash](#splash) with DFlash2 or [Colibrì](#colibri) after preparation. | The selected build recognizes the exact file and any required companions. |
| A complete MLX folder | Try [oMLX](#omlx). [Splash](#splash) can also use selected MLX families. | The configuration, tokenizer, index and weight shards are complete. |
| Multiple computers | Choose [EXO or llama.cpp RPC](#exo-versus-llamacpp-rpc). Review the network settings before joining. | The coordinator sees the intended contributors and confirms model placement. |

### Install and connect

1. In Harness **Plugins**, select `local-inference-manager-6.1.3.tgz` directly. Keep the archive compressed. Enable one LIM version and restart Harness if prompted. Avoid running the older standalone Colibrì plugin alongside LIM. A GitHub source ZIP is a different artifact.
2. Open **Settings → Local Inference Manager**. If upgrading, check the existing paths before creating a workspace. For source engines, open **LIM workspace → Create LIM in...** and choose a parent directory. To reuse a workspace, choose **Use existing folder**. A new workspace starts empty.
3. Choose **Manage → Installation** on an engine card. For a source engine, check the prerequisites, download and build a trusted revision or select an existing executable. Follow the [build recipes](#build-recipes-and-upstream-projects). With an installed app, check its CLI and native model library instead.
4. Add weights and choose **Manage → Service → Update catalog**. Start Ollama or LM Studio first to enable this action. For shared files, open [Model Library](#model-library). Splash also needs a [matching draft](#draft-matching-and-storage). Start EXO with the intended role and cluster name. Some services, including Ollama and LM Studio, can start before you add a model.
5. Check the Harness connection. Automatic linking and model synchronization are enabled initially. If needed, use **Connect to Harness** or **Synchronize models**. Registration adds missing entries. If Harness blocks automatic registration, follow the [manual gateway setup](#provider-addresses).
6. In **Overview**, select **Start**. Choose **Local Inference Manager** when creating a chat, then select the engine and model in the chat bar. Open **Manage → Models** to change a profile. Use **Stop** in Overview when finished. If a control is unavailable, check the engine's installation, catalog and external service status.

**First conversation check.** Open the gear, choose **Manage → Assistant** for your engine and save **Quick chat**. Return with **Back to chat**. Ask “Remember the project name Linden. Reply with just the name.” Then ask “What name did I give you?” Check **Performance** for input, output and first text. Switch to another prepared engine in the same chat and repeat the second question. Correct recall tests continuity. To test KV reuse, keep the same engine, model and profile for consecutive turns.

### Model Library

**One set of weights, separate inference settings.** Open **Overview → Model Library → Refresh library**. Expand a folder to see architecture, quantization, weight size, MTP evidence, the file location and the status of each source engine. A folder with multiple GGUF editions has a separate row for each main file. For example, loading Q3 verifies Q3 for the current build. Q4 keeps its own status. Split GGUF shards stay together. For Colibrì, place each edition in a separate folder with all of its shards, refresh, then follow any preparation steps offered for that edition. LIM does not move your weights.

Opening the shared library or a chat engine or model picker checks file metadata when idle. Changed files trigger a catalog refresh. There is no background directory watcher. A first check after launch can take longer. If changes occurred during generation, reopen the picker when idle. Use **Refresh library** to retry an incomplete check. Custom engine roots have independent catalogs, refreshed from their Service panels. Sizes count logical weight bytes. APFS physical storage can differ.

#### Find a model

| Control | What it means |
|---|---|
| Format | **All**, **GGUF**, **Safetensors** or **Other**. Only formats present appear. A prepared GGUF remains a GGUF even when it has Colibrì metadata. |
| Features | **MLX**, **Colibrì Native**, **Dense**, **MoE**, **MTP** and **Possible duplicates**. Selected features must all match. Choose **Clear filters** to start over. |
| Compatibility | Each engine checks the folder independently. A Safetensors extension alone cannot establish compatibility. Expand the row for reasons and next steps. |

A typical quantized MLX package has Safetensors weights and quantization metadata including bit width and group size. The MLX tag is a hint. A generic or unquantized model may lack it. A native Colibrì package may also use Safetensors with a specialized layout such as I4 GS64. Tags for architecture and MTP are shown only when metadata or filenames provide evidence. A companion file does not establish that MTP is active.

#### Compare possible duplicates

The normal scan groups candidate folders by format and sorted weight-file sizes, without hashing weights. Stop the active engine and choose **Compare weights** to stream all candidate files through SHA-256. This can take several minutes and reads the entire candidate set even if filters hide some rows. Avoid moving or downloading files during comparison. The check runs only on request and does not load a model.

- **Identical weights** means the same set of weight-file hashes, including repeated files. File names may differ. Expand the row for matching paths.
- **Different weights** means no identical set was found in that size group.
- The check covers regular GGUF, Safetensors and BIN files in each model folder. It excludes tokenizer files, configuration, templates, profiles and nested folders. Different shard boundaries may prevent matching. Equal weights can behave differently with different templates.
- Results last until the next scan. Nothing is deleted. Check all consumers before removing any shared file.

#### Use a model with a second engine

**Preparation depends on the files and target engine.** One shared folder can be ready on one engine and need setup on another. An eligible GGUF can open directly in llama.cpp while Colibrì needs local metadata. An MLX folder can work in oMLX while EXO needs a matching model card. These operations do not convert formats, change weights or add missing runtime support. App-managed libraries stay separate.

Most models need no preparation. Select the engine and model in chat as usual. To try the same local files with another source engine, expand the model under **Overview → Model Library**. Only use the optional actions if you want to enable an additional engine.

Open **Model status guide** inside Model Library for the color key. Each status applies to one engine and build.

| What you see | Next step |
|---|---|
| Available · Load to verify | The catalog or a local EXO card identifies a candidate. Start the engine and select the model in chat. With deferred loading, send a message. Refresh after a successful load. |
| Ready | A successful load was recorded with this build. Select the model in chat. It may currently be off. |
| Setup needed | Read the instruction in that engine's tile. Stop the active service before preparing weights. An incomplete download must finish first. |
| Unsupported | The current scanner excludes this combination. Use another compatible engine or a different model format. |
| Check compatibility | Recognition is still uncertain. Refresh metadata and available catalogs, then follow the engine hint. This button sends no prompt and starts no server. |

**Preparation progress.** For EXO, follow **Checking model files → Identifying model source → Preparing EXO configuration → Completed**. Colibrì creates local metadata instead. Fast steps may finish between screen updates. The progress display uses the existing operation timer. Completed means setup succeeded. A load is still required for Ready. If preparation fails, check the message and refresh the library before retrying.

**Technical details** includes the path, architecture, identifiers, per-engine findings and manual overrides. The normal scan does not hash weights or contact a model hub. A successful preparation makes the model eligible for a real load. It cannot guarantee that a particular machine has sufficient memory or that every task is supported.

#### Share an MLX model with EXO

1. Place the completed MLX folder directly under the shared model root. Keep the existing folder name. Choose **Refresh library** and expand the row. Models with a recognized repository and a suitable EXO card can already be available.
2. If offered, stop running engines and choose **Prepare for EXO**. LIM checks the local model and installed EXO templates. When the source is unknown, it looks for an identically named folder under the default local LM Studio store, `~/.lmstudio/models/<publisher>/`. This explicit operation can read several gigabytes. It compares SHA-256 digests of Safetensors shards and recognized configuration, index and tokenizer files. A matching architecture alone cannot identify a publisher.
3. For an eligible match, LIM keeps the actual repository ID and derives a local card from a matching built-in text template. Checks include model type, quantization, hidden size, layer count and KV heads. LIM updates storage size and constrains context length, disables remote code in the generated card and leaves existing cards intact. No weights are downloaded or converted.
4. Start EXO as a coordinator, wait for the node to stabilize and choose the model in chat. Refresh the library after loading. A compute-only node cannot verify a coordinator catalog locally.
5. If identification fails, open **Technical details** and enter the exact published `organization/model` under **EXO repository ID**. Choose **Save repository**, then prepare if prompted. For example, an LM Studio edition may be `lmstudio-community/Qwen3.5-9B-MLX-4bit` even when EXO includes a template from a different publisher. Never substitute the template ID solely because dimensions match. **Use automatic detection** clears the mapping. If there is no suitable built-in template, check support in EXO manually.

**What persists.** LIM stores the folder mapping in local settings. The card lives under `Engines/exo/Node/<cluster>/custom_model_cards/` in the selected engines root. EXO may rewrite the card in its own serialization. On each startup LIM recreates temporary directory links to shared weights. No preparation is needed per turn or restart. Refresh after an engine update. Recheck after moving or replacing files, changing clusters, or resetting settings. Removing a mapping does not remove a custom card. Sharing files does not share conversation caches or automatically distribute weights to another Mac.

#### Prepare a GGUF for Colibrì

Choose **Prepare for Colibrì** on a pending GGUF folder. The selected Colibrì build runs its importer in a staging directory. LIM checks linked files, publishes metadata beside the original weights without replacing existing files, and refreshes the library. Existing llama.cpp access is preserved. If synchronization is pending, start Colibrì and sync the catalog. Keep the GGUF, its companions and generated metadata together. If the build lacks support for the architecture, check the installed build before trying again.

#### Empty catalogs and switching

LIM checks local catalogs where available before releasing the running engine. If a target model disappeared or its catalog is empty and the previous selection is still confirmed, the chat can remain on that model. A failed operation after shutdown still pauses routing until you select a valid model. No user message is replayed.

- For Colibrì, llama.cpp and oMLX, add compatible weights and refresh. For Strata or Unsloth Studio, download or repair the model in the native application, then update its catalog.
- For Splash, open **Manage → Service**. A listed target can still be waiting for a compatible DFlash2 draft. Only paired targets appear in the chat picker.
- Ollama and LM Studio can require a running service to obtain a fresh list. If the last catalog was empty, stop the current engine and refresh the service from Overview. When only a stale nonempty list is available, a missing model may be discovered after startup.
- EXO can join an empty cluster for downloads. Compute-only nodes and llama.cpp RPC workers can contribute resources without a local chat model.

**Getting started**

1. On first run, find **LIM workspace** below the engine cards. Once linked, expand **Storage & paths** to see it again. Choose **Create LIM in...** to start a new workspace. Select the parent directory. **Use existing folder** accepts a LIM workspace. Changing the workspace resets its managed installation links. To change only the model disk, use **Shared model library → Change** instead.
2. Prefer one model per folder under `LLMs`. Multiple GGUF editions can share a directory for llama.cpp and Splash. Use separate directories for Colibrì preparation. Store splits together, including the index, config, tokenizer and optional companion files. Finish downloads before refreshing. Avoid links and duplicate folder names. Place loose GGUFs in their own folders so they appear in the library view.
3. **Refresh library** checks local metadata, refreshes the Colibrì, GGUF and MLX pickers when idle and records a local index beside LIM settings. Use **Recheck compatibility** to rebuild metadata for the whole library. No prompts are sent. The index is a snapshot. Refresh after changing a build or editing files. The engine's own preflight remains authoritative.
4. Open **Manage → Service → Update catalog** where needed, then synchronize with Harness. Check the engine's model profile before loading. A model file shared by two engines can have different context, KV precision, Metal, sampling and reasoning settings. A new model or engine ID may need a new profile.
5. The chat picker lists each engine's own catalog. A cached list can lag a manual file change. Refresh before switching. Each engine still checks the requested ID before launch.

**Diagnostic states in Technical details**

| Status | Meaning and next step |
|---|---|
| Verified | A load was confirmed for this indexed model and executable. Recheck after changes. |
| Compatible | The scanner, catalog or a matching EXO card identifies a candidate. Actual loading still depends on runtime support and memory. |
| Preparation required | Complete missing files, prepare a GGUF for Colibrì, prepare an EXO card or build the required family. |
| Unverified | Inspect the build, custom path or cluster catalog. No load is attempted by a library refresh. |
| Unsupported | The current scanner excludes this format or engine combination. |

**Engine-specific checks**

- **Colibrì** uses the build's own family registry and tokenizer checks. A raw GGUF can be listed for preparation without becoming a selectable model. Keep auxiliary MTP files with the weights. A filename or configuration hint does not prove that the engine uses MTP.
- **llama.cpp** inspects bounded GGUF metadata and compares architecture names with the matching source registry when available. It skips common projectors, MTP sidecars, empty files and incomplete split sets. Custom binaries without a source registry need a live load check.
- **oMLX** inspects configuration, tokenizer, Safetensors files, shard indexes and installed Python model modules where available. A Colibrì download with Safetensors files is not treated as an MLX model. One selected directory is exposed to the runtime at a time.
- **EXO** controls its own catalog. Use a supported model card and the repository mapping described above. On startup LIM creates a temporary read-only view for EXO using directory links. The EXO setting is application-level protection, not an operating-system sandbox. Restart the node after adding imports. The dashboard writes into `LLMs/EXO`. oMLX can also inspect completed models there. Removing a dashboard download can affect oMLX. LIM does not delete models, intercept external dashboard deletions or sync files between Macs.
- **Splash** asks the selected build to inspect the target and match a DFlash2 draft. A compatible draft can serve multiple editions of a family. [Pairing and storage](#draft-matching-and-storage) explains where to put it.
- **Ollama, LM Studio, Unsloth Studio and Strata** keep their native libraries. No native file or profile is copied by a shared scan.

**Storage overrides and recovery**

The global **Engine installations** location controls managed downloads, builds, caches and EXO node storage. Selecting a new path does not relocate files or relink existing executables. Use **Installation** to select a version. The global **Shared model library** location follows the selected disk for builds that used the previous shared root. **Choose models folder** overrides it for one installation. **Use shared library** restores the shared path. Save the installation after changing it. **Reset to default** selects the default directory without moving files. Use distinct real directories, keep external disks mounted and stop engines before changing paths.

Older workspaces retain separate libraries until migrated. Avoid dragging a compiled Python environment or an existing CMake build between directories. Rebuild under the new path or validate its launchers and dependencies. Back up the entire workspace and both LIM settings files. Preserve aliases and path-keyed profiles, then confirm saved model IDs. A recognized migration marker lets LIM repair stale managed paths left by an older session when the old folders are absent. It never relocates files automatically. Restoring an old workspace requires restoring matching settings and the previous plugin with Harness closed. Keep any newer downloads and changes separately.

The local `lim-model-index.json` contains model paths and metadata. Refreshing compares file signatures and reuses unchanged descriptions. Build and catalog checks are repeated for current compatibility. No whole-model hashing, background library polling, automatic downloads or speculative loads are required. The index is optional and can be rebuilt with a refresh. Reuse of previous on-disk inference cache entries is not guaranteed after a move.

### Folders and builds

Choose a writable parent for the managed **LIM** folder. Creating it does not download all engines. Colibrì, llama.cpp, oMLX, EXO and Splash can be prepared from source. Ollama, LM Studio, Strata and Unsloth Studio normally use their installed CLIs and native libraries. A previous custom directory is usable through manual path selection.

Each managed download or local ZIP import uses the same layout, even after the engine folder has been removed. The following example uses llama.cpp. Colibrì, oMLX, EXO and Splash follow the same rules.

```text
~/LIM/
├── Engines/
│   ├── colibri/
│   ├── exo/                    Also Node and Tools
│   ├── splash/                 Sources, Builds and Cache (including drafts)
│   ├── omlx/
│   └── llama.cpp/
│       ├── Sources/            Additional revisions in Versions/
│       ├── Builds/             One directory per build
│       └── Cache/              Private to llama.cpp
└── LLMs/
    ├── My-GGUF/
    ├── My-MLX/
    ├── organization--model/    EXO import
    └── EXO/                    EXO dashboard downloads
```

- **Fresh, empty or deleted engine folder.** Download again from Installation. LIM first validates the downloaded source tree in temporary storage. It recreates the managed folders and places the repository in Sources. Empty Sources folders are reusable, including folders containing only Finder metadata. Simply opening the plugin does not trigger a download.
- **Another version.** A populated checkout is preserved. Additional downloads go under Sources/Versions using a short revision ID and a unique suffix. Managed builds remain siblings under Builds. Existing references to older Builds/Sources paths can still be resolved. Avoid deleting Sources if you want to keep those additional source revisions. Saved executables remain separate.
- **Existing model files.** **Use shared library** selects the shared weights from either checkout or a recorded build. A custom model directory can still be chosen. **Keep the current model library** is selected by default when the configured directory exists. A download never recovers weights you deleted yourself. Back up the library before deleting an engine.
- **External and modified builds.** Choose separate source, model and output paths in Installation. Manual checkouts outside managed folders retain their own paths. An installation cleanup only removes saved links to missing, automatically named build directories under a readable managed Builds folder. Partial builds and external entries are retained. The cleanup does not delete files, modify model profiles or automatically switch to another executable.
- **Recovery.** If the most recent revision disappears, LIM looks for a valid primary checkout and other saved revisions. If a checked-out project was previously mixed into the engine root, the plugin does not relocate arbitrary user files. Move only confirmed project sources and rebuild from the new location. CMake stores absolute paths. New macOS builds of llama.cpp look up their bundled runtime libraries relative to the binaries via `@loader_path`.
- **EXO.** Node and Tools remain additional engine-specific directories. Ollama, LM Studio, Strata and Unsloth Studio continue using their native libraries.

| Project | Recommended library | What to include |
| --- | --- | --- |
| Colibrì | `~/LIM/LLMs` | A subfolder per model with metadata and any MTP files |
| llama.cpp | `~/LIM/LLMs` | GGUF files, including subfolders. Vocabulary-only files are excluded. |
| EXO | `~/LIM/LLMs` | Local MLX imports with EXO cards, plus EXO/ downloads |
| Splash | `~/LIM/LLMs` | GGUF files or complete MLX folders. See [draft pairing](#splash). |
| oMLX | `~/LIM/LLMs` | One folder per MLX model with weights and configuration |

Keep llama.cpp's upstream `models` assets separate from your `LLMs` library. Prefer a folder per model. Keep every engine’s profiles and caches separate.

1. Open **Manage → Installation**. Verify the detected CLI or choose a source folder, executable and model library as applicable. Check the build location before downloading.
2. Use the managed download, a trusted local ZIP or an existing checkout. Review the project and revision before authorizing a build. Compiling executes code from that source.
3. For an alternate build, use **Add version** and give it a descriptive name. Keep a working build until the new one has loaded a test model. A different build can use the same engine's existing library.
4. Stop the service, select **Use this version**, check paths and refresh the catalog. Recheck features such as Metal, RPC or cache support after switching. To roll back, stop and select the earlier version.
5. Keep backups of weights and custom sources before deleting anything. Recreating the directory layout cannot restore deleted weights.

#### Build recipes and upstream projects

- [Colibrì](https://github.com/JustVugg/colibri/blob/main/c/Makefile) compiles all registered families by default. The selective mode uses those recognized in the library with `make -B` and `METAL=1` or **CPU only**. For new families, a new build may be needed. The availability of the Metal graph depends on the model.
- [llama.cpp](https://github.com/ggml-org/llama.cpp/blob/master/docs/build.md) uses CMake Release with native, Metal and Accelerate optimizations for `llama-server` and `ggml-rpc-server`, without a compiled web interface. If CMake is missing the plugin tries to prepare it in a local Python environment.
- [oMLX](https://github.com/jundot/omlx) uses a separate Python 3.11–3.13 environment. The custom build runs `make install` and requires the Xcode Metal compiler. **Without custom kernels** uses `make install-no-kernels`. Both can use MLX on the GPU.
- [Splash](https://github.com/incoai/splash) builds Metal kernels with make and installs pinned Python dependencies into each build. [First run and profiles](#splash).
- [EXO](https://github.com/exo-explore/exo) has a separate node and dashboard setup. See [EXO](#exo) for the additional directories.

For the other integrations, install [Ollama](https://ollama.com/), [LM Studio](https://lmstudio.ai/), [Strata](#strata) or [Unsloth Studio](https://github.com/unslothai/unsloth) and verify the corresponding CLI. Their supported model families and command-line flags can vary by revision.

### Provider addresses

The left side of the connection is stable. Harness sends OpenAI Chat Completions requests to the LIM gateway. The gateway translates and forwards them to the selected service. Use the gateway URL for a manual provider, even if the native service also offers an OpenAI endpoint.

| Engine | Provider ID | Gateway URL in Harness Models | Service |
|---|---|---|---|
| Colibrì | `colibri-local` | `http://127.0.0.1:8000/v1` | Dynamic private port |
| Ollama | `ollama-local` | `http://127.0.0.1:8012/v1` | 11434 |
| LM Studio | `lmstudio-local` | `http://127.0.0.1:8011/v1` | 1234 |
| llama.cpp | `llamacpp-local` | `http://127.0.0.1:8014/v1` | 8080 |
| oMLX | `omlx-local` | `http://127.0.0.1:8015/v1` | 8100 |
| EXO | `exo-local` | `http://127.0.0.1:8017/v1` | 52415 |
| Unsloth Studio | `unsloth-local` | `http://127.0.0.1:8016/v1` | 8888 |
| Splash | `splash-local` | `http://127.0.0.1:8019/v1` | 8119 by default |
| Strata | `strata-local` | `http://127.0.0.1:8018/v1` | 8081 by default |

The gateways are local and private for Harness. The ports of the eight services in addition to Colibrì are configurable. Keep the gateway addresses indicated. A third-party service that is already open can prevent the change. Close it from the program that started it. llama.cpp, Splash and Strata each use a temporary key managed by the plugin. For other services, use the local settings supported by the driver. The plugin does not disable an existing protection.

**If Harness requires an API key**, LIM can provision the non-secret value `local-only` for a recognized loopback gateway when the Harness credential API is available. If prompted, enter `local-only` in the local provider's API key field. Existing keys are preserved. Avoid duplicate providers for a single gateway. This placeholder applies only to the LIM gateway. The authenticated connection from LIM to Unsloth Studio uses a separate real key.

Treat a missing provider, a missing catalog entry and an unloaded model as separate issues. Recheck registration first, then the catalog, then loading. A model remaining in Harness **Models** after **Stop** is a registered entry. Check **Service** to see whether it is running. Keep Unsloth's real service credential in its authentication controls.

## Panel and lifecycle

Overview keeps one grid in this order on every refresh and engine switch.

**Colibrì → Ollama → LM Studio → llama.cpp → oMLX → Unsloth Studio → EXO → Strata → Splash**

The number of columns adapts to panel width. Starting an engine keeps its card in place. The status text and buttons remain available even with motion disabled.

| Appearance | Meaning |
|---|---|
| Neutral | Check the badge for readiness, setup requirements or an external service. |
| Amber with a moving highlight | Starting, loading, downloading on EXO or stopping. |
| Steady amber | Waiting, deferred loading or a paused cluster deployment. Read the status before taking action. |
| Emerald and turquoise | Running or processing. A compute-only EXO node can be sharing resources without serving local chat. |
| Red with one brief pulse | An error occurred. Open **Manage** for details. Use **Retry** if available. |

The active card uses a static gradient and a slowly pulsing dot. Enable **System Settings → Accessibility → Display → Reduce motion** for static indicators. Effects use CSS within the panel. They add no requests to the engines or polling timers. The header shows current activity. Longer notices appear below the grid.

Use **Start** on any of the nine cards. **Manage** opens settings. LIM runs one managed engine at a time. Starting another engine can stop the current one. Select the destination model in the chat to continue that conversation.

| Card control | What it does |
|---|---|
| Green **Start** | Starts the engine. For EXO, this joins the saved cluster in the saved role. |
| Amber **Starting…**, **Loading…**, **Joining cluster…**, **Loading model…**, **Restoring model…**, **Switching model…** or **Stopping…** | LIM is changing state. Wait for the operation to finish. |
| Red **Stop** | Stops a running service, including one reporting an error. For EXO, this Mac leaves the cluster. |
| Red **Retry** | Repeats a failed start when the engine is offline and ready to try again. |
| Disabled control | Wait for active work to finish or open **Manage** to check requirements and external sessions. |

### Chat controls

Select the **Local Inference Manager** preset in a Harness conversation. The composer provides two compact selectors and a single settings button. Engine and model menus open next to their controls. Neither menu dims the conversation. Other presets keep their usual controls.

| Control | How to use it |
|---|---|
| Engine | Open the grid to see the nine integrations in their usual order. Choose an available engine to switch. Selecting the active engine opens its models when Harness provides a model directory. |
| Model | Choose from the active engine's catalog. Search by name or ID when more than five entries are available. The highlighted loaded model and the model selected for this chat can differ, particularly during deferred loading. |
| Settings gear | Open the existing LIM dashboard over the current conversation. Use **Manage → Assistant** for communication profiles and tools, or **Manage → Models** for model settings. Save your changes before leaving. Choose **Back to chat** or press **Esc** to return without opening a new session. |

**Read the grid.** Green means active, amber indicates loading or standby, blue indicates processing, red indicates an error, and gray labels explain availability or setup requirements. A compute-only EXO worker is marked separately. The grid uses three columns on a wide window and two in a narrow one. Use the arrow keys to navigate enabled cards, Enter to choose, and Esc or an outside click to dismiss. Closing a menu does not cancel an operation already in progress.

**Join EXO from chat.** Hover over the EXO card or focus it to check the cluster name, role and download policy in the menu header. Select **EXO · Available** to join with those settings. Available means the node is configured, not that a model is already running. A worker contributes compute only. New configurations use **Coordinator + compute**, `LIM-Home` and downloads enabled. To change them, leave the cluster, open **Overview → EXO → Manage → Service**, edit the node and choose **Save node**. The next join uses your saved settings. If they changed while the menu was open, refresh it before joining. Use only a trusted network. Permission to download lets cluster or dashboard activity request files on this Mac.

Only an explicit join starts a stopped EXO node. Sending a message or enabling automatic switching alone cannot enroll it. **Compute only** shares resources without opening a chat endpoint. **Coordinator only** requires compute elsewhere. Review [restart behavior](#resume-exo-after-a-restart) if no model appears. The busy-cluster checks still apply when leaving.

**If EXO asks to leave the cluster**, review the activity shown. Choose **Cancel** to keep the current service. Cancelling does not count as a failed model load. To switch later, select the destination again. A new confirmation may be required if cluster activity has changed.

**If you leave the chat during catalog setup**, return to LIM and select the target again if needed. LIM discards the pending selection after leaving the mode. An engine command already submitted may finish. Check Overview before retrying.

**During a switch**, the old engine can show **Stopping** while the destination waits. Elapsed time measures the current operation, not time remaining. A high or critical memory warning concerns the entire Mac. Close other memory-heavy apps or review the context budget before retrying. The chat picker no longer requests separate system pressure readings or computes per-model size badges. This indicator adds no idle monitoring loop and never changes your model profile.

**Refresh models** checks the current resident state and reloads the Harness directory. **Synchronize models** is available for catalog entries missing in Harness. To scan newly downloaded files, use **Service → Update catalog** in the dashboard first. If Harness does not expose a compatible session directory, the native Harness model control remains available.

#### Reading the engine tooltip

Hover over the engine name briefly or focus it with the keyboard. The tooltip is read-only. It uses the latest chat snapshot, without issuing an inference, reading model files or running a separate polling loop. There is no quick settings form in the chat.

- **Profile** and **Tool groups** summarize which groups LIM allows for this conversation. Harness permissions still apply. **Scope** shows where the policy comes from.
- **Thinking request** describes the requested setting. The engine may handle it differently. Check **Performance** for observed reasoning.
- **Context** is the reported running context or runtime budget in tokens. It does not measure remaining space or cache hits.
- **MTP** appears when the integration exposes a setting or status. **Requested** is distinct from confirmed **Active**. **Auto** leaves the choice to the engine.
- A dash means the running value is unavailable. Deferred models can show a profile before their runtime details exist. Pending changes may require reloading the model.

#### Last delivery

After a successful turn, hover over the active engine in the chat. **Last delivery** describes the latest recorded request for that engine when its model and session match. Switching engines does not transfer KV memory. Harness supplies the conversation and the receiving model processes its own prompt. A correct answer alone cannot prove cache reuse.

| Indicator | How to read it |
|---|---|
| Messages in → sent | Message entries before LIM filtering and in the first outgoing request. A verified metadata entry can disappear or be merged without dropping a conversation turn. |
| User, assistant, system, tool results | Counts by role after filtering. Developer instructions count as system entries. A tool result is separate from an available tool definition. |
| Tools sent | Number of tool definitions in that request, which may be lower than the number allowed by your profile. |
| KiB | JSON body size, excluding HTTP headers. This is neither the number of tokens nor memory allocated for the model. |
| Input tokens and reuse | The engine's reported input and cached token counts. **0 reused** requires an explicit zero. **Not reported** means no usable measurement. A fast answer or a matching prefix cannot establish reuse. |
| Turn total | For a continuation, message counts and size refer to the first request. Token counts use available turn totals. |

With every tool group disabled and no tool history, LIM omits a directory-only reminder only when its matching user question and Harness snapshot are authenticated and unambiguous. User-written paths remain in the question. With tools enabled, a compact working directory can still guide file operations. A missing proof, edited reminder or ambiguous pair stays untouched. Colibrì respects its runtime compaction switch.

The summary keeps aggregate counts in process memory with a temporary session digest and model identity. It stores no prompt text, file paths or answers. No extra inference or disk trace is generated. A missing session identifier, a new process or a different chat can leave the summary unavailable. Existing context limits, compaction and model recall still apply. If recall is poor, compare role counts and the first question across engines before assuming the history was lost.

#### Memory and loading

1. Use **Overview → Mac resources and engine ports → Check Mac** to check current pressure. Review model warnings in the dashboard. Missing size information is not a guarantee of available memory.
2. **Check Mac** in the dashboard shows a separate on-demand snapshot. Known weights and cache budgets above 72% of physical memory trigger a warning. Strata uses a more conservative 55% threshold and flags the last model observed under high pressure in this run. When LIM inspects an idle installation with an older Strata catalog, it attempts one offline metadata refresh per catalog. Only matching IDs receive missing sizes and updated capabilities. Use Update catalog for downloads, removals or permission changes. Known GGUF files are counted once per file identity, even when used for multiple roles. Expert packs, scratch buffers and other allocations can increase demand. Mapped files may occupy less RAM than their size on disk.
3. In Balanced and Conservative modes, on covered local load paths LIM checks macOS pressure before allocating weights. A critical reading is checked again after 650 ms. Two critical readings stop the attempted load. Free resources and retry manually. A high reading alone is advisory. Missing telemetry does not block a load. An existing engine may already have stopped. A running model is not forcibly evicted.
4. Startup progress in the chat selector is read-only for **all nine engines**. The only exception in the dashboard is an active llama.cpp RPC transfer. The elapsed time is not an ETA. If an update is delayed for more than four seconds, the loading card marks stale information instead of repeating an old pressure warning. A delayed status request never replays the original launch. Wait for readiness or an error. Use **Overview → Stop** for a running engine. From chat, open the gear, choose **Stop**, then **Back to chat**. Switching engines also stops the previous one, subject to ownership and cluster checks. The Harness generation stop control and benchmark controls remain separate.
5. **First request** marks a deferred model. **Selected** describes the session choice. **Loaded** indicates runtime readiness. **Check status** means a resident query failed. Refresh the models before relying on the previous value. An older response cannot overwrite a newer engine selection.

**Dashboard → Memory protection** applies to future LIM loads across all nine engines. It never reduces context, quantizes weights or changes MTP automatically.
 
| Mode | During loading |
| --- | --- |
| Balanced (default) | Stop a supported load after at least four seconds of consecutive critical readings. |
| Conservative | Stop after two seconds critical, or at least four seconds high or worse with current swap up at least 512 MiB since the first sample (256 MiB for a memory-intensive model). |
| Monitor only | Keep warnings and measurements. Skip pressure-based refusals and cancellations, including the preflight block. |

Pressure and swap are **Mac-wide**. Other applications can affect either. LIM samples about every two seconds during explicit loads. Missing pressure or a sampling gap over five seconds resets the streak. No new idle timer runs. Colibrì startup, Strata, Splash, llama.cpp, Ollama, oMLX preload and Unsloth use cooperative cancellation. Cleanup can take time. EXO and LM Studio use observation during loading to protect shared work. Preflight still applies where supported. The 0.65-second delay occurs only after a critical reading. A normal second reading allows the load to proceed. A warning during an LM Studio or EXO load does not end the service because other applications or nodes may depend on it. If needed, wait for the operation to finish, check for shared work and use Stop in Overview. Deferred oMLX loading inside the first generation, recovery and already running responses are never cancelled by the sampler. System limits can still cause failures.

**Last load** in the model communication section shows the observed pressure peak, maximum swap growth, outcome and duration for the saved model settings. Prior critical pressure raises a warning. A separate local file, `lim-resources.json` beside the manager settings, holds at most 64 hashed engine, model and profile keys with aggregate counts and last measurements. No conversation text, model names, paths, credentials or session identifiers are written there. Quit Harness and remove that file to reset history. A changed profile starts a separate record. Very short or implicit loads may lack readings. Turn time is observed locally and includes processing beyond token decoding.

**Last delivery** reports removed model switch notices and shows a reuse bar only when both token counters are valid and the input is positive. New tokens are input minus reuse. A llama.cpp disk log confirms an SSD read, with a special label on the first inference request of a newly spawned process. It cannot identify the original writer. A paged oMLX hit does not distinguish RAM from SSD. Generic hits have an unknown source. Missing counters are distinct from measured zero. Warm-ups and retries can consume the first request.

### Service startup and model loading

**Auto-start on send** controls whether a request can start a stopped service. **Deferred loading** controls when the selected weights enter memory. Neither setting authorizes joining an EXO cluster.

| Auto-start on send | Deferred loading | What to expect |
|---|---|---|
| Off | Off | Start explicitly. Load the selected model as part of activation. |
| Off | On | Start explicitly. The first request loads the selected model. |
| On | Off | Start from the panel or on demand. A panel start loads the model immediately. |
| On | On | A first request can trigger both operations. Allow time for startup and loading. |

An empty library can still permit service startup, for example with Ollama or LM Studio. **Selected** describes the target for the chat. **Loaded** requires runtime confirmation. Deferred loading saves idle memory at the cost of a slower first response.

### Changing engines or models

LIM normally manages one inference engine and one selected model at a time. Choose the engine in the local chat control, then choose from that engine's catalog. Wait for in-flight work to finish. LIM checks the target, releases the old managed service and prepares the new one. An external process or active cluster can require your intervention. A pending selection may synchronize at first send. This is scoped to the chat, so changing a local model need not change the default model for other presets.

**Reselect** indicates that the chat is waiting for an explicit choice. Open the local selector, choose the engine and confirm an available model. You can also choose the previous one again. As long as the change remains incomplete, sending stops before inference even with Auto-start on send enabled. An engine still in memory can remain available for other conversations. The notice concerns the individual chat.

The control is valid for Colibrì, Ollama, LM Studio, llama.cpp, oMLX, Unsloth Studio, EXO, Strata and Splash. The plugin saves the waiting state in `choices` in the private preference file before the preparation of the new service. Selection, startup and validation must be successful to release the block. An empty catalog still requires the choice of a model. The reopening of Harness preserves the block. Loading errors detected at the first request by the gateways are also associated with the request concerned. A late response cannot invalidate a more recent choice. A voluntary generation cancellation does not require a new selection.

The control on the turn is limited to the local preset. The LIM selector does not save Harness's global preferences. In a new Standard or PTC chat, check that the previous provider is still selected.

Use **Service** for process status and catalog refresh, **Installation** for paths and versions, **Models** for profiles, **Assistant** for request content and **Performance** for evidence. For llama.cpp, **Cluster** holds the RPC controls. Save a profile to retain it. Apply or reload when changing startup settings. Check the live configuration after a reload.

## Communication profiles

```text
Harness conversation in the LIM preset
  → resolve the engine and model for this chat
  → select instructions, tools and relevant context
  → compact eligible older history if under pressure
  → budget space for input, output and tool results
  → engine gateway and native request format
  → stream the reply or handle a tool call through Harness
  → record available timing, token and cache counters
```

This is a conceptual view. Harness owns the conversation and tool permissions. The plugin controls what it can pass along the managed path. A tool call may require a follow-up request containing the result.

| Assistant profile | Tool set | Practical example |
|---|---|---|
| Quick chat | None | Explain an algorithm or review code pasted into chat. |
| Essential files | Read, write and edit | Update a known Markdown file without access to the shell. |
| Development | File tools, search and terminal | Find an implementation, change it and run its tests. |
| Custom | Your chosen switches | Enable reading and search for a review with no edits. |

Colibrì also provides **Chat only** to change the tool set alone. Its **Quick chat** shortcut requests disabled reasoning, light context, continuity, stable slot affinity and compact descriptions. Check individual switches after choosing a shortcut. Disabling a tool prevents offering it on future requests. Previous messages and results can still be part of the chat.

- **Instructions and titles.** LIM keeps its static prefix stable where possible and avoids adding a changing timestamp or session ID. Rename a chat from the Harness sidebar. Automatic title generation is suppressed on the managed path to avoid a separate inference.
- **Tool descriptions and reminders.** Compact descriptions reduce repeated input. Unneeded runtime reminders, including those for disabled Computer Use, can be filtered. Turning on tools changes the prompt and can invalidate prefix reuse.
- **Files and selections.** Refer to a specific path and section. Avoid pasting the whole repository. An enabled read tool can still return a large result.
- **Thinking.** Off requests suppression where supported. The template, engine and model decide whether it takes effect. Hidden reasoning and absent counters do not prove zero computation. Check the response diagnostics.
- **Long answers.** Eligible text replies cut off at the output limit can continue automatically while space remains. The plugin checks for overlap and repetition. It can stop early for unsafe joins, structured or tool output, cancellation or exhausted context. Inspect the result before asking for the next section. Verify any file operation before repeating it.

### Response budget and continuation

For automatic continuation, leave the model's **Response limit** (Colibrì **Maximum output**) unset, turn thinking off and use a plain text turn without tools. Enable continuation. An explicit output limit can prevent recovery. A reported length stop can trigger up to two extra calls, each subject to remaining space and compatibility checks. A normal stop, a transport error or an interrupted write is a different case. This feature cannot guarantee a complete artifact.

For the eight drivers using the shared request budget, LIM estimates input from serialized size and message overhead. Once three usable measurements exist, it uses recent samples from up to six matching requests, grouped by model, context, reasoning and tool presence. It keeps a safety margin. The effective allowance is bounded by the profile limit (8,192 tokens when unset), any smaller explicit request limit and the estimated space left. Fewer than 32 available tokens can stop a request before inference. Colibrì has a separate dynamic budget based on its active context and output limits.

### Compaction under pressure

The context window must hold instructions, the conversation, tool schemas, results and new output. A larger response ceiling leaves less room for history. A larger context can cost more memory. Choose the smallest window that comfortably fits the task and check the matching window in Harness after changing it.

| Strategy | Additional model work | When to choose it |
|---|---|---|
| Local | JavaScript prepares the historical summary. No summary inference on the managed path. | Start here to minimize background work. |
| Automatic | Tries local reduction first. Can request a targeted prose summary if necessary. | Older assistant explanations dominate the chat. |
| Native | Harness controls summarization and can call the model. | You want Harness's own compaction behavior. |
| Follow the engine | Inherits the engine preference where offered. | Keep chat overrides aligned with the engine. |

**Local compaction** operates only on the historical range supplied by Harness. Compatible, unnumbered local summaries can remain at the start of the next summary. Indexed records keep their reference boundaries. Repeated successful tool outputs can use references. If space requires excerpts, LIM keeps the beginning and end and looks for an important diagnostic in the middle. Explicit error records and user requirements remain protected. Excerpts are necessarily incomplete. Verify original files and logs before relying on omitted details. Live tool results are not silently truncated. This pass does not require another model request.

A summary is lossy. Store exact requirements, code and decisions in project files when they must survive a long session. If the protected portion alone fills the window, local reduction can fail. Shorten large results, raise the supported context with memory to spare or start a new task with a verified handover.

### Reading the request

After a normal chat request open **Manage → Performance → Input breakdown**. Expand the details under Context efficiency (Prefix and inference for Colibrì). This view needs a tagged conversation. Keep cache affinity enabled on Colibrì for the comparison. Title requests and auxiliary summaries are excluded.

The bars show serialized UTF-8 bytes for instructions, earlier messages, the final user message, tool definitions and tool results after filtering. A tool follow-up can have no new user message. The estimate divides bytes by four and rounds up separately. Code, multilingual text, media, template overhead and different tokenizers can cause substantial differences. Use the engine's input and cached token counters for actual consumption. A continuation can include several calls while the breakdown describes only the initial request. The estimates never set generation limits.

LIM compares up to 512 initial messages within 2 MiB for the current conversation and slot. The first changed position is one-based. The comparison stores keyed fingerprints in memory. An unchanged message does not prove a KV hit. Instructions, tools, template, inference settings and model changes can still force recomputation. Switching engines preserves chat history, not KV tensors. The persistent cache controls described below remain opt-in.

## Context and caches

| Resource | What it holds | What changes it |
|---|---|---|
| Chat history | Messages and summaries managed by Harness | Editing, compaction or starting another chat |
| KV or prefix cache | Model-specific attention state from earlier tokens | Changing the prefix, model, template, build or execution layout |
| Expert cache | Frequently needed MoE weights | Routing, memory budget and backend |
| Resident model | Loaded weights and runtime buffers | Unloading, timeout or process exit |
| RPC weight cache | Reusable tensor files on an opted-in worker | Different assigned weights or manual clearing |

**Flash Attention** changes how attention is computed and can reduce intermediate memory traffic. **KV precision** changes storage for attention state. Lower precision can free memory and affect quality or throughput. **Prefix reuse** avoids recomputing matching input. All three are independent of the quantization of the model file itself. Prefer native precision or F16 initially. Use actual cached-token counters where available.

### Cache behavior by engine

A conversation can survive an engine change even when no cached computation survives. Harness sends the relevant history to the next engine. Each runtime decides whether its own earlier work can be reused. Sharing a GGUF file never transfers a live KV cache from one engine to another.

**For Splash**, open [Prefix reuse and storage](#prefix-reuse-and-storage). Automatic is the default for an unset quota. The last-request SSD indicator requires explicit evidence from Splash.

#### Enable persistence for llama.cpp or oMLX

1. Open **Manage → Models** and select the model. In **Advanced settings → Conversation cache** choose **Persistent on SSD**. To start, leave the other fields on Auto. Persistence is optional. The initial value is **Temporary** and the profiles already saved are respected.
2. Save the profile. Reload the model and run a turn. To give the engine time to save, use **Stop** or the LIM engine change. A forced closure can lose the latest changes.
3. Go back to the same chat, select the same engine, the same build and the same model. Add a message and check **Performance**. The presence of data on the disk does not guarantee the recovery of tokens.
4. **Check cache size** reads the occupied space on request. Stop the engine before confirming **Clear cache**. This clears variants of the selected model in the current library and preserves weights and other engines’ caches. Returning to **Temporary** leaves existing saves on disk.

#### Restart reference

| Engine | Cache after restart | Path in the standard structure |
| --- | --- | --- |
| llama.cpp | Optional, only if the CLI offers verified native parameters | `~/LIM/Engines/llama.cpp/Cache/LIM-llama-KV` |
| oMLX | Optional, via native paged cache | `~/LIM/Engines/omlx/Cache/LIM-KV` |
| Colibrì | LIM manages the affinity of slots during execution. Adapter-specific checkpoints may be available | Engine management |
| Ollama | Keep-alive applies during the current service lifetime only | Engine management |
| LM Studio | The runtime may use internal caches and checkpoints. LIM cannot guarantee reuse after restart | Runtime management |
| Unsloth Studio | Studio manages its own settings independently of standalone llama.cpp | Managed by Studio |
| EXO | The cluster checks the status of the model and its parts. LIM does not move blocks between nodes | Cluster management |
| Splash | Automatic, Off or Custom per model. The same prefix and compatible runtime state are required | `~/LIM/Engines/splash/Cache/prefix/<model-id>/` |
| Strata | Active prefix reuse may be reported during a run. No managed restore on restart | Native Metal engine |

Shared workspaces keep caches under the respective engine directory, including when a custom model folder is selected. The llama.cpp, oMLX and Splash cache formats are independent. Keep their cache directories separate. Files can contain conversation data in a recoverable form. Use non-synchronized local private paths. LIM does not encrypt the cache and does not include it in the profile export. Check the persistence choice before importing a profile.

The recovered tokens come from the explicit counters of the engine. **Not measured** indicates missing or inconsistent data. Zero is a measure. The number of prompts or blocks detected at startup is separated from the tokens retrieved during a request. For llama.cpp the SSD read indication only appears if the process has reported a disk loading during sending. For oMLX, the paged cache confirmation does not identify the RAM or SSD level alone.

**First text** measures the wait after sending to the engine and includes the reading of the prompt. **Generation** measures the interval between the first and last text fragment. An answer delivered together appears as **Single chunk**. Loading and boot durations are shown separately when available.

## Model settings

Start with automatic values and adjust one variable at a time. Keep the model, chat prefix and tool selection fixed while checking a change. These ranges are input limits in LIM. An installed backend or the model metadata can impose smaller limits.

| Common field outside the dedicated Colibrì editor | Accepted values | Effect |
|---|---|---|
| Context | 512–1,048,576 tokens, initial target 8,192 subject to model limits | Input and output capacity. A gateway limit may differ from native allocation. |
| Response limit | 16–262,144 tokens, below context | Caps new output. Actual space also depends on the prompt. |
| Temperature | 0–2 in steps of 0.05 | Lower settings usually produce more predictable choices. |
| Top P | 0.01–1 in steps of 0.01 | Restricts the cumulative probability mass used for sampling. |
| Thinking if supported | Initially off | Requests the runtime's supported reasoning mode. |
| Continue long answers | Initially on | Permits guarded follow-up generation for suitable text. |

Keep a separate export for each engine and each model where offered. Save before exporting. Review differences when importing, verify paths and model identity, then reload. Configuration files do not carry the model weights or a running process. Review exported paths before sharing.

<a id="colibri"></a>
### Colibrì

Select the project containing `c/coli`, its `c` directory or the script itself. Set Python if needed. A complete build prepares the registered families even with an empty library. Selective compilation follows recognized families in the library and can require another build after adding a new architecture.

**Model layout.** Give each model its own directory within `LLMs`. Keep related files together. For a supported GGUF, refresh the catalog and use the import control to create the Colibrì metadata. Inspect the detected architecture before enabling acceleration. An adapter, a projector or an MTP sidecar alone is insufficient.

#### Model profile and resource controls

| Control | How to use it |
|---|---|
| RAM (`--ram`) | Set a model budget in GB. Leave space for macOS, Harness, KV and temporary buffers. Watch swap and pressure before increasing it. |
| Context (`--ctx`) | Respect the detected model maximum. Increasing it can grow KV allocation even for a short response. |
| CPU expert cache (`--cap`) | Limit retained experts per layer where supported. Larger values can trade RAM for fewer reads. |
| Processing | **Original** follows the selected build. Choose CPU or Metal GPU where compatible. A successful Metal initialization alone does not confirm an active GPU graph. |
| Metal expert cache | Start with **Native**. Custom budgets start at 512 MiB and stop at the smaller of 16 GiB and one quarter of physical memory. A 24 GiB Mac allows up to 6,144 MiB. |
| Maximum output, Temperature, Top P · token | Control response length and token sampling. Temperature accepts 0–10. Token Top P accepts values above zero up to 1. |
| Top K · experts, Top P · experts | Fixed or adaptive expert routing where supported. These affect the MoE computation separately from token sampling. |
| KV slots | 1–128 subject to the model ceiling. Additional slots cost memory. Use one for managed MTP. |
| Engine queue and timeout | 0–10,000 internal requests and 1–86,400 seconds. A longer queue cannot accelerate a single request. |

For a large MoE model, a smaller resident expert set can leave room for context. The engine may fetch more weights from SSD. Watch disk reads, pressure, swap and response time together. A dense model has no equivalent expert routing benefit. GPU acceleration, MTP and SSD streaming can coexist only when supported by the actual adapter and build.

#### Conversation memory and prediction

Native mode leaves prefix handling to the build. Optimized and custom modes use adapter-specific controls. For `qwen36`, the custom prefix store accepts 64–4,096 MiB. For `deepseek_v4`, tune the minimum prefix (64–1,048,576 tokens), checkpoint count (1–4) and disk policy (disabled, prefixes or prompt end as well). Explicit environment overrides can take precedence. Keep **Engine KV Diagnostic** off for everyday use. Enable it briefly when checking a suspected miss, reload and inspect a new turn.

The managed MTP controls require a recognized `qwen36` head and a single KV slot. Automatic leaves the decision to Colibrì. Explicit activation checks the detected embedded, external or container head. The Metal path requires the compatible non-dense container case. Draft depth (0–7) is available with explicit CPU MTP. Keep the original weights when testing. A similarly named sidecar does not prove compatibility. Draft verification costs time, so acceptance rate and end-to-end time matter more than the number of proposed tokens.

Use **Performance** to check the actual backend, compare Metal expert budgets or test MTP where offered. Comparisons generate real requests and can reload the model. Wait for restoration and verify the original profile after stopping. **Optimize for this Mac** suggests values for review. Apply them manually. Export the engine and individual model profiles separately before experiments.

### Ollama

Install the `ollama` executable and download a model in Ollama. Check the native library first. If you have configured a custom archive, verify that it contains the models you expect before refreshing. LIM starts `ollama serve` directly in the background with cloud use disabled for that process, one resident model and one request at a time. Stop an independently running server before asking LIM to own the same port.

| Setting | Range or choice | Practical effect |
|---|---|---|
| Batch | 1–2,048 | Larger prompt batches can improve prefill while raising peak memory. |
| CPU thread | 1–128 | Controls CPU parallelism. Leave headroom for the desktop. |
| Release after | 0–1,440 minutes | Zero keeps the model resident until shutdown. Use a short positive timeout to reclaim memory between tasks. |
| Flash Attention | Auto, On, Off | Use Auto first. Check runtime support before forcing a choice. |
| KV precision | F16, Q8_0, Q4_0 | Start at F16. Quantized caches require compatible attention support. Do not force Flash Attention off with quantization. |

Keep-alive can avoid reloading weights between messages. A resident model alone does not establish that the matching prompt was reused. Check the engine counters after a follow-up.

### LM Studio

LIM requires `lms` and prefers the headless **llmster** daemon. If it is unavailable or fails to start, LIM can try the installed desktop application when process ownership and the port allow. A running external session can block startup. Finish its work and close it in the application that owns it. A different HTTP port alone cannot resolve competing runtime ownership.

- **Batch of evaluation** accepts 1–2,048. Lower it if prompt processing causes memory spikes.
- **Flash Attention · GGUF** and **KV cache on GPU · GGUF** are runtime-specific toggles. GPU placement changes where attention data lives. It does not select a lower precision. MLX uses its own implementation.
- **LM Studio Compatibility** is optional. Start LM Studio from LIM, choose **Service → Update catalog**, select the exact model in **Models**, then click **Compatibility check**. LIM reads the local [models endpoint](https://lmstudio.ai/docs/developer/rest/list) without generating text, downloading weights or editing metadata.
  - **Thinking Off is available** means the model advertises `off`. When Thinking is disabled in LIM, the adapter requests `reasoning_effort: "none"`. The server decides how to apply the request.
  - **This model does not list Off** means other levels were reported. LIM does not force an unsupported Off value.
  - **No reasoning options reported** means the server did not supply a usable list. This alone cannot tell you whether the model reasons.
  - You can chat in all three cases. If needed, review the model and selected runtime in LM Studio, refresh the catalog and repeat the check. The previous online search and **Complete configuration** actions have been retired. Existing model cards remain available.
- **Headless setup** shows optional installation instructions. Detecting the `lms` command alone does not establish that llmster is installed. LIM checks [daemon status](https://lmstudio.ai/docs/cli/daemon/daemon-status) before startup. A server error after a successful launch does not trigger a second desktop session.
- **MLX startup errors** can come from the runtime, a missing component, an unsupported processor or memory pressure. Check `lms runtime ls` and the selected package. An unverified runtime means LIM could not establish the version. Do not delete weights to repair a runtime.
- **Stop** unloads the managed model and checks process ownership before shutting down llmster. Wait for the port to be released. A desktop confirmation can require attention. LIM avoids forcibly terminating an unrelated app.

### llama.cpp

Use a compatible `llama-server` and put complete GGUF weights in the selected library. The scanner descends two levels, skips vocabulary-only files and filters recognized projectors, MTP sidecars and later shards. Keep all shards together. Select the first part. LIM uses one slot and requests prompt caching. Start with RPC disabled.

| Advanced setting | Range | What to watch |
|---|---|---|
| GPU layer | 0–999 or Auto | Zero selects CPU-only execution and conflicts with distributed offload. Start with Auto for RPC. |
| Batch / Micro batch | 1–4,096 / 1–2,048 | Logical prompt batch and physical processing chunk. Reduce the micro batch first for transient memory spikes. |
| CPU thread | 1–128 | More threads can compete with other processes. |
| Flash Attention / KV precision | Auto, On, Off / F16, Q8_0, Q4_0 | Quantized KV requires Auto or enabled attention and compatible devices. |
| Minimum reuse | 0–65,536 tokens | Sets the threshold for attempting compatible reuse during processing. |
| Context checkpoint / Minimum range | 0–64 checkpoints / 0–65,536 tokens | Limits checkpoint count and spaces snapshots. Extra checkpoints can consume memory. |
| Conversation cache | Temporary or Persistent on SSD | Persistent mode requires the selected build's native save and restore options. |

#### Persistent GGUF state

[llama-server](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md)'s disk cache is experimental. LIM checks the options exposed by the selected build before starting it. If missing, select Temporary or update the build. The oMLX configuration is not touched.

- **SSD limit** accepts 128–65,536 MiB. Auto requests 4,096 MiB per variant. Allow another 512 MiB of RAM for the prompt cache in persistent mode.
- **Minimum prefix** accepts 32–65,536 tokens below the context size. Auto uses 128. This controls disk reuse separately from the runtime reuse threshold. Very small thresholds can lead to unnecessary reads.
- **Expiration** accepts 1–365 inactive days. Auto leaves expiry unset. Checks run on the next persistent start.
- Build, file metadata including shards, context, KV precision, attention, thinking and RPC layout can change the cache identity. Clear obsolete variants after manual weight changes. See [RPC distribution](#distribution-and-telemetry) for the separate worker cache.

### oMLX

Point LIM to the `omlx` CLI and a library containing one directory per MLX model, with `config.json`, tokenizer assets and complete safetensors weights. A filename alone cannot establish architecture support. LIM stages a temporary link to the selected model so the runtime sees that model. The context setting limits the gateway request.

**Standard versus custom kernels.** The standard environment uses MLX acceleration. The second build adds the project's compiled Metal extensions for supported operations. To compare, save each build under a separate name, select one with the engine stopped and test the same weights and settings. Check startup logs and memory pressure. Extra kernels need a compatible toolchain and workload. Keep the standard version if they offer no benefit.

| Control | Choices | Effect |
|---|---|---|
| Memory limit | 1–512 GB | Engine budget. Leave room for the rest of macOS. |
| RAM Cache | 0–256 GB | Hot blocks retained in memory. Zero removes this extra hot allowance. |
| SSD Cache | 1–2,048 GB | Auto with persistence requests 8 GB per cache profile. Several variants can coexist. |
| Conversation cache | Temporary, Persistent on SSD, Disabled | Temporary data is cleaned on normal shutdown. Disabled bypasses the paged cache. Neither deletes old persistent data. |
| Save the RAM blocks on SSD now | Toggle | With a positive hot cache, write-through can improve restart coverage at the cost of more writes. |
| Expiration | 1–365 days or Auto | Checked on subsequent persistent startup. Auto imposes no expiry. |
| KV precision | Native, Affine 8, Affine 4 | Requires a compatible configuration format. The runtime may convert only some layers. Check reported coverage. |

Use **Native** if the build cannot confirm compression support. Keep the model directory stable across restarts. Clear variants for that model with the service stopped before testing a clean load.

### Unsloth Studio

Finish downloading the desired weights in Studio and close any competing session. Verify the `unsloth` CLI, refresh the native catalog and choose the base model. The managed service uses the installed runtime and local Hugging Face library in offline mode for inference. Draft models and auxiliary files are not independent chat candidates.

**Authentication.** Automatic mode uses a separate Studio profile. LIM starts the equivalent of `unsloth studio --api-only --disable-tools -H 127.0.0.1 -p 8888` with the configured port. Let LIM launch it. A second manual process can occupy the port. LIM initializes a random password through the environment, checks the managed process and listener, then creates and verifies a dedicated API key. It reuses the key and can replace a rejected automatic key after HTTP 401.

In **Service → Authentication**, reveal the key for 15 seconds, copy it, verify it or rotate it with confirmation. Rotation verifies the replacement before revocation. Use **Verify** if revocation is pending. A copied key remains on the clipboard. With Studio stopped, **Use existing key** selects the regular account. LIM checks that key at the next start and leaves manual rotation to you. **Back to automatic** removes LIM's manual copy and returns to the dedicated profile.

> **Private credentials.** The default file is `~/.dsh/lim-unsloth/credentials.json` in the Harness profile. It stores the dedicated password, automatic key and any manual key in plain text. The directory uses mode 700 and the file 600. There is no Keychain encryption. Protect the account and backups. Credentials survive plugin removal. Keep the profile database and its credentials together. Never include them in a support archive.

**Inference.** Studio's own tools are disabled so Harness remains in charge of tool execution. **Speculative decoding** accepts Off, MTP, n-gram, MTP + n-gram, DFlash or DSpark. The selected engine and model must support the method and any required draft assets. Start with Off. MTP proposes future tokens from a compatible head, n-gram uses repeated patterns, and the draft methods require compatible resources. **Proposed tokens** accepts 1–16. More proposals can cost more to verify. **Top K** accepts 1–1,024 and **Min P** accepts 0–1 in steps of 0.01. These filter candidate tokens. If loading fails, disable speculation before changing other variables.

### Splash

Splash uses Metal and a small auxiliary model called DFlash2. The draft proposes tokens and the main model checks which ones it can accept. An acceptance count only measures accepted proposals. Actual speed also depends on verification cost, context length, memory pressure and expert reads.

#### Installation and first chat

1. Install the LIM archive in Harness. Open **Overview → Splash → Manage → Installation**. The plugin and the engine install separately. LIM never imports a test checkout or redirects the shared library on upgrade.
2. Use **Check Mac requirements**. Target an Apple M3 or later with macOS 26.4 or newer for this release. Provide Xcode with the Metal Toolchain and Python 3.12–3.14. LIM can also find a local Python through uv. The compiled engine performs a device check. Allow disk space for sources, build products, dependencies and drafts.
3. Choose **Download and build** for [incoai/splash](https://github.com/incoai/splash), import a trusted local ZIP or select an existing checkout. The build runs third-party code. The upstream revision tested here was `4250b8664936b2cfb21d556bea517c9dfe1961a8`. The panel defaults to **Tested revision**. Choose **Latest upstream** to track the default branch instead. A newer revision can change the Python inspection API. Keep the previous working build until a replacement passes a real load.
4. Keep **Use this version after verification** enabled or select the build later. For an existing build choose the top-level `splash` launcher beside `.venv` and `build`. The internal Metal executable alone cannot serve the API.
5. The selected build checks target headers and configurations in the standard shared library, normally `~/LIM/LLMs`. The engine can be installed with no models. If no supported targets appear, check the selected folder and the upstream family list. Add weights and choose **Service → Update catalog**. A file extension or a similar name alone does not establish compatibility.
6. Review **DFlash2** in Installation or Service. **Ready** here means the draft has been paired. **Draft required** means a supported target needs its companion. Stop any running engine and choose **Download DFlash2** for a family. Confirm the displayed Hugging Face repository. This downloads auxiliary files only. A draft can exceed 1 GB. There is no bulk download, background download on startup or implicit purchase of additional models.
7. Select **Start** and use the Local Inference Manager chat preset. The chat picker and provider synchronization include paired targets. Service and Models also show pending targets. LIM launches a loopback-only, authenticated server with a temporary key. It checks the returned model ID and rejects an unprotected API. The internal address is separate from the Harness gateway. Stopping Splash retains its files.

#### Draft matching and storage

The installed engine identifies the family and reports its draft repository, KV formats and context. Each model gets its own profile. One family can share a draft across several quantizations. For example, Qwen3.6-35B-A3B Q3, Q4 and MLX 4-bit used one compatible DFlash2 checkpoint in testing. Qwen3.5-9B was not accepted by the tested build. Always rescan after adding models or changing versions.

- Managed drafts live under `Engines/splash/Cache/hf/hub`. Splash resolves the family repository and records its revision. LIM rechecks the local draft after downloading. The launcher runs offline during inference.
- For manual use, place a complete checkpoint in a `DFlash2` subfolder of a model folder, including its original config, safetensors, any shard index and additional required tensors. LIM also checks a shared `LLMs/DFlash2` directory. Only use drafts from a trusted source for the intended family. Header validation cannot establish training provenance. Main weights stay in place.
- A missing draft blocks that target before LIM releases another engine. After an interrupted download retry from Service. For a stale library badge, refresh Model Library. If a custom checkout changes the inspection or serving interface, switch back to the tested revision.

#### Tuning a single chat

Open **Models → Advanced settings**. Changes apply when the model reloads. The default profile uses text-only serving, one simultaneous request, 8,192 context tokens subject to the model limit, thinking requested off where supported, and standard LIM continuation rules.

| Setting | Default | When to change it |
|---|---|---|
| Metal memory budget | Adaptive | A lower fixed budget can leave room for other applications. Too little can prevent startup. |
| Expert store | Adaptive for routed models | Auto can keep all experts resident or stream them as needed. A fixed GiB store limits flexibility. Leave space for the rest of the model and context. |
| KV storage | Native | Only the formats reported by this build for the family are offered. The tested 35B uses int8 by default. BF16 uses more memory. |
| DFlash2 verification | Auto | Auto estimates the verification work worth doing. All checks every eligible row. Neither guarantees higher throughput. |
| Persistent prefix cache | Automatic | Choose Automatic, Off or Custom for each model. Expert streaming from SSD is independent of this setting. |
| Custom quota | 1 GiB when selected | Choose 1–512 whole GiB when using Custom. Check the volume first. |

#### Recommended starting point for M4 Pro with 24 GiB

For Qwen3.6-35B-A3B UD-Q3_K_M, start with 8,192 context tokens, automatic response budget, thinking off, continuation on, one request, native KV (INT8 in the tested build), automatic DFlash2 verification and adaptive Metal and expert allocation. Keep sampling parameters unset initially. The model choice stays yours. Existing manual choices take precedence. **Reset** prepares defaults for the selected model. **Save** stages them for the next load. **Save and load** applies them now.

A fixed 10 GiB expert store, BF16 KV and a 4,096-token context did not improve the overall result in the short local trials. All sometimes produced faster bursts. The difference was too small to recommend it for every workload. Test your own documents before increasing context or changing precision.

#### Prefix reuse and storage

- **Automatic** checks the cache volume at startup. Its maximum per model is 1 GiB below 32 GiB of unified memory, 2 GiB from 32 GiB and 4 GiB from 64 GiB. It limits the quota to whole GiB above a 10 GiB free-space margin. Below 11 GiB free, or if capacity is unknown, it requests no persistent cache. This is a startup estimate, not a reservation. Multiple models can accumulate separate files.
- **Custom** uses your explicit quota. A legacy positive quota maps to Custom and an explicit zero maps to Off. An unset legacy quota follows Automatic. **Running quota** reports the launch setting. **Check cache size** shows a snapshot of logical file sizes and the next-start estimate for the saved profile. Actual SSD allocation can differ.
- Stop Splash, then choose **Clear cache** and confirm to remove only that model's saved prefixes under `Engines/splash/Cache/prefix/<model-id>`. Other engines, weights, drafts and chat history are preserved. Off alone leaves files in place. Treat cached state as private.
- A matching prefix can avoid repeated prefill. Different templates, tools or earlier messages can invalidate it. When Splash explicitly reports disk reuse, the panel shows restored prefix tokens for the last request. Chat history can survive a switch even without a cache hit.
- With persistence enabled, LIM waits up to 15 seconds for a graceful exit before escalating. It proceeds immediately on exit. A crash or forced stop can still lose recent checkpoints.
- The memory estimate adds known DFlash2 weight bytes to the target size. A warning above 72% of unified memory suggests a smaller available option where possible. File sizes are not resident memory measurements. A streamed MoE can fit even when all weights would not. Runtime state and context also need space. A failed memory check in chat offers recovery guidance without silently changing the model.


LIM refreshes Splash counters on dashboard entry and after a completed gateway request, without a periodic Splash status timer. The acceptance percentage is accepted proposals divided by drafted tokens. A dash means no valid denominator or unavailable data. **Refresh readings** in the loaded model profile requests a local status snapshot without sending another prompt. Accepted and drafted tokens are cumulative for the server run. Very short answers may show zero proposals. The peak and expert counters are engine reports. Expert read bytes are logical reads and can include data served by the filesystem cache. Missing readings appear as a dash.

### Strata

**Read the running model in Models or Performance.** The editable form is your next configuration. **Launch settings** describes the running profile, so an unsaved edit does not change it. **Desktop default** means LIM left that option to the prepared profile. **Reported by Strata** shows evidence from this run only. **Not reported** means the log supplied no matching evidence. Stopping or switching the model clears the active view.

| Control | How to interpret it |
|---|---|
| Prompt checkpoint limit | Single-chat requests a limit of one. The last logged prompt can still have zero checkpoints. A count of one alone does not establish reuse. |
| Inactive chat cache | An explicit off request and a confirmed shutdown are separate. Desktop may also disable this cache when memory is tight. The active prefix may still be reusable. |
| Shared expert slots | A Metal bypass takes precedence over a requested slot count. This setting does not control the Metal window. |
| Prefill chunk | The requested token count and the number of Metal kernel rows describe different things. |
| Free VRAM at load | A startup sample reported by Strata. Check Mac memory pressure separately for current system conditions. |

**Example for one conversation.** On a 24 GiB Mac under memory pressure, try a 4,096-token context, Single-chat cache on, Thinking and MTP off, Continue long answers on, and Auto for expert slots and prefill. Keep Balanced protection. This is a per-model starting point, not a universal preset. A smaller context leaves less room for history and output. If macOS still slows down, try smaller weights.

**Check actual reuse.** Send two turns without reloading. Open Performance. A last logged prompt with 439 input tokens, 406 reused and 33 processed reused about 92.5% of that prompt. This example comes from a previous run. A session-wide cache percentage can differ. The last logged prompt can lag the UI or represent only one call of a multi-call turn. LIM reads counters during existing inspections and stores no prompt text in this summary.

**Reading the indicators.** Active or confirmed means LIM has engine evidence. Requested means the setting was passed to the engine. Automatic leaves the choice to the engine. Unavailable means a specific control cannot be used or a selected backend explicitly bypassed it. Unreported data is not zero. Check **Performance** after a request for Flash Attention and KV precision where exposed. A reported precision takes precedence over a requested value.

**Metal memory.** Strata may map experts directly from GGUF while ignoring the shared expert cache. When the current engine explicitly reports that bypass, LIM hides the empty slot override and leaves existing overrides editable so you can clear them. Expert mapping alone does not establish how many slots are resident. Free memory at load is the engine's own startup reading, not current free Mac RAM. Kernel rows are not proof that the prefill value was applied. Memory pressure may prevent parking inactive conversations even while the active prefix remains usable.

**Optional single-chat cache.** Under **Models → Advanced settings**, turn on **Single-chat cache** and save. LIM asks Strata Control to verify the selected profile, checks the installed Metal component for both native options, then uses a private launch copy with `--prompt-cache 1` and `--conversation-cache-mib 0`. One prompt checkpoint is requested. Parking inactive chats is disabled. Switching chats or revisiting earlier prompts may require more processing. Neither chat history nor the Desktop model is edited. Disabled by default. If verification fails, leave it off and update the catalog. No memory savings or latency improvement are assumed from the flags alone.

**Per-model resources** · In the Metal profile, Auto keeps the values prepared by Desktop. In Advanced, **Expert cache** accepts a slot count from zero up to the prepared value. Slots are expert blobs, not MiB. **Prefill** requests a prompt chunk size from 128 to 8192 tokens in powers of two within the context. Smaller chunks may save temporary memory at the cost of more passes. Both controls appear only for matching native profile flags. Memory mapping follows Desktop. LIM edits a private launch copy, checks the current profile again before launch and leaves Desktop files intact. Reset overrides to Auto after switching to an incompatible profile. Requested values do not prove GPU residency or a speed increase.

Strata Desktop manages downloads, model preparation and Metal components. LIM runs the bundled control CLI in the background. The two applications use the same prepared weights. LIM creates a private launch profile for each run, so a change in LIM does not change the default in Desktop.

#### First connection

1. Install [Strata Desktop](https://github.com/Niko1221/Strata/releases) on Apple silicon. Use Desktop to download a supported **Metal** model and wait for preparation and component installation to finish. A loose GGUF in another library is insufficient. Verify that Desktop can load the model, then quit it with **⌘Q**. Closing a window may leave a session running.
2. Open **Strata → Manage → Installation**. LIM checks the application bundle in `/Applications` and `~/Applications`. If needed, select `Strata.app/Contents/Resources/control/bin/strata` manually. In Finder, use **Show Package Contents** to locate it. The launcher can work even if Terminal reports `command not found`. No global installation or shell changes are required.
3. In **Service**, select **Update catalog**. LIM asks the CLI for installed models and checks each local run profile and matching component. It lists prepared Metal profiles and reports missing components or unreadable profiles separately. After downloading, repairing or removing models in Desktop, quit it and refresh again. LIM checks the catalog again before loading.
4. Choose **Models**, select the model and press **Save and load**, or use **Start** with the saved selection. With deferred loading, only the gateway starts initially. The first chat request starts the Metal engine. A waiting status is expected until then.
5. In Harness choose **Local Inference Manager** and the Strata model. Use **Service** to check authentication, Metal and MTP. Use **Performance** to check response metrics after sending a message. **Stop** releases the managed process and its active conversation cache. Stop LIM's service before using Desktop again.

#### Strata model settings

| Control | Effect | Starting point |
|---|---|---|
| Context | A prepared `--max-context` limit can be adjusted at launch. Otherwise LIM budgets requests and the native allocation follows the profile. The reported engine limit can reduce the effective budget. | 8,192 tokens or the smaller declared limit. Shorten it under memory pressure. |
| Response limit and continuation | Bound each generation and allow guarded continuation of eligible text responses. | Leave the limit automatic and continuation enabled. Continuation consumes additional inference. |
| Thinking | Requests thinking on or off in the launch profile and the message template. The model determines actual support. | Off. Check reported reasoning after the first turn. |
| Single-chat cache | Request one prompt checkpoint and no parked chats on a verified component. | Off. |
| Expert cache | Request shared slots within the prepared range. Metal may bypass them. | Auto keeps the Desktop value. |
| Prefill | Set the prompt chunk size on supported native profiles. | Auto keeps the Desktop value. |
| Multi-token prediction (MTP) | Uses a compatible draft layer to propose tokens for verification. The toggle appears for profiles declaring a supported sidecar or native draft argument. | **Off for each new model**, even if Desktop normally enables it. Enabling one model does not change the others. |
| Temperature and Top P | Control sampling for that model. | Leave unset for the engine defaults. |
| Assistant | Applies the selected communication profile, tool filters and compaction strategy within the LIM preset. | Start with the smallest set of tools needed for the task. |

**Save** stores the profile. **Save and load** applies it. **Reset** restores initial controls for the selected model. Save to keep the reset. A missing draft file can prevent an MTP-enabled launch. Disable MTP and save or repair that model in Desktop. Turning off the draft layer does not necessarily disable other native optimizations such as prompt lookup. LIM leaves the expert mapping strategy, Flash Attention and KV precision to Strata.

#### Comparing MTP and reading the indicators

Load the saved model first, finish the active turn and choose **Performance → Compare MTP · Off / On**. Confirm only when it is safe to replace the warm cache. LIM reloads the same model with MTP off and then on. Each pass makes one warm-up request, three short requests and three code requests. Review the medians, answer checks, time to first text and memory pressure together. Draft verification needs additional memory and can make some workloads slower.

The comparison uses temporary overrides. It attempts to reload the saved profile after completion, cancellation or failure. That reload can take time. If the engine cannot confirm the draft layer, LIM withholds the comparison. If restoration fails, correct the reported problem and start the saved profile again. No result automatically changes the preference.

- **Requested** means the option was sent. **Active** requires a matching engine diagnostic. **Unavailable** indicates a reported problem. A missing diagnostic is inconclusive.
- **Metal confirmed** means LIM saw native Metal activity. Kernel preparation and expert mapping may take time. The loading card shows elapsed time and the latest phase. Startup times out after three minutes without observed progress or ten minutes total.
- **Inactive chat caching unavailable** concerns parked conversations. An active chat may still reuse a stable prefix. Check cached tokens on the next turn. Strata has no LIM-managed SSD conversation restore. Switching engines preserves chat history subject to context limits and compaction, but the new engine must process its own input.
- CPU and disk readings target the native child process when identifiable. Memory pressure and swap describe the whole Mac. They cannot be attributed entirely to Strata.

#### Service and recovery

LIM requests offline serving on loopback with one parallel slot. It generates a new service key in process memory, verifies the listener and model, and sends the credential only to the local backend. Harness uses the LIM gateway on port 8018. Do not copy the temporary key into Harness. The temporary launch profile and engine log are removed on normal shutdown. The original weights, Desktop profile and app preferences stay in their existing locations.

| Symptom | Action |
|---|---|
| No ready models | Finish preparation in Desktop and refresh. Check for an absent Metal component or a changed profile format. |
| Access denied while reading weights | Allow **DeepSeek Harness** to access the relevant folder in macOS **Privacy & Security → Files and Folders**. Restart Harness if macOS requires it. Access previously granted to another app is separate. |
| External session or port busy | Quit Desktop or stop its server from its owner. Check the service port in Installation. LIM does not take control of an unrelated listener. |
| Slow start or high pressure | Wait for the load to finish or for a protection warning. Close other large workloads, turn off MTP and reduce context before retrying. |
| A model changes after a Desktop update | Refresh the catalog and verify the component, model ID and saved profile before loading. |

### EXO

EXO is a separate distributed inference engine. Begin with a single coordinator that also computes. Confirm local model loading before adding nodes.

1. Open **EXO → Installation**. Check the requirements for your Mac. You need Apple Silicon, Xcode, Git, Python, [uv](https://docs.astral.sh/uv/), Node.js and npm. Even with ZIP, some dependencies require Git.
2. Use **Download and build** from a trusted repository. LIM uses the indicated version, by default HEAD. To replicate the tested version choose the commit [a60b956](https://github.com/exo-explore/exo/tree/a60b95698ca81737d367443674dd5563cbc9559b) of EXO 0.3.70. Use the same code and dependencies on each Mac. Future versions may change EXO's internal APIs. Alternatively, connect `.venv/bin/exo` of the ready version with its Python and `dashboard/build/index.html`.
3. The first managed download uses `LIM/Engines/exo/Sources`. Separate builds reside in `Builds`. The dashboard is prepared with `npm ci` and `npm run build`, then `uv sync --frozen --extra mlx --no-dev` prepares the environment. If Rust is missing, the plugin verifies the checksum of the official installer and prepares the private toolchain without changing the shell's PATH. In the standard structure `Tools` and `Cache` collect the private tools and build caches. Already available system programs remain prerequisites. Python environments contain absolute paths. Rebuild after a move if the environment is no longer valid.
4. Every Mac keeps its own `LIM/LLMs`. You can change this path for each version in **Installation**. Node data, including logs, are in `LIM/Engines/exo/Node/<cluster-name>`. LIM preferences remain in Harness. Do not include node, model, or cache data in a package to share.

Use the common model settings for request limits, sampling, reasoning and continuation on the submitting node. EXO manages model placement and distributed execution. The number of visible nodes can exceed the number assigned to a model.

**Dashboard and files.** Use **Open local dashboard** from the coordinator. **Start** can download and deploy a model. **Download models** lets you choose a target node without loading the model. Each node stores dashboard downloads in `LLMs/EXO/organization--model` when sharing is enabled. A usable model also needs the correct EXO card.

**Allow downloads from the dashboard and cluster** is active for new nodes. LIM preserves your saved preference. If the library is empty and the downloads are disabled, exit the cluster, enable them on the affected nodes, save and re-enter. After an update, restart the node from LIM and reload the page in the browser.

On the coordinator, LIM checks the status every three seconds even with a closed panel. LIM refreshes the local catalog when downloads finish and applies the profile once the model is ready. The link to Models follows the synchronization preferences. If you copy the files by hand, verify that EXO recognizes the folder and the model card. Choose **Update catalog** to refresh the list from EXO. If necessary, restart the node. Already associated chats keep their explicit choice. Stop the model from the dashboard before starting another one. Stopping the model releases memory and keeps its files on disk. Wait for active requests to finish first. Use the Harness chat to generate responses.

For **Couldn't start … {}**, check the target node's download permission, library path, free disk space, compatible model card and deployment status. Inspect the dashboard before retrying. An HTTP 409 can mean a saved deployment already exists. Follow [resume instructions](#exo-cluster) before creating another.

## External compute

### EXO versus llama.cpp RPC

Decide which system will own inference before connecting machines. These are separate protocols. A LIM Worker cannot join EXO. An EXO node does not become an RPC device by appearing on the same network.

| Decision | EXO in LIM | llama.cpp RPC in LIM |
|---|---|---|
| Best starting point | Multiple compatible Macs and an EXO-supported model | One Mac with a GGUF and one or more trusted contributors, including Linux or Windows |
| Who owns execution | EXO places the model across its cluster | The Mac's llama-server assigns layers to selected devices |
| Model files | Each participating node needs the assets required by EXO | Original GGUF stays on the coordinator. Optional tensor files can persist remotely. |
| Local contribution | Coordinator + compute, Coordinator only, Compute only | Coordinator + compute, Coordinator only, Worker only |
| Discovery | Cluster name and compatible EXO nodes | mDNS or private IPv4 followed by explicit pairing |
| Admission | Trusted network and compatible namespace | Compare a short code and pin identities. Each worker grants one lease at a time. |
| Distribution | EXO chooses valid placements | Automatic, Selected workers or Advanced relative weights |
| Monitoring | Connected computers, deployment and runner status, dashboard | Leases, device list, transfer counters and available process measurements |
| Leaving | Check running work before leaving the cluster | Stop the distributed model and release the lease before changing roles |
| Main risk | An incompatible node or missing assets can prevent placement | A slow link or slow device can dominate transfer and generation time |

**Capacity comes first.** A model that already fits and runs well locally may slow down over the network. A remote CPU contributes computation and RAM for its assigned layers. It does not extend the Mac's unified memory as a transparent pool. Even a coordinator-only host still needs resources for orchestration, network traffic and the local process.

### EXO cluster

- In **Service**, choose **Coordinator + compute** on one Mac to submit requests and help with the calculation. Alternatively use **Coordinator only** to run inference entirely on other nodes. This requires at least one compute node.
- On the Macs that contribute, choose **Compute only**. These nodes do not expose the local chat or dashboard. EXO's internal services remain within reach of the cluster nodes.
- Choose the same **Cluster name** and the same API port on all Macs. From 1 to 48 ASCII characters between letters, numbers, hyphens and underscores are allowed. Press **Save node**, then **Join cluster**. To change the name or role, exit the cluster first. The cluster name separates groups. It provides no authentication. Use only trusted private networks and devices authorized to process chat data.
- **Connected computers** includes this Mac. Check the dashboard for the actual placement. EXO normally uses UDP 52413 for discovery, TCP 52414 for transport and TCP 52415 for the service. Check macOS Local Network permission, firewalls, names and compatible builds.
- Connect Thunderbolt networking before joining if desired. Multiple interfaces can coexist. Cable presence and node count alone cannot identify the route used for each transfer.

Under **Service → Compatibility**, check the protocol and source revision. Use **Export build JSON** and compare it on another Mac under **Installation → Compare build JSON**. Resolve mismatches before starting a model. A matching build is useful evidence, not proof that every dependency or network path matches.

In the **Local Inference Manager** preset choose an available model from the local selector. LIM uses configured profiles, communication filters, compaction, and deferred loading. For new deployments, LIM asks EXO for a valid placement. It prefers more nodes and uses JACCL to break ties when available. The number of connected Macs may exceed the number of Macs used by the model. The automatic comparison of local engines excludes EXO.

LIM sends requests only through the elected coordinator while the cluster is stable. The gateway queues requests and forwards them one at a time. This rule applies to the reachable cluster managed by LIM. It is not a global block in the event of a network separation or independent external clients.

#### Resume EXO after a restart

With EXO stopped, open **Overview → EXO → Manage → Service → Startup model**. Choose a policy and press **Save node**. The same choice applies when joining from chat, Overview or Service. Compute-only nodes skip model selection.

| Startup model | On joining the cluster |
|---|---|
| **Ask every time** (default) | Join without requesting a load, even with one model or a saved deployment. From chat the model menu opens when available. From Overview or Service, return to chat to choose. A model already running on the cluster can remain resident. |
| **Resume last model** | On an idle, stable coordinator, reuse the single available running model or resume the single eligible saved deployment. Otherwise, when there is no deployment, try the previous selection or the only available model. Ambiguous choices wait for you. |
| **Preferred model** | Choose a model from the known catalog. If it is unavailable or conflicts with a saved deployment, LIM waits for manual selection. It never silently substitutes another model. |

If the catalog is empty, join once with Ask every time, check the downloads and leave before setting a preference. Changing the cluster name clears the saved preference and resets this setting to Ask every time. If the coordinator is still being elected, wait for a stable cluster. If a model is missing from Harness, check **Service → Harness connection** and synchronize the catalog.

**Deferred loading** controls when a selected model loads. With it enabled, send the first message to trigger loading or resumption. Selecting another model can release the previous deployment immediately, even when loading the new model is deferred.

LIM does not automatically retry manual pauses, crash loops, failed startups or ambiguous deployments. Inspect these in the EXO dashboard. A dashboard resume also updates the panel. If the chat still shows **Choose model**, select the loaded model to bind it to that chat.

**Waiting** means EXO is preparing placement or needs a device, model files or more memory. Read the message in **Service**. For repeated failures, an expired wait or ambiguous deployments, open the local dashboard and review the existing configuration. LIM never automatically removes another deployment to resolve a conflict. Resuming a saved deployment does not transfer ownership to LIM.

**Switching models in EXO**

A deployment is EXO's saved instruction for running a model on specific resources. Replacing it leaves weights, model cards, profiles and chat history intact. A replacement can discard the old placement and its in-memory cache. If the new load fails, select the previous model again.

| Situation | What happens |
|---|---|
| One idle Mac, Coordinator + compute, known local launch | Pick another model to switch directly. A saved launch marked Restored can be replaced without loading it first. |
| Another node is present or a download is reported on this Mac | Review the affected nodes or downloads before approving an eligible switch. Cancel keeps the launch. Approval expires after 30 seconds and is specific to the current placement and target. |
| A request or background task is active, including a transfer counted as active by EXO | Wait for it to finish before retrying. LIM will not interrupt an active request to switch models. |
| Unknown ownership, multiple deployments, manual pause, failed startup or unstable cluster | Review the cluster in the EXO dashboard. LIM does not force the replacement. |
| A preferred model conflicts with the saved launch | The node joins and waits for your selection. Automatic startup cannot discard the saved launch. |

**Example.** If Llama is saved and you select Qwen from the chat picker on a single idle Mac, LIM releases the saved Llama deployment and requests Qwen. With deferred loading, that request waits for the first message. You can select Llama again using the same files.

**Progress in chat and Overview**

- **Joining cluster** connects this Mac to the cluster.
- **Loading model** starts a new placement, including the first load of a preferred model.
- **Restoring model** resumes the matching deployment saved by EXO.
- **Switching model** replaces a different launch.
- **Loaded** indicates a ready instance. The Model Library's **Ready** label records a previous successful load and can remain visible after shutdown.

**Checks during startup.** LIM uses the last election snapshot to query the catalog and checks the coordinator again before activation. Only the informational count of devices on other EXO versions can lag by up to ten seconds. Immediately before a model switch the local bridge rechecks activity, membership, placement, downloads and deployment identity. If the state changes, refresh the picker and retry. No inference request is needed for these checks.

#### Restarting EXO from a chat

Use the gear in an idle EXO chat to open Overview or EXO Service. When you start the node with a preferred or resumed model, LIM updates that chat after the startup target is confirmed and available to Harness. With deferred loading, that target is queued for the first message. **Back to chat** refreshes the selector. This prevents a previous chat selection from replacing the startup model on the first send.

The standalone plugin page has no originating conversation. It leaves chat selections alone. Other chats, other engines, paused selections, compute-only nodes and **Ask every time** keep their existing behavior. The Harness global default is unchanged.

#### EXO shutdown and saved launches

Stopping EXO from Overview, leaving from Service and switching to another engine all use the same shutdown check. If leaving could interrupt another node or LIM cannot verify activity, review the warning. Choose **Cancel** to stay connected. A restored launch that LIM only resumed remains under EXO's control. LIM does not remove it on exit. Compute-only nodes and external launches have no managed removal to verify.

1. For a managed launch on a stable, idle coordinator, LIM requests removal and checks the live instance and deployment lists. A conflict (HTTP 409) stops a manual shutdown attempt. Check current activity and retry when safe.
2. After removal, LIM reads the running node's own `deployments.json` in the active cluster directory. The standard location is `LIM/Engines/exo/Node/<cluster>/deployments.json`. In EXO's version 1 file format the launch ID must be absent from `deployments` and have its own entry under `removed`. An empty list by itself cannot confirm a save.
3. If already recorded, shutdown proceeds immediately. Otherwise **Checking saved state** appears during the stop. LIM reopens the file about every 100 ms for up to three seconds, ending the check as soon as the record appears. This limit applies to the disk check. Server release and process shutdown have separate timeouts. New work during the wait can require a fresh exit decision.
4. If the file cannot be verified or a non-conflict release error occurs, LIM reports the issue and continues normal process shutdown. Look for the last shutdown warning in Overview, EXO Service or the chat engine menu. During application exit, check the host log. The previous launch may return at the next join. Check the EXO dashboard before starting another instance. For repeated failures, check free space, folder permissions and EXO version compatibility.

After a confirmed removal on a single local coordinator, a runner can briefly report one remaining task while it shuts down. When this is the only activity, LIM rechecks at 100 ms intervals for up to 1.6 seconds plus status request time. It continues automatically only when the activity clears. Open requests, transfers, other nodes or uncertain status do not qualify for this grace period. A late warning can appear after model release. In that case **Cancel** keeps the node connected but does not reload the model.

The check is read-only. LIM does not rewrite the EXO registry, delete weights or change model cards. It also checks a pending removal if you switch with deferred loading and stop before sending a message. The check runs only at shutdown, with no new polling during inference or idle time. It verifies the local file, not replication across every node or protection against a sudden power loss.

### RPC coordinator

> **Test release.** The [upstream RPC project](https://github.com/ggml-org/llama.cpp/tree/master/tools/rpc) is experimental and carries a security warning. Only use machines and users you trust on a private, non-sensitive network. A paired coordinator can make substantial demands on a worker. Workers process model tensors and intermediate data. Treat every participating host as trusted with your workload. Never forward ports to the Internet or expose a raw RPC listener on the LAN.

1. On an Apple silicon Mac, install `local-inference-manager-6.1.3.tgz` directly from Harness Plugins. Leave only one LIM version active. Select the **Local Inference Manager** preset for local chat.
2. If the selected build already reports the expected RPC protocol, skip to step 4. Otherwise stop llama.cpp. Open **Manage → Installation → + Add version**. Choose preparation from sources and select your existing llama.cpp source folder, typically `~/LIM/Engines/llama.cpp/Sources`. Keep your GGUF library, normally `~/LIM/LLMs`. Select **Prepare from sources**. The build directory must be outside the model library.
3. Select the resulting build. **Manage → Cluster** should report the protocol, for example **RPC 12.0.0**. Verify local chat with RPC off before retiring an older build. LIM never requires a second build to toggle RPC. Removing a saved entry and deleting a build folder are separate operations. Keep Sources, LLMs and any active build.
4. Stop the engine before changing roles. Enable **Enable RPC**, choose **Coordinator + compute** and **Automatic**, then **Save settings**. Pair before starting the model. For the initial test keep GPU layers on Auto, use a small context and choose a GGUF you already know works.
5. Keep the model on the coordinator. The worker does not need Harness, a model download or access to the coordinator's filesystem. No additional Harness provider is required for RPC.

The build uses CMake Release with native CPU, Metal, Accelerate and `GGML_RPC=ON`. The two targets are `llama-server` and `ggml-rpc-server`. The build reads the RPC protocol from `ggml/include/ggml-rpc.h` and writes `lim-rpc-version` beside the executables. Keep those files and linked libraries together. The managed TCP path disables RDMA. Older local-only builds remain usable with RPC off. A custom build missing the marker should be rebuilt from its matching source in LIM.

| Role | Model owner | What runs on this Mac |
| --- | --- | --- |
| Coordinator + compute | This Mac | Harness, llama-server and local Metal participate alongside the selected remote devices. |
| Coordinator only | This Mac | Only remote devices are listed for layer offload. Local CPU, RAM, input processing, unsupported operations and model mapping can still be needed. |
| Worker only | Another coordinator | This Mac offers RPC devices. Stop other engines first. No chat model is served locally in this role. |

**Example topology.** Mac A runs Harness and LIM as **Coordinator + compute**. Mac B uses LIM as **Worker only**. Linux C runs the standalone Worker. Pair B and C to A separately. Start a known small GGUF with A and B first. Stop, add C and reload. Check each contributor individually. For local-only operation stop llama.cpp, disable RPC and save. No recompilation is needed with a compatible build.

### Connect two Macs with Harness and LIM

Both Macs can use the worker built into LIM. **Neither Mac needs the standalone LIM Worker app.** Only Mac A needs the original GGUF files.

| Computer | Role in this example | What you do there |
|---|---|---|
| Mac A | **Coordinator + compute** | Choose the model, send messages in Harness and contribute local Metal compute. |
| Mac B | **Worker only** | Offer hardware to one paired coordinator and approve the connection. |

#### Before you start on both Macs

1. Connect both Macs to the same trusted private network. Allow local network access if macOS asks. Leave Harness open on both computers.
2. Install and enable LIM 6.1.3 on each Mac. Finish any active work and stop llama.cpp before changing roles. Stop any other managed engine on Mac B. Leave the standalone Worker closed.
3. On both Macs open **Local Inference Manager → llama.cpp → Manage → Cluster**. Check the RPC protocol badge. The versions must match. Prefer builds from the same llama.cpp revision. If either Mac shows **Rebuild required**, follow [RPC coordinator setup](#rpc-coordinator) to prepare and select a compatible build on that Mac.

#### Mac B — offer resources

1. Turn on **Enable RPC**.
2. Under **This Mac**, select **Worker only**.
3. Leave **Device IDs · optional** blank for automatic device selection. Check the offered devices after starting.
4. Optionally enable **Cache large weights on this Mac** to retain eligible tensors between loads. Leave it off for a first test if you prefer to avoid persistent copies. Review [disk use and cleanup](#reusing-remote-weights).
5. Click **Save settings** if shown. Sharing controls appear after you save.
6. Click **Start sharing**. Check for **Sharing resources**, the private IPv4 address and the offered device IDs.
7. Click **Allow pairing · 2 min** when Mac A is ready to discover the worker. If the window closes, open it again.

#### Mac A — discover and pair

1. Turn on **Enable RPC**.
2. Under **This Mac**, select **Coordinator + compute**.
3. Under **Distribution**, select **Automatic · all ready workers**. If you already trust other workers and want to test Mac B alone, use **Selected workers** instead and select Mac B after pairing.
4. Click **Save settings** if shown. Keep llama.cpp stopped during pairing.
5. Under **Trusted workers**, click **Discover**. Find Mac B by name and address and click **Pair**. If discovery fails, enter the private IPv4 address shown on Mac B without a port or URL and click **Pair by IP**.
6. Compare all three groups of the code on both screens. If any group differs, click **Cancel** on both. The pending request expires after 90 seconds.
7. When the codes match, click **Approve** on Mac B, then **Confirm match** on Mac A.
8. On Mac A, click **Refresh status** and verify Mac B's name, protocol, device list and **Ready** status. If using manual selection, check **Use worker** for Mac B, choose its devices and save.

#### Verify the first distributed request

1. On Mac A choose a small GGUF that already works locally. Leave GPU layers on Auto. Open **Service** and click **Start**. With **Deferred loading** enabled, the first message triggers loading.
2. In the **Local Inference Manager** preset on Mac A, select the llama.cpp model and ask for a short response.
3. On Mac B look for **In use by** followed by Mac A's name. On Mac A check **In use** beside Mac B and watch **Sent** during the first load. **Ready** alone means the worker is available. The assignment and live transfer counters give stronger evidence that it is participating. See [distribution and telemetry](#distribution-and-telemetry).
4. Stop llama.cpp on Mac A. Refresh the status and confirm that Mac B returns to **Ready** while sharing remains enabled. To stop offering resources, click **Stop sharing** on Mac B after the assignment ends.

**Next time**, start sharing on Mac B if necessary, refresh status on Mac A and start the model. The saved pairing survives restarts. To run locally again, stop llama.cpp on Mac A, turn off **Enable RPC** and save. To revoke trust, stop the assignment and use **Forget** on both Macs. See [RPC troubleshooting](#rpc-troubleshooting) if the worker remains offline or busy.

### Linux Worker

[Debian installation](#debian-and-compatible-ubuntu-or-mint-systems) · [APT messages](#understanding-apt-output) · [Remove or upgrade](#launch-upgrade-and-remove) · [AppImage](#portable-appimage) · [Pair with the Mac](#pairing)

Use a graphical **x86-64** Linux system. Check with `uname -m`. The Debian package targets Debian 12 or systems with compatible libraries, including glibc 2.36 or newer and WebKitGTK 4.1. ARM Linux, older glibc systems and headless-only deployments are outside this build.

#### Debian and compatible Ubuntu or Mint systems

Use **one** packaging method. Quit the old Worker from its tray or window before an upgrade. Installing the newer Debian package over the same package name normally preserves the account's pairing data. If moving from AppImage, stop the portable copy and disable its login launch first.

In the Linux terminal, check the architecture and locate the package. Replace `~/Desktop` with the real folder if it is in Downloads or your desktop has a localized name. Press **Enter** after each line. Continue only after a successful command.

```bash
uname -m
dpkg --print-architecture
ls -lh ~/Desktop/LIM-Worker-1.0.2-linux-amd64.deb
```

Expect `x86_64` and `amd64` respectively. The two labels refer to the same target. Use a package from a trusted source.

**Staging a package from a private Desktop.** Use the following fixed temporary name only if it is unused or a staging file you control. The first command can replace an existing destination. For a shared machine, use the unique-directory alternative below.

```bash
sudo install -m 644 ~/Desktop/LIM-Worker-1.0.2-linux-amd64.deb /var/tmp/lim-worker.deb
sudo apt install /var/tmp/lim-worker.deb
```

| Part | Meaning |
|---|---|
| `sudo` | Run this command with administrator privileges. Type your login password if asked and press Enter. The terminal may show no characters. |
| `install` in the first line | A file-copy utility. It creates a staging copy and leaves the original package on the Desktop. |
| `-m 644` | Give the owner read and write access and the group and others read access. The archive needs no execute bit. This applies only to the copy. |
| `~/Desktop/…` | Source archive. The shell expands the tilde to your home directory before sudo runs. |
| `/var/tmp/lim-worker.deb` | Short, accessible path for the staging copy. APT can read it without traversing your private home directory. |
| `apt install` | Install or upgrade the local package, check dependencies and register the program with the package manager. Review the proposed changes before confirming. |

**Verify the installation** and remove only the staging copy after success.

```bash
dpkg-query -W -f='${Status} ${Version}\n' lim-worker
sudo rm /var/tmp/lim-worker.deb
```

Expected output is `install ok installed 1.0.2`. Removing the staging file leaves the installed program and the original Desktop archive intact.

**Alternative with a unique staging directory.** Run in the same terminal. Use this instead of the two fixed-path commands and their cleanup. Stop if creating the directory fails.

```bash
(
set -e
stage=$(mktemp -d /var/tmp/lim-worker.XXXXXXXX)
chmod 711 "$stage"
sudo install -m 644 ~/Desktop/LIM-Worker-1.0.2-linux-amd64.deb "$stage/lim-worker.deb"
sudo apt install "$stage/lim-worker.deb"
dpkg-query -W -f='${Status} ${Version}\n' lim-worker
sudo rm "$stage/lim-worker.deb"
rmdir "$stage"
)
```

The parentheses run these commands in a subshell. With `set -e`, a failed step stops the sequence without closing your terminal. Mode 711 lets APT traverse the temporary directory by name without listing it. It leaves the permissions of your personal folders unchanged.

**Direct installation** also works when APT can access the original path. Choose one command. The second assumes the terminal is already in the folder containing the package.

```bash
sudo apt install ~/Desktop/LIM-Worker-1.0.2-linux-amd64.deb
```

```bash
sudo apt install ./LIM-Worker-1.0.2-linux-amd64.deb
```

#### Understanding APT output

- **Selecting 'lim-worker' instead of …** means APT read the internal package name from the archive. Use `lim-worker` for queries and removal.
- **Need to get 0 B** can be normal for a local file if dependencies are already present. The 1.0.2 archive is about 42.6 MB compressed. Its declared installed size is 139,596 KiB, about 136 MiB before additional dependencies. The older 1.0.0 package lacked that size field, so the earlier 0 B disk estimate was misleading.
- **Setting up lim-worker** and desktop menu triggers are normal installation steps. Use the query above to confirm the final status.
- **N: Download is performed unsandboxed as root … couldn't be accessed by user '_apt' … Permission denied** means APT's restricted account could not read the file or traverse a parent directory. APT fell back to elevated access. This notice alone does not establish installation failure. Check the installed version before retrying. Use the staged path next time. Leave the permissions of your home directory intact.
- If APT reports an actual dependency error, read the missing package names and check your distribution's repositories and library versions. An AppImage still requires compatible system libraries.

#### Launch, upgrade and remove

Open **LIM Worker** from the application menu. The included CPU runtime works without a GPU SDK. No Docker, Node, Rust, Git or separate llama.cpp installation is needed for normal use. Package dependencies may require an Internet connection. The optional `pciutils` package helps identify graphics hardware. If the desktop does not show tray icons, use **Quit Worker** in the window before closing it.

To launch from a terminal as your regular desktop user, run

```bash
lim-worker
```

To remove the Debian installation, stop sharing, quit the application and run

```bash
sudo apt remove lim-worker
```

Keep `~/.lim-worker` to retain the local identity, pairing and settings. Clear any unwanted tensor cache from the Worker before removal. Removing the application does not revoke a trusted identity on the coordinator. Use **Forget** on both machines when retiring a worker.

#### Portable AppImage

**Portable alternative** — The x86-64 AppImage still needs compatible host GTK, WebKitGTK 4.1, Ayatana AppIndicator and FUSE support. Use the .deb where available. Do not enable login launch from a temporary mount. To try the AppImage from its folder, run each line and press Enter.

```bash
chmod +x LIM-Worker-1.0.2-linux-x86_64.AppImage
./LIM-Worker-1.0.2-linux-x86_64.AppImage
```

The first line grants your account permission to execute this file. The second launches the program directly. For subsequent launches use the second line or open the executable from the file manager. Keep it in a stable location if enabling startup at login. To remove it, disable automatic launch, quit and remove the AppImage file. APT does not manage this copy.

### Other workers

For a Mac with Harness, follow [Connect two Macs with Harness and LIM](#connect-two-macs-with-harness-and-lim).

**Mac without Harness.** Use `LIM-Worker-1.0.2-mac-arm64.dmg`. Copy LIM Worker into Applications before running it. The standalone Mac app has a local ad hoc signature and is not notarized. macOS may require approval in Privacy & Security. Only approve a verified copy. Avoid running two worker instances on the same host.

Run `LIM-Worker-1.0.2-windows-x64.exe` on 64-bit Windows 10 or 11. The installer targets the current user. The desktop application uses the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). Install the Evergreen x64 runtime if absent. The loader DLL is included. This installer is unsigned and has not been run on a Windows machine. Verify its origin before opening it. Launch **LIM Worker** from Start. Allow private network access only. Do not allow public networks. To uninstall, quit and use Installed apps.

### Pairing

1. On the worker choose **Start sharing**. Verify **Ready**, the CPU or accelerator IDs and the private IPv4 address. This starts the service. It does not authorize an unknown coordinator.
2. Choose **Allow pairing**. The window lasts two minutes. In LIM on the Mac choose **llama.cpp → Cluster → Discover**, then **Pair** for the right device. Alternatively enter its private IPv4 address and click **Pair by IP**. Do not enter a URL or port.
3. Compare all three groups of the code on the two screens. If they differ, cancel on both. When they match, approve on the worker, then choose **Confirm match** on the Mac. Finish promptly. The pending connection has a 90-second deadline. Device names are labels and are not proof of identity.
4. Choose **Refresh status**. Look for the expected name, protocol, devices and **Ready**. Open **Service** and press **Start**. Deferred loading can postpone assignment until the first request. The worker should show **In use** and the coordinator's name. In a new LIM chat, ask for a short response, then ask a follow-up that references it.
5. Stop llama.cpp. Check that the worker returns to **Ready**. Start again without pairing. To revoke access, stop inference, choose **Forget** on the worker and remove the matching record on the coordinator. To return to local operation, stop the engine, disable RPC and save.

**Everyday use** — Trusted identities persist across restarts. On the standalone app, **Open at login** and **Start sharing when opened** are independent and off by default. Closing the window hides it in the tray. Use **Quit Worker** to shut it down. If an assigned worker is needed for another task, stop the model on the coordinator first. An explicit forced disconnect interrupts the computation. A Mac acting as a worker must leave a busy assignment before switching engines. The original conversation remains in Harness.

#### Network and trust boundaries

- Discovery uses the local mDNS service `_limworker._tcp` over UDP 5353. The worker listens for authenticated TLS traffic on TCP 50491. Only private, loopback and link-local IPv4 addresses are accepted. Allow inbound connections only from trusted coordinators. Raw llama.cpp RPC binds to a dynamic loopback port. A local user on the same host may be able to access loopback processes. Avoid multi-user machines you do not trust.
- Pairing uses TLS 1.3, a connection-specific comparison code and locally pinned certificate fingerprints. Discovery alone cannot grant access. Identity files are stored under `~/.lim-worker` for the standalone app and `lim-rpc` beside LIM's settings for the plugin. Never publish or copy these private files with an installer. Re-pair if an identity is lost. No remote shell or shared directory is required.
- Each worker grants one lease at a time. Two coordinators can use separate workers but cannot reserve the same worker simultaneously. Keepalives run every six seconds during an assignment. A silent control channel times out after about 25 seconds. A clean disconnect normally releases sooner.
- Network or runtime failure ends that distributed session. LIM closes the remaining links, leaves chat history in Harness and does not replay a request or tool operation. Check partial output before retrying. Reconnect and restart, or disable RPC and select a locally feasible model. Reconnection means reusing trust at the next start. There is no live migration of a running generation.
- Ethernet, Wi-Fi and Thunderbolt networking can carry ordinary IP connections. Routing belongs to the OS. This implementation uses TCP through TLS. It does not guarantee a particular cable, RDMA or bandwidth.

### Distribution and telemetry

[Automatic planning](#how-automatic-plans-a-load) · [Live indicators](#watching-a-distributed-load) · [Weight cache](#reusing-remote-weights) · [Troubleshooting](#rpc-troubleshooting)

**Select resources at both ends.** A worker decides what to offer. The coordinator chooses which offered devices to use. Pairing grants trust. Starting the model makes an assignment. The following settings apply to the next load.

| Control | Behavior |
| --- | --- |
| Automatic | Checks trusted endpoints at model startup. Uses compatible, available workers and their offered devices. If none are available, switch RPC off for local inference. |
| Selected workers | Check the workers and individual device IDs to use. The coordinator can narrow the offer. It cannot enable additional hardware remotely. |
| Advanced | Same selection plus positive relative layer weights. Enter weights in worker selection order, then device order within each worker, then local Metal if enabled. For one remote CPU and local Metal, `1,4` requests a smaller remote share. This is a relative split, not a byte limit. |
| Devices to offer | Auto lets the runtime expose accelerators or fall back to CPU. Explicit IDs can include `CPU`, `MTL0`, `CUDA0`, `Vulkan0`, or a comma-separated selection such as `CUDA0,CPU` if supported. IDs must match the runtime exactly. |
| Memory | System RAM, reported device memory and startup free memory are shown separately. Shared memory can appear on multiple devices. Never add those figures blindly. Leave room for the OS, model mapping, KV cache and networking. |

The standalone Linux and Windows packages include a CPU backend. The Mac app includes Metal and CPU. The hardware summary may detect a GPU the current runtime cannot use. **Build a hardware runtime** is optional. It uses bundled GGML sources from the same source tree as the CPU build. It requires tar, CMake, a C++17 toolchain and the matching SDK. CUDA is intended for compatible NVIDIA hardware, Vulkan requires a supported driver and SDK, HIP requires a compatible ROCm setup and Metal needs Apple development tools. Hardware and compiler support vary. No driver is installed or downloaded automatically. On macOS, ensure CMake is visible in the application's PATH. Stop sharing first. A successful build selects the new executable, while an unsuccessful build reports its log. A trusted executable can also be selected by absolute path in **Devices & startup**. Clear that path and save to return to the bundled runtime. Only run executables you trust.

**CPU + RAM** — CPU workers hold assigned tensors in system memory and compute locally. GPU workers normally use device memory. Enabling CPU alongside a GPU can increase available capacity, while adding synchronization and transfer costs. On Apple silicon both share one memory pool. For speed, start with the GPU alone if it fits. Compare with local-only operation using the same model and context. More computers can slow down small workloads. Hardware capacities are advisory. This version does not enforce per-worker RAM quotas.

**Distribution and cache** — The coordinator sends the chosen RPC endpoints and device list to llama.cpp, with layer splitting. Up to eight offered devices per worker and sixteen selected devices overall are permitted. LIM keeps chat filtering, continuation, tool controls, thinking preferences and local compaction on the coordinator. Hardware support still determines usable KV formats and Flash Attention. Persistent llama.cpp conversation cache keys include the ordered worker identities, devices, role, split and protocol in addition to the model and local profile. Changing topology can require fresh prefill. Worker tensor disk caching is optional and off by default. A stored chat and a reusable KV state are different resources.

#### How Automatic plans a load

At each launch Automatic checks the selected protocol, worker availability and reported devices. With Worker 1.0.2 it uploads three 512 KiB samples per lease over the authenticated control channel. The median of the three rates reduces the effect of an outlier. It is not a continuous bandwidth test. Manual selection and Advanced skip this probe.

Automatic uses relative weights for layer splitting. A CPU score reflects the reported logical processor count. Accelerators receive a higher starting score. The score is adjusted for link speed, high CPU load when known, and memory headroom. It is a heuristic, not a measured compute benchmark. RAM is counted once per host and shared across its offered devices. The planner leaves the larger of 1 GiB or 15% of system RAM as a reserve on the worker, and normally budgets up to 70% of the Mac’s physical memory for local weights. When a GGUF exceeds that local budget, it increases remote allocation if sufficient capacity is reported. The file size includes recognized multi-part GGUF shards. KV cache, runtime buffers, other applications and indivisible layers can still cause out-of-memory errors.

The split is computed once per load. It stays fixed during inference. Changing it can invalidate prefix cache reuse. Automatic stops if a worker cannot report available memory or if the estimated budget is insufficient. **Selected workers** delegates weight selection to llama.cpp, whose CPU backend can overstate free RAM. **Advanced** respects your exact relative weights. For one CPU worker and local Metal, `1,20` means about 4.8% remote by weight before layer rounding. It does not mean one CPU core or exactly one layer. The same ratio can leave too much on the Mac for a large model.

#### Watching a distributed load

**Launch and reconnect.** Distributed start, restart and supported model changes initiated in the LIM interface now return an operation ID. The panel checks completion through short requests. A transient failure during status polling retries the status read only. The original command is never automatically repeated. Reopening the panel reads live engine state. If the original launch acknowledgement was lost, check **Service** before trying again. Harness and the chat can still impose their own time limits.

**Transfer progress.** The count follows current RPC connections during loading. For a supported single-file GGUF with explicit or automatic weights, the coordinator reads up to 32 MiB of metadata and sums the expected remote layers using the configured GPU layer count. Percentage and ETA estimate weight traffic. The indicator stays below 100% until readiness is confirmed. Unknown layouts, split files, unspecified weights and already populated caches use an indeterminate bar and live counters. During an active distributed transfer, **Cancel load** in the dashboard stops that attempt and releases the RPC connections. Pairings and saved settings are kept. A delayed click cannot stop a later load or an ongoing response. This control is absent in chat, in local-only llama.cpp and on the other seven engines. It disappears when the transfer ends or its status is stale. Settings saved before the launch remain saved.

- **Sent / Received** track RPC payload bytes in each direction since this assignment began, including weights, requests and intermediate results. They exclude TLS framing, pairing, the link sample and heartbeat packets. The rate is a recent average. When idle the next sample returns to zero.
- **Transfer left** is an estimate based on the expected remote layer sizes and the observed upload rate. It appears after enough data has moved. It can disappear before the model is ready because tensor sizes vary and initialization also takes time. No estimate is displayed for an unknown split or a stalled upload.
- **Host CPU and RAM** describe the whole worker. Linux reads MemAvailable from /proc/meminfo. RAM used is total minus available. Windows reports available physical memory. On macOS available memory is estimated from free and inactive pages. These are host estimates, not guaranteed allocations or GPU memory counters.
- **RPC process** on Linux shows resident memory (RSS) and CPU as a share of the entire machine using /proc. It excludes other processes. Samples ride on the six-second lease heartbeat. A first sample, a very short turn or unavailable counters may show a dash or a low average. Stale telemetry disappears after 16 seconds. Device VRAM figures can be startup snapshots.
- **Timeouts** apply only to distributed llama.cpp startup. Each additional 64 KiB of outbound payload renews a three-minute inactivity window. Control packets cannot extend it. An absolute two-hour cap protects against indefinite loads. A broken connection ends the lease. No failed request is resubmitted. Local-only llama.cpp and the six other engines retain their original startup logic.

**How to tell whether a Linux worker helped.** Check the selected device and **In use** lease first. Observe outbound model traffic during a cold load, then look for RPC process RSS and activity during generation. Ask for a response long enough to span multiple telemetry samples. A discovery result shows reachability. A lease shows reservation. Transfers, process memory and compute activity together give stronger evidence of participation. The panel cannot attribute every CPU cycle or report exact per-token work from these counters alone.

#### Reusing remote weights

The setting starts off. Enable it only on a trusted contributor with space for potentially large files.

**Optional persistent weights.** On the computer contributing resources, stop sharing, scroll to **Weight cache**, enable **Keep large model tensors on this computer**, then choose **Save cache setting** and **Start sharing**. On a second Mac using the plugin, select **Worker only** in Cluster and enable **Cache large weights on this Mac** before saving. The coordinator cannot change a remote computer's storage policy.

- This enables the native RPC server's `--cache` flag. The bundled build caches eligible weight transfers larger than 10 MiB. The first load populates the cache. Subsequent loads can reuse matching tensors, including after a service restart. Hashing and disk reads still cost time. Different splits, models, builds and quantizations can reduce reuse.
- Files are local to the Worker under `~/.lim-worker/tensor-cache/rpc` or under the integrated Mac worker's `lim-rpc/tensor-cache/rpc` in the Harness configuration directory. The native cache stores model data on disk. Use trusted machines and comply with the model's redistribution terms. Treat the files as sensitive. The tensor cache is independent of KV history, chat compaction and other engines.
- The Worker checks for at least 2 GiB free before enabling the cache. This is a startup guard only. There is no automatic eviction or size cap. Allow space for the remote share of every model. Stop sharing and choose **Clear cache** to remove cached tensors. Disabling the feature leaves existing files intact. After a disk-full event or interrupted write, clear the cache before retrying. Original GGUF files stay on the Mac.
- **Weight cache · populated** means files were found. It does not certify a hit for the current model. Compare **Sent** after two loads with the same device order and split. If a custom RPC build does not support the option, disable caching and restart sharing.

#### Moving from a 9B to a 35B GGUF

Put the GGUF (all shards together if split) under the coordinator’s LIM/LLMs directory. Keep an existing smaller model for comparison. Start with a modest context and one available worker. A larger model may benefit from the extra capacity even when generation is slower. A few GiB of weights can take many minutes over Wi-Fi. A wired LAN can help. If memory is insufficient, close unused applications, lower the context or choose a smaller quantization. Avoid relying on automatic allocation as an out-of-memory guarantee.

Try **Automatic** first and record which devices were selected. If a smaller test used an Advanced split such as `1,20`, return to Automatic before changing size. A larger MoE file can require substantial additional capacity even with few active experts per token. For a meaningful second-load check, keep the same build, file, device order, context and split.

## Recovery

### Mac pressure and ports

Open **Overview → Mac resources and engine ports → Check Mac**. Repeat within five minutes to see the swap change. This reads macOS pressure and swap and checks configured loopback ports for inactive engines. A busy port may belong to another application. No unknown process is terminated. Free ports do not prove that every process exited. The check is on demand. A recent high-pressure or critical reading, or swap growth of at least 256 MiB, prompts for confirmation on Overview Start or Retry for one minute. Refresh before deciding. Other entry points do not require this check.

The per-engine planning figure uses the active or selected model, falling back to the first catalog item. It shows a full-residency scenario based on known weight sizes plus explicit oMLX hot cache or the persistent llama.cpp prompt cache allowance when applicable. It excludes runtime overhead, extra KV allocations, fragmentation and unrelated applications. File sizes can be incomplete for split weights. A Mac can use less RAM through mapping or streaming. Unknown or distributed allocations remain unavailable. Review **Manage → Models → Communication by model** for individual advice. No setting changes automatically.

### A turn stalls or a switch fails

- **Slow response.** After two minutes without observed progress the panel shows a warning. A long prompt or slow load can cause this. The indicator uses existing Colibrì progress or gateway stream events. It does not impose a deadline. Use Stop in chat if necessary and inspect partial output, files and tool effects before sending again.
- **Unexpected process exit.** LIM clears stale readiness and pending model state for managed child processes. Check Service and retry the engine. Colibrì retains its separate recovery preference. A stopped EXO node must explicitly join again.
- **Failed engine switch.** If the old model was loaded, shutdown completed and no engine remains active, Overview can offer **Restore** for five minutes. The button restores the former service and model once under current settings. It does not send a prompt or silently change chat ownership. Select the model in chat to continue. EXO membership, an unloaded model and a still-running replacement are excluded. If no button appears, check Service and select the intended engine manually.
- **Duplicate protection.** The gateways reject repeated delivery of the same numbered LIM request within the current binding (up to 128 IDs for five minutes). A deliberate new submission receives a new ID. This is not a guarantee of exactly-once tool execution after a restart. Existing generation continuation rules remain separate from service recovery.
- **Export diagnostics.** In **Mac resources and engine ports**, choose **Export diagnostics** to write a private JSON file in Downloads. The allowlist includes version, startup choices, engine state flags, last available aggregate input and cache counts and optional memory readings and unavailable port count. It excludes messages, raw errors, credentials, paths, model names, IP addresses, node names and process arguments. Review before sharing. No upload is performed.

**Failed to fetch** reports that the panel did not receive a usable response. It does not identify a failed model. Reopen **Service**, check for a live operation, a worker disconnect or process exit, then inspect ports and memory. Wait for completion or check the distributed transfer card for a current cancellation option. Avoid sending the same file-writing request again until you have checked its effects.

**Output token limit reached** means generation ended at a limit. Check the saved response ceiling and remaining context separately. If guarded continuation stops, ask for the next clearly named section. For a large artifact, request a skeleton and then targeted edits. **Compaction truncated** concerns the summary budget. Preserve any completed writes, inspect the last tool result and reduce the history burden before retrying.

### RPC troubleshooting

| What you see | Next check |
| --- | --- |
| Update Worker | Quit the old process and install Worker 1.0.2 or LIM 6.1.3. Verify the runtime line and refresh status. |
| RPC loading stalled | Check network activity, available memory and the worker process. Reduce remote weights only if the Mac has enough available memory. |
| Rebuild required | Check that the selected build includes both binaries and the protocol marker. Build from compatible sources. |
| No devices found | Start sharing first. Check private IPv4, local network permissions, guest isolation, VPN and firewall. Try Pair by IP. |
| Offline after an IP change | Run Discover to refresh the address against the pinned identity. If multicast is unavailable, pair again by IP. |
| Busy | Another coordinator holds the lease. Stop that model or await timeout. |
| Incompatible | Match the protocol exactly. Prefer identical source revisions. Matching protocol numbers alone cannot guarantee ABI or model compatibility. |
| Worker stops at startup | Clear custom runtime and device IDs. Check TCP 50491, runtime libraries and GPU drivers. Only run one Worker per host. |
| Runs out of memory | Reduce context or batch size, adjust layer proportions, or use a smaller quantized GGUF. Select only the required devices. |
| Poor latency | Start with one worker, prefer a fast wired link and test without CPU offload. Transfer of weights on first load can be substantial. |

### Preferences, exports and backups

Local preferences are found in the DSH profile in `local-inference-manager.json`. Chat-engine associations use hashed session identifiers. Colibrì preserves `colibri-engine-manager.json` and Metal builds already present if available. The preset maintains the internal ID `colibri-mode` for continuity with previous sessions. The visible name is Local Inference Manager.

Save a named engine JSON and one JSON per model before moving a library. The common engine export includes settings such as the port, archive path and tools. CLI paths and secrets are excluded. Colibrì has separate engine and model import controls. Confirm the target and differences in the preview. Keep backups of original model files separately. Recheck custom sources and compiled binaries on the destination Mac. Avoid copying credentials, pairing identities or caches into distributable packages.

## Credits and upstream projects

Thank you to the maintainers, contributors, model authors and testers who make local inference practical. [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) provides the host, conversation interface and plugin system. LIM contributes the integration layer, including the chat preset, request filtering, engine lifecycle, model profiles and resource controls. The following projects supply the inference software.

| Project and contributors | What their work makes possible in LIM | Setup in this guide |
|---|---|---|
| [Colibrì · JustVugg and contributors](https://github.com/JustVugg/colibri) | Expert placement across memory and storage, model-family adapters and optional Metal acceleration | [Colibrì](#colibri) |
| [Ollama team and contributors](https://github.com/ollama/ollama) | Local model management, native serving and model residency controls | [Ollama](#ollama) |
| [LM Studio team](https://lmstudio.ai/docs) | A desktop model library, selectable runtimes and headless serving through llmster | [LM Studio](#lm-studio) |
| [llama.cpp · ggml-org and contributors](https://github.com/ggml-org/llama.cpp) | GGUF inference, Metal offload, KV controls and the RPC backend used by LIM Worker | [llama.cpp](#llamacpp) |
| [oMLX · jundot and contributors](https://github.com/jundot/omlx) | MLX serving on Apple silicon with paged cache management across memory and SSD | [oMLX](#omlx) |
| [Unsloth Studio · Unsloth and contributors](https://github.com/unslothai/unsloth) | Studio model management, authenticated inference and supported speculative decoding | [Unsloth Studio](#unsloth-studio) |
| [EXO · exo-explore and contributors](https://github.com/exo-explore/exo) | Peer discovery, distributed model placement and a cluster dashboard | [EXO](#exo) |
| [Strata · Niko1221 and contributors](https://github.com/Niko1221/Strata) | Desktop model preparation and local inference with model-specific resource controls | [Strata](#strata) |
| [Splash · incoai and contributors](https://github.com/incoai/splash) | Metal inference, adaptive expert placement, DFlash2 verification and reusable prefix state | [Splash](#splash) |

We also thank the teams behind [MLX](https://github.com/ml-explore/mlx) and [ggml](https://github.com/ggml-org/ggml), and the people who publish compatible model conversions, tokenizers and draft checkpoints. Engine features vary by version, hardware and model. This independent integration does not imply upstream endorsement.

### Distribution and notices

**Local Inference Manager (LIM) · Copyright 2026 Carmelo Sammarco.** The original plugin code and documentation are available under the [Apache License, Version 2.0](https://www.apache.org/licenses/LICENSE-2.0). The complete terms are in `LICENSE`. Keep `NOTICE`, `THIRD-PARTY-NOTICES.md` and the bundled dependency notices with the archive. When redistributing modified versions, mark changed files prominently and preserve applicable notices as described in Section 4.

**Suggested citation** — Carmelo Sammarco. Local Inference Manager (LIM), version 6.1.3. See `CITATION.cff` for machine-readable metadata. Citation is appreciated. There is no additional requirement to display a credit in every app or chat.

**LM Studio** is separately installed and subject to its [own terms](https://lmstudio.ai/app-terms). LIM uses the public CLI and local HTTP API for model management. The separate EXO identification step described under Model Library can compare user-owned weight files in the default models folder, read-only. No LM Studio application, runtime or library is redistributed.

**Standalone Worker 1.0.2** stays compatible with this plugin. The macOS DMG, Windows EXE, Linux DEB and AppImage were inspected as archives. Each contains Node and llama.cpp license files, RPC notices and the same backend source archive. Before public redistribution, reconcile the native shell and installer dependencies with the exact build manifests and check the additional licenses in the backend sources. See `WORKER-AUDIT.md` inside the package for checksums and outstanding work. The plugin license does not relicense those installers.

The LIM archive contains plugin code, UI assets, tests, documentation and bundled RPC support. The source package includes [third-party notices for bundled RPC dependencies](drivers/RPC-NOTICES.txt). Keep that file with the code. External engines, applications, models and drafts have separate terms. Check the exact upstream revision and model card before redistributing any of them. Acknowledgements do not grant rights to redistribute those artifacts.

## Source layout and verification

The plugin source root is the directory containing `package.json` and `cordis.patch.yml`. It is separate from the user's managed `LIM/Engines` and `LIM/LLMs` directories.

| Area | Where to look |
|---|---|
| Harness entry points and preset | `index.js`, `cordis.patch.yml`, `client.js`, `locale/`, `icon.svg` |
| Engine lifecycle and model profiles | `manager.js`, `runtime.js`, `engine.js` and `drivers/` |
| Catalogs and builds | `drivers/library.js`, `drivers/shared-models.js`, `drivers/install.js`, `drivers/source.js`, `scan.py` |
| Chat delivery and context | `local-wire.js`, `router.js`, `compact.js`, `context.js`, `continuation.js` |
| Memory and Splash persistence | `health.js`, `protection.js`, `drivers/splash.js`, `drivers/splash-cache.js` |
| Regression and local gateway checks | `tests/` |

Keep private workspace data out of source archives. Exclude credentials, service keys, chat transcripts, model indexes, build outputs, caches, pairing identities, private paths and exported user profiles. When reporting an issue, share the LIM version, engine build, chip, memory size, model format, relevant switches and a minimal reproduction with synthetic input. Redact personal data from logs and screenshots.

To check a source copy, use a recent Node.js with the built-in test runner and Python 3. Run these commands from the source root. The last two checks use local loopback sockets.

```sh
node --test tests/*.test.mjs
python3 -B -m unittest discover -s tests -p '*.py'
node tests/lim-loopback.mjs
node tests/router-local.mjs
```

For a local installation archive, run `npm pack --ignore-scripts` in the same directory. npm includes the package scope in its generated filename. The distributed file is named `local-inference-manager-6.1.3.tgz`. Verify the archive contains the manifest, preset, drivers, third-party notices and this README. Do not include an installation's working directories.

## Acceptance checks

Use a disposable project and harmless text. These checks are a procedure for your installation. They do not require a benchmark.

| Check | Action | Evidence |
|---|---|---|
| Local isolation | Start one engine in LIM, then inspect another Harness preset. | The other preset keeps its model and tool behavior. |
| Tool filtering | Compare Quick chat and Essential files on a new turn. | Input breakdown changes. Only the enabled tools should be offered. |
| Context | Remember a code and a color, compact eligible history, then ask for both. | Inspect the summary strategy and verify the actual answer. |
| Model switch | Select another loaded model in the same chat. | The selector reflects the target and the reply can use the earlier conversation. |
| SSD conversation cache | Enable persistence for a compatible model, run a long stable prompt, stop normally, reload and follow up. | Check recovered tokens and any explicit disk-read indication. Do not infer a hit from file size. |
| Splash | Check the target and DFlash2 pairing, load it, then repeat a long prompt after a restart. | Look for a confirmed SSD restore. Check draft acceptance separately from prefix reuse. |
| Strata | Load a prepared model, request a short reply and repeat a stable prefix. | Verify Metal, MTP off by default, streaming and reported reuse when available. |
| EXO | Join two compatible nodes and start a deployment. | Inspect placement in the dashboard and wait for Loaded before testing. |
| RPC | Pair one worker, load a small model, generate, stop and reload. | Ready → In use → Ready, payload movement and activity on the contributor. |
| Remote tensor cache | Repeat the same load with the worker cache enabled. | Compare Sent across runs. Keep other variables fixed. |
| Clean exit | Stop the active service and quit any standalone worker when finished. | Check service state, released leases and port ownership. |

**Optional comparisons** generate additional requests and can replace a warm chat cache. Use equivalent weights, quantization, prompt, context, thinking and tools. Separate first load, first text and steady-state generation. Review individual attempts as well as medians. EXO placement and RPC network traffic make cross-machine results sensitive to topology.

## Release history

### 6.1.3

LIM reads the local LM Studio catalog, reports reasoning options and uses the CLI for daemon and runtime status. The plugin no longer searches the Hub for model cards, installs metadata or inspects private runtime manifests. This release adds Apache-2.0 licensing, attribution, citation metadata and a separate review of Worker 1.0.2. No Worker or model migration is needed.

### 6.1.2

The public guide now separates setup, the model library, per-engine controls, cache behavior, distributed operation and recovery. It includes upstream credits, source boundaries and verification instructions. The only code differences from 6.1.1 are version identifiers. The historical results below describe the versions and hardware used for those runs.

### Earlier changes

<details>
<summary>Selected changes from 5.0.0 through 6.0.6</summary>

**Added in 6.0.6** · EXO can finish releasing its local runner without an unnecessary confirmation. Restarting EXO from an existing EXO chat’s dashboard now aligns that conversation with the confirmed preferred or resumed model. No engine rebuild is required.

**New in 6.0.5** · [EXO shutdown](#exo-shutdown-and-saved-launches) checks that the removal of a managed launch has reached the local cluster file before ending the process. A failed release or an unconfirmed save now produces a specific warning. Existing EXO settings, model cards and weights remain in place. No rebuild is needed.

**Added in 5.1.0** · The model picker stays in place during an engine switch, even when neither service is ready. It shows the requested model or the current phase and remains disabled until the switch finishes. The outgoing engine owns every shutdown step, including **Unloading model**. The destination stays **Waiting** until shutdown completes. The same rules apply to all eight engines in that release. No changes to inference, settings, network traffic or Worker compatibility.

**Added in 5.0.9** · Chat and Overview distinguish **Joining cluster** from **Restoring model**. EXO keeps a single elapsed time across both steps. All eight engines show preparation before startup. The model control displays a requested model or the current phase while disabled. A pending name is not proof of a successful load. Check the loaded indicator after the operation finishes.

**Added in 5.0.8** · Cancelling an EXO exit keeps the cluster selected and clears pending progress. A late status update cannot put the old stop message back. Leaving a LIM chat while the model catalog loads prevents that unfinished selection from issuing a later sync or switch. No changes to engine settings, load protection or the Worker protocol.

**Added in 5.0.7** · The chat engine picker shows **Available** for a configured, idle EXO node. Selecting EXO joins the cluster with the saved role. Chat shows engine and model status without memory labels or advisory banners. A blocked load still explains why it failed. The EXO row and selector share the same progress labels. Overview keeps the Memory protection selector compact. See [Memory and loading](#memory-and-loading) for the thresholds. Dashboard warnings and protection remain active. Expand **How it works** to see the selected policy.

**Added in 5.0.6** · The chat selector and dashboard now read the same switch state. [Strata](#strata) separates launch settings from runtime observations. Performance labels now distinguish reused tokens, uncached tokens and missing data. No new polling, model defaults or changes to memory protection. Worker 1.0.2 remains compatible.

**Added in 5.0.5** · [Memory protection](#memory-and-loading) now explains timing and scope. Manual engine starts show progress. Only distributed llama.cpp transfers have a dashboard cancellation button. [Strata](#strata) reports Metal evidence and offers an optional single-chat cache. Existing settings and protection thresholds are unchanged. Keep Worker 1.0.2.

**Added in 5.0.4** · Choose [memory protection](#memory-and-loading), inspect previous loads by profile and tune Strata expert residency and prefill. The delivery tooltip separates new and reused tokens and reports cache evidence.

**Added in 5.0.3** · Inspect [what the engine received](#last-delivery) and [check memory before loading](#memory-and-loading). Pure chat can omit verified folder reminders. Model menus favor readable catalog names while keeping the ID searchable. A failed residency probe is marked **Check status**. All changes apply inside Local Inference Manager. Keep Worker 1.0.2.

**Added in 5.0.2** · Join EXO directly from [Chat controls](#chat-controls) and [resume a saved model](#resume-exo-after-a-restart). The engine grid separates shutdown from startup, shows elapsed time and warns about high Mac memory pressure during loading. The [engine tooltip](#reading-the-engine-tooltip) uses readable model names when available and includes EXO cluster details. No Worker update is required.

**Added in 5.0.0** · [Strata](#strata) joins the existing seven engines. Use prepared Desktop models with Metal, per-model MTP, startup progress and an optional comparison. No Worker upgrade is required.

Distributed llama.cpp loads report progress through short status requests. An optional weight cache on the contributing machine can reduce repeated transfers. Worker 1.0.2 is the matching standalone release. Existing local-only users can leave RPC off. See [what the indicators measure](#distribution-and-telemetry) before judging a slow start.

</details>

### Validation for 6.1.1

The release includes regression cases in `tests/splash611.test.mjs` for quotas, legacy settings, safe deletion, stale readings, DFlash2 memory accounting, shard grouping and file-specific verification. Run `node --test tests/*.test.mjs`, `python3 -B -m unittest discover -s tests -p '*.py'`, `node tests/lim-loopback.mjs` and `node tests/router-local.mjs` from the extracted package.

On an M4 Pro with 24 GiB, an isolated launch using the installed Splash build and Qwen3.6-35B-A3B Q3 restored 4,640 of 4,674 prompt tokens from disk after restart. A short deterministic answer took 4.23 seconds cold and 0.59 seconds with the restored prefix, excluding model startup. This checks prefix recovery for one exact repeated prompt. It does not predict general decoding speed.

After installing manually, check Q3 and Q4 independently in Model Library, select Splash, send a long prompt, stop, restart and repeat the same prompt in a new chat. Check reported disk reuse, then select another engine and confirm that the conversation remains available.

### Validation for 6.1.0

- Install on a clean workspace and open a previously configured shared library. Check that the eight existing engines keep their settings and that the ninth card offers installation. Test a ZIP import with an empty library and reopen the saved configuration.
- Refresh the catalog with an unsupported target, two compatible quantizations and a compatible MLX folder. Check that one family requires only one draft. Decline the prompt first. No network request for draft weights should start. Confirm only for the family you intend to use. Verify that a fresh offline launch can use its cached snapshot.
- Check **Service → Start**, streaming chat, model switches, stop, deferred load, manual KV selection and reopening the profile. Test an occupied port and a missing draft before leaving another engine. Use **Refresh readings** after a longer answer to inspect proposed and accepted tokens.
- Release checks used an isolated workspace on Apple silicon, a trusted ZIP and a matching GitHub source tree. Qwen3.6-35B-A3B ran as GGUF UD-Q3_K_M, GGUF UD-Q4_K_M and MLX 4-bit. Both streamed and non-streamed requests returned text. Local draft files and offline reuse of a staged Hub cache were tested. A live draft download and the final installation inside Harness remain user-side acceptance checks.

### Validation for 6.0.6

1. In a LIM chat select EXO model B with model A saved as preferred. Stop EXO and start it from the dashboard opened with the chat gear. Return to the same chat and send a short message. Check that A stays loaded and B is not loaded again. Verify a second chat retains its own selection.
2. Repeat with a resumed launch, then with **Ask every time**. Check that a missing target, a compute-only node and a standalone dashboard do not overwrite a conversation.
3. Stop after a completed answer and switch directly to another engine. Check that the local runner can finish closing without a misleading activity warning. Use simulated pending requests, transfers and peer nodes to verify that the exit safeguards still apply.

### Validation for 6.0.5

1. On a single idle coordinator use **Ask every time** and start a fresh model. Stop EXO from Overview. The check may complete too quickly to appear. Join again and verify the released launch has not returned. A preferred model may create a new launch with a different ID.
2. Repeat by switching directly from EXO to another engine in chat. Verify the destination waits for the previous process to exit and that no stale launch returns on rejoining.
3. Separately resume an existing saved deployment and leave without replacing it. Confirm the saved launch is preserved. Use temporary files for delayed writes, permission failures and format checks. Never edit the live cluster registry for testing.

### Validation for 6.0.4

1. Join from chat with Ask every time and one restored deployment. Verify no resume is requested. On an idle standalone coordinator, choose a different available model and check for a direct switch. Repeat on a shared test cluster and cancel the prompt. Confirm that the old deployment remains intact.
2. Open Model status guide and check the labels against each engine tile. Confirm that a new preferred model shows Loading model and that only a saved launch shows Restoring model.
3. Repeat with Resume last model and Preferred model from chat and Overview. Check missing preferences, deferred loading, unavailable coordinators and compute-only nodes.
4. Prepare an eligible local import. Check the progress display, refresh, load the candidate and verify that Ready reflects successful loading with this build.

### Validation for 6.0.2

After installation, check format and feature filters together. Compare same-size test weights with matching and differing contents. Confirm a manually assigned EXO repository after restarting the node. Test an empty destination from an active chat and verify that the previous confirmed model is still selected. Repeat with a real failure after shutdown and check that routing remains paused.

Check first use, restart, separate roots, reset, invalid overlapping paths, missing shards, possible duplicates, catalog isolation, EXO read-only imports and changing builds. Test the same MLX weights with oMLX and EXO. Confirm the original Colibrì model ID, all saved builds and the llama.cpp RPC option. Repeat the switching checks below.

### Validation for 5.1.0

- In a LIM chat, switch to LM Studio. The model button should keep the selected name while the daemon starts. If no model is known yet, the button shows the current phase. The previous catalog must not be selectable.
- Switch from a loaded LM Studio model to another engine. During **Unloading model**, **Stopping service** and **Waiting for shutdown**, the destination should remain **Waiting**. Short phases may finish between refreshes. The Overview stop control remains disabled during shutdown.
- Repeat with EXO. Check that joining and restoring still share one clock. After a successful switch, open the destination catalog. After a failed switch, check the error and retry controls. With all engines stopped, the paused selection or **Choose engine** replaces the picker.
- Automated checks exercise the registered chat and Overview components with simulated snapshots. Run the above checks in Harness to verify real service timing.

### Validation for 5.0.9

1. Switch engines in chat. Preparation and checks can be brief enough to skip on screen. The outgoing engine shows **Stopping** and the destination waits. After startup, **Syncing** means Harness is refreshing its catalog or selection. Deferred loads still show **First request**.
2. Set **Resume last model** and select an idle EXO coordinator in chat with one eligible saved deployment. Check **Joining cluster** followed by **Restoring model**, then verify the loaded model. A compute-only node stops at sharing. With no safe target, LIM keeps the node joined and asks for a model when appropriate. Overview can join without requesting an automatic chat restore.
3. Check that the disabled model control never asks you to choose during a switch. Once idle, **Choose model** is available when selection is required. Check cancellation, errors and retry separately. Automated tests use simulated services. Multi-node behavior requires a live cluster.

### Validation for 5.0.8

The regression tests simulate EXO exit confirmation, rejection, delayed progress, service failures, the registered chat picker and leaving the mode during a catalog refresh. They also verify that a current selection can still synchronize and switch once. These checks do not require a second Mac. For a live check, cancel a real EXO exit prompt and confirm the original cluster remains available. Do not interrupt someone else's work to test the confirmation path.

### Validation for 5.0.7

Check the chat picker with EXO stopped and configured. Its idle label should match the other engines. Verify that real setup errors remain visible, then check Colibrì and Strata with a large model selected. Chat engine and model rows omit the size hint. The dashboard and protection policy still use the original risk classification.

### Validation for 5.0.6

Run `node --test tests/*.test.mjs` from the extracted package. The 5.0.6 regression cases simulate a switch during a delayed memory reading, all eight source and destination combinations including reloads, missing evidence, zero counters and inconsistent cache reports. These are deterministic tests, not live inference benchmarks.

For a manual check, start one engine and select another in chat. While the old service stops, the destination can show **Waiting**. Starting and loading should then refer to the destination. Check the same engine in Overview. In Strata, edit a setting before saving and verify that the launch summary still describes the current process. Reload to apply changes. Where Strata reports prompt statistics, compare the last logged prompt with the current request, allowing for continuations. Stop and confirm the live metrics disappear.

### Validation for 5.0.5

The regression suite covers read-only progress, session isolation, stale updates, single-chat defaults, unsupported components, original profile preservation and Metal evidence. UI checks use local fixtures. Treat engine acknowledgements separately from measured performance. To verify a new installation, switch engines in one LIM chat, check the last response and status, open the gear and use **Stop**, then return to the same conversation.

### Validation for 5.0.4

The distribution includes regression cases for pressure duration, current versus peak swap growth, stale samples, per-profile history, catalog migration, native Strata settings, cache evidence and dashboard preferences. Run `node --test tests/*.test.mjs` from the extracted package. Gateway fixtures exercise protocol behavior without requiring eight model installations. A controlled Strata test on Apple silicon used a temporary Qwen4-35B-A3B Compact profile with 32 expert slots and a 512-token chunk. Simulated critical pressure stopped the real load during expert mapping. This is a cancellation test, not a throughput or memory saving claim.

### Recorded validation scope for 5.0.3

The release tests exercise the two gateway implementations, counts after filtering, tool isolation, Unicode text, ambiguous metadata, original questions, cache reporting, model and session boundaries, stale residency probes, load cancellation and simulated memory pressure. The interface fixture uses the actual client with simulated Harness data. The local EXO check uses a temporary single-node namespace and previously downloaded weights with downloads disabled. These checks do not certify every model, multi-node placement, sustained memory pressure on a real Mac or the final installed UI.

### Recorded validation scope for 5.0.2

An isolated single-Mac EXO run used a separate cluster name, local Llama 3.2 3B Instruct 4-bit files and disabled downloads. The check covers streaming through the LIM gateway and reusing a restored deployment. Automated tests cover role and session checks, ambiguous choices and paused deployments. Browser checks use the real plugin client with simulated Harness data. They do not establish multi-Mac behavior or replace an installed Harness test. After installing, verify the saved EXO settings, try a short prompt and check the same conversation after returning from the dashboard.

### Recorded validation scope for 5.0.1

The browser check used the plugin client in an isolated React composer with simulated Harness session and catalog data. It covered the nine cards, the EXO start restriction, light and dark styling, reduced motion, narrow layout, keyboard dismissal, model filtering, selection, dashboard return, draft preservation and preset isolation. The automated suite also checks summary data and local gateway behavior. These are separate from an installed Harness test. After installing, try a draft in a disposable conversation and verify your own model directory and keyboard shortcuts.

### Recorded validation scope for 5.0.0

Strata Control 0.1.90 was exercised on Apple silicon with Qwen4-35B-A3B Compact. Checks covered the installed catalog, cancellation while mapping weights, deferred startup through the local gateway, streamed text, a follow-up with reported prefix reuse, both MTP settings, restoration and shutdown. The Desktop profile and application settings retained their original checksums. These checks used an isolated manager and the real model. The installed Harness UI, other model families and other Desktop versions require separate validation. Automated tests cover the eight-engine catalog matrix, panel controls and loopback routing.

### Previous RPC and Worker checks

Mac Metal and an isolated Linux x86-64 CPU Worker completed two Qwen3.5-9B loads in Automatic using the Debian runtime. The first sent about 536 MiB of RPC payload and the second about 45 MiB after restarting the service. Both answered the same test correctly. This checks reuse under one allocation, with no speed guarantee. A separate fixed-split run checked cache clearing. Load cancellation, lease release, restart, two-worker disconnect and status polling recovery were exercised. GGUF estimates were checked against 9B and 35B files. The 35B cache and the physical LAN still need a run with these versions.

The Linux GUI was opened on a virtual display. The AppImage filesystem was compared with the Debian payload. The macOS application has a local ad hoc signature and its disk image was verified. The Windows executable was cross-compiled, packaged and extracted for inspection. Native Windows execution, AppImage mounting and the installed Harness interface require local validation.

These observations describe the original 4.9.3 release checks. They do not certify every model, device or network.

[Back to the task index](#find-your-task)
