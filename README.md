<p align="center">
  <img src="docs/assets/branding/lim.svg" width="100%" alt="Local Inference Manager for DeepSeek Harness · Nine engines. One workspace on your Mac.">
</p>

<p align="center">
  <a href="https://github.com/carmelosammarco/Local-Inference-Manager/releases/tag/lim-v6.3.0"><strong>Download</strong></a> &nbsp; · &nbsp;
  <a href="docs/UPDATES.md">Updates</a> &nbsp; · &nbsp;
  <a href="docs/INSTALLATION.md">Get started</a> &nbsp; · &nbsp;
  <a href="#choose-an-engine">Engines</a> &nbsp; · &nbsp;
  <a href="worker/README.md">LIM Worker</a> &nbsp; · &nbsp;
  <a href="#documentation">Documentation</a>
</p>

<p align="center">
  <strong>LIM 6.3.0</strong> &nbsp; · &nbsp; Worker 1.0.4 &nbsp; · &nbsp; Apple silicon &nbsp; · &nbsp; <a href="LICENSE">Apache 2.0</a>
</p>

**Local Inference Manager (LIM)** runs local models inside [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) on Apple silicon. Pick an engine and a model in chat, decide which tools the model can see, and keep the conversation when you switch engines.

**Spend your Mac’s resources on the answer.** For a question about pasted code, choose **Quick chat** and leave tool descriptions out of the request. To edit a file, switch to **Essential files** in the same conversation. LIM can summarize older messages locally without asking the model for another response. Keeping the start of each request stable also lets compatible engines reuse earlier calculations.

For long chats, see [how LIM budgets a reply](docs/COMMUNICATION.md). To tune memory, compare [llama.cpp expert caches](docs/engines/LLAMA-CPP.md) or verify [Splash prefix reuse](docs/engines/SPLASH.md).

[<img src="docs/assets/screenshots/overview.png" width="100%" alt="LIM Overview with nine engine cards, Splash running, and controls for startup, loading and memory protection">](docs/assets/screenshots/overview.png)

*Overview in LIM 6.1.3. Screenshots throughout these guides show the actual interface components with example data. Select a screenshot to inspect the full resolution.*

## Start here

| Where you are working | What to install |
|---|---|
| **Mac with DeepSeek Harness** | [Download the LIM 6.3.0 plugin](https://github.com/carmelosammarco/Local-Inference-Manager/releases/download/lim-v6.3.0/local-inference-manager-6.3.0.tgz). Keep the TGZ compressed. |
| **Another Mac with Harness and LIM** | Use the built-in [Worker only role](plugin/README.md#connect-two-macs-with-harness-and-lim) for llama.cpp RPC. |
| **Another computer without Harness** | [Choose a LIM Worker 1.0.4 package](worker/README.md#installation) for Apple silicon, Linux x86-64 or Windows x64. |

**For a single Mac, install the plugin and choose one engine.** You can skip LIM Worker. The plugin contains neither engines nor model weights.

1. In Harness, open **Plugins**, install the TGZ and enable LIM.
2. Open **Settings → Local Inference Manager**. Choose **Manage → Installation** on one card. Connect an existing installation or [build a supported engine](docs/INSTALLATION.md#install-from-source).
3. Add a compatible model to the engine’s library. Open **Manage → Service → Update catalog**. For Ollama and LM Studio, start the service before refreshing.
4. Start the engine if it is stopped. In a new chat, choose the **Local Inference Manager** preset, then select the engine and model. [Try a two-message check](docs/INSTALLATION.md#first-conversation).

Already have models? [Connect an app library or a folder of weights](docs/MODEL-LIBRARY.md). If the picker is empty, [check the catalog](docs/TROUBLESHOOTING.md).

## Change engines inside a conversation

[<img src="docs/assets/screenshots/chat.png" width="100%" alt="Chat engine menu with Splash active and eight available alternatives">](docs/assets/screenshots/chat.png)

Wait for the current reply to finish. Choose the new engine on the left, then select a model from its catalog. The gear opens the dashboard. **Back to chat** returns to the same conversation.

**What carries over?** Harness supplies the relevant chat history to the new engine. The previous engine’s cache stays separate, so the first reply after a switch can take longer. LIM manages one engine at a time. A busy cluster or an externally started service may need your attention before the switch can finish.

## Choose an engine

**New in 6.3.0** · [Compare expert memory settings](docs/TUNING.md) in one or three rounds, [interpret cache evidence](docs/CACHE-EXPLAINED.md) and [verify updates after restart](docs/UPDATES.md). Worker stays at 1.0.4.

**Local MoE models** · [Tune llama.cpp expert memory](docs/engines/LLAMA-CPP.md#expert-memory) for a local MoE model. Start with Automatic, compare cache budgets on your Mac and decide whether to save the result. RPC retains its own placement rules.

Already use an app? Start with its own catalog. For a downloaded **GGUF** file, try **llama.cpp** first. For a complete **MLX** folder, try **oMLX**. Check [compatibility](docs/MODEL-LIBRARY.md#read-the-status) before downloading a second copy.

Each engine guide covers setup, profile controls and a first check. The [performance glossary](docs/PERFORMANCE.md#terms-youll-see-in-model-profiles) explains the abbreviations.

| Engine guide | Best starting point | What to explore |
|---|---|---|
| [Colibrì](docs/engines/COLIBRI.md) | Supported GGUF or native model | CPU and Metal execution, expert residency, SSD reads and compatible MTP heads |
| [llama.cpp](docs/engines/LLAMA-CPP.md) | GGUF | Expert memory, SSD streaming, per-model calibration, KV precision and RPC |
| [oMLX](docs/engines/OMLX.md) | Complete MLX folder | Hot blocks in RAM, SSD cache and optional Metal kernels |
| [EXO](docs/engines/EXO.md) | EXO catalog or prepared MLX folder | Discover Macs, choose node roles and check model placement |
| [Splash](docs/engines/SPLASH.md) | Supported GGUF or MLX target and DFlash2 draft | Speculative decoding, adaptive expert placement and persistent prefixes |
| [Ollama](docs/engines/OLLAMA.md) | Ollama library | Keep-alive, batching, attention and KV precision |
| [LM Studio](docs/engines/LM-STUDIO.md) | LM Studio library | Headless operation through llmster and model capability checks |
| [Unsloth Studio](docs/engines/UNSLOTH.md) | Studio downloads | Local authentication and supported speculative decoding |
| [Strata](docs/engines/STRATA.md) | Desktop-prepared model | Metal profiles, prompt processing and optional draft layers |

## What reaches the model

[<img src="docs/assets/diagrams/request.svg" width="100%" alt="Harness passes chat history and a request to the LIM preset. The gateway applies the model profile and streams the engine reply back to Harness.">](docs/COMMUNICATION.md)

**Control the request.** Pick Quick chat, Essential files, Development or Custom. Local compaction runs in JavaScript without a separate summary request. Use the [communication guide](docs/COMMUNICATION.md) to see how tools, reasoning and response budgets interact.

**Control memory.** Model weights, expert storage and conversation state compete for the same unified memory. Choose settings per model. Compare time to first text, generation speed and memory pressure in [Performance](docs/PERFORMANCE.md). A requested option and a measured cache hit are different observations.

**Keep the scope clear.** Chat filtering belongs to the LIM preset. Starting and stopping services, preparing files and linking providers affect the computer. Local inference can still involve downloads, disk caches, tool calls or traffic on your trusted network.

## Share compute with another computer

[<img src="docs/assets/diagrams/cluster.svg" width="100%" alt="EXO connects a coordinator to EXO nodes. A separate llama.cpp coordinator pairs with LIM Workers.">](docs/DISTRIBUTED-INFERENCE.md)

Use **EXO** for an EXO cluster. Use **llama.cpp RPC** to share devices with a second Mac or a Linux or Windows computer. The coordinator holds the GGUF. A donor can run the optional Worker without Harness or a separate model download. Extra capacity can help a larger model fit, while network transfers can increase latency.

[Compare the two approaches](docs/DISTRIBUTED-INFERENCE.md) · [Install and pair a Worker](worker/README.md) · [Connect two Macs](plugin/README.md#connect-two-macs-with-harness-and-lim)

## Documentation

[Engine capabilities](docs/ENGINE-CAPABILITIES.md) · [Understanding cache reuse](docs/CACHE-EXPLAINED.md) · [Tune for this Mac](docs/TUNING.md) · [Diagnose a slow request](docs/DIAGNOSTICS.md) · [How LIM handles a turn](docs/ARCHITECTURE.md) · [Engine integration checklist](docs/ENGINE-INTEGRATION.md) · [Local data and network access](docs/PRIVACY.md)

| Task | Guides |
|---|---|
| Set up a Mac | [Installation](docs/INSTALLATION.md) · [Model Library](docs/MODEL-LIBRARY.md) · [Complete plugin reference](plugin/README.md) |
| Tune a conversation | [Communication](docs/COMMUNICATION.md) · [Memory and performance](docs/PERFORMANCE.md) · [Engine guides](#choose-an-engine) |
| Share hardware | [Distributed inference](docs/DISTRIBUTED-INFERENCE.md) · [Worker manual](worker/README.md) |
| Resolve an issue | [Troubleshooting](docs/TROUBLESHOOTING.md) · [Verification and limits](docs/VERIFICATION.md) |
| Review the project | [Build from source](docs/BUILD.md) · [Release notes](CHANGELOG.md) · [Licenses and dependencies](docs/LICENSES.md) |

## Credits and license

Created by **Carmelo Sammarco**. Thank you to the DeepSeek Harness team, the maintainers of all [nine upstream engines](plugin/README.md#credits-and-upstream-projects), and the teams behind MLX, ggml and the model conversions that make local inference possible.

Original LIM and LIM Worker code is licensed under [Apache 2.0](LICENSE). See [NOTICE](NOTICE), [third-party terms](docs/LICENSES.md) and [citation metadata](CITATION.cff). Models and external applications have their own terms.
