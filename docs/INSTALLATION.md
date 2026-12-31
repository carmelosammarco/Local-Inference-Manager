[LIM home](../README.md) / [All guides](../README.md#documentation) / Install LIM and start a chat

# Install LIM and start a chat

You need DeepSeek Harness on an Apple silicon Mac, one compatible engine and one model. For a single Mac, skip [LIM Worker](../worker/README.md). A second Mac with Harness and LIM can also [share resources directly](../plugin/README.md#connect-two-macs-with-harness-and-lim).

## Install the plugin

1. Download [local-inference-manager-6.3.0.tgz](https://github.com/carmelosammarco/Local-Inference-Manager/releases/download/lim-v6.3.0/local-inference-manager-6.3.0.tgz) and [SHA256SUMS](https://github.com/carmelosammarco/Local-Inference-Manager/releases/download/lim-v6.3.0/SHA256SUMS). The GitHub source archives are for development.
2. In the download directory, run `shasum -a 256 local-inference-manager-6.3.0.tgz` and compare the value with the matching line.
3. In **Harness → Plugins**, install the compressed TGZ, enable one copy of LIM and restart if prompted. Open **Settings → Local Inference Manager**.

**Already using LIM?** From 6.2.1 onward, open the version badge in Overview and check for updates. On earlier versions install the TGZ manually. See [Updates & recovery](UPDATES.md).

Choose **one** of the two setup paths below. Once your engine can see a model, continue to [First conversation](#first-conversation).

## Use an installed app

Pick [Ollama](engines/OLLAMA.md), [LM Studio](engines/LM-STUDIO.md), [Unsloth Studio](engines/UNSLOTH.md) or [Strata](engines/STRATA.md). Download the model in the app first. In **Manage → Installation**, check the executable and runtime. If the app is already serving requests, review its status before taking action. For Ollama and LM Studio, start the service first. Choose **Service → Update catalog** and check that your model appears.

## Install from source

1. In Overview, find **LIM workspace** or expand **Storage & paths**. Choose **Create LIM in...** and select a writable parent, or **Use existing folder**. Keep the runtime workspace separate from a checkout of this repository.
2. Open **Manage → Installation** on a card. Check compiler and runtime prerequisites. Choose a trusted upstream revision, a local ZIP where available or an existing build. A downloaded source directory still needs compilation.
3. Select the verified executable. A second version can keep its own build and use the same weights. Stop the engine before switching versions. Rebuild if you move a compiled environment.
4. Put one complete model folder under the configured `LLMs` directory. Open **Model Library → Refresh library**, then follow the [compatibility guide](MODEL-LIBRARY.md). Install drafts or metadata only when required.

### Build recipes and upstream projects

- [Colibrì](https://github.com/JustVugg/colibri/blob/main/c/Makefile) compiles all registered families by default. The selective mode uses those recognized in the library with `make -B` and `METAL=1` or **CPU only**. For new families, a new build may be needed. The availability of the Metal graph depends on the model.
- [llama.cpp](https://github.com/ggml-org/llama.cpp/blob/master/docs/build.md) uses CMake Release with native, Metal and Accelerate optimizations for `llama-server` and `ggml-rpc-server`, without a compiled web interface. If CMake is missing the plugin tries to prepare it in a local Python environment.
- [oMLX](https://github.com/jundot/omlx) uses a separate Python 3.11–3.13 environment. The custom build runs `make install` and requires the Xcode Metal compiler. **Without custom kernels** uses `make install-no-kernels`. Both can use MLX on the GPU.
- [Splash](https://github.com/incoai/splash) builds Metal kernels with make and installs pinned Python dependencies into each build. [First run and profiles](../plugin/README.md#splash).
- [EXO](https://github.com/exo-explore/exo) has a separate node and dashboard setup. See [EXO](../plugin/README.md#exo) for the additional directories.

See [custom engine paths and version selection](../plugin/README.md#folders-and-builds).

## First conversation

Choose **Start** on the engine card. Automatic provider linking is initially enabled. If needed, use **Connect to Harness** or **Synchronize models**. [Check the gateway addresses](../plugin/README.md#provider-addresses) before creating another provider.

Create a chat with the **Local Inference Manager** preset. Select an engine and then a model. Open the gear, choose **Manage → Assistant → Quick chat**, save and return with **Back to chat**.

[<img src="assets/screenshots/picker.png" width="100%" alt="Splash model menu with the loaded model and catalog synchronization actions">](assets/screenshots/picker.png)

Ask “Remember the project name Linden. Reply with OK.” Then ask “What is the project name?” A correct answer checks conversational continuity. To check cache reuse separately, see [Performance](PERFORMANCE.md).

**Auto-start on send** controls when a service starts. **Deferred loading** controls when a selected model loads. A model marked **First request** waits for your message. EXO always requires an explicit join. [Resolve startup issues](TROUBLESHOOTING.md).

---

[All guides](../README.md#documentation) · [Plugin reference](../plugin/README.md) · [Worker manual](../worker/README.md)
