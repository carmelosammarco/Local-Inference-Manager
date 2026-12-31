[LIM home](../../README.md) / [Engine comparison](../../README.md#choose-an-engine) / Splash

# Splash

**First setup.** Start with the model family and its matching DFlash2 checkpoint. Inspect the active configuration after loading.

[Installation](../INSTALLATION.md) · [Library](../MODEL-LIBRARY.md) · [Upstream project](https://github.com/incoai/splash)

[<img src="../assets/screenshots/model.png" width="100%" alt="Splash model profile with context, memory and generation options">](../assets/screenshots/model.png)

## Configuration

Splash uses Metal and a small auxiliary model called DFlash2. The draft proposes tokens and the main model checks which ones it can accept. An acceptance count only measures accepted proposals. Actual speed also depends on verification cost, context length, memory pressure and expert reads.

## Installation and first chat

1. Install the LIM archive in Harness. Open **Overview → Splash → Manage → Installation**. The plugin and the engine install separately. LIM never imports a test checkout or redirects the shared library on upgrade.
2. Use **Check Mac requirements**. Target an Apple M3 or later with macOS 26.4 or newer for this release. Provide Xcode with the Metal Toolchain and Python 3.12–3.14. LIM can also find a local Python through uv. The compiled engine performs a device check. Allow disk space for sources, build products, dependencies and drafts.
3. Choose **Download and build** for [incoai/splash](https://github.com/incoai/splash), import a trusted local ZIP or select an existing checkout. The build runs third-party code. The upstream revision tested here was `4250b8664936b2cfb21d556bea517c9dfe1961a8`. The panel defaults to **Tested revision**. Choose **Latest upstream** to track the default branch instead. A newer revision can change the Python inspection API. Keep the previous working build until a replacement passes a real load.
4. Keep **Use this version after verification** enabled or select the build later. For an existing build choose the top-level `splash` launcher beside `.venv` and `build`. The internal Metal executable alone cannot serve the API.
5. The selected build checks target headers and configurations in the standard shared library, normally `~/LIM/LLMs`. The engine can be installed with no models. If no supported targets appear, check the selected folder and the upstream family list. Add weights and choose **Service → Update catalog**. A file extension or a similar name alone does not establish compatibility.
6. Review **DFlash2** in Installation or Service. **Ready** here means the draft has been paired. **Draft required** means a supported target needs its companion. Stop any running engine and choose **Download DFlash2** for a family. Confirm the displayed Hugging Face repository. This downloads auxiliary files only. A draft can exceed 1 GB. There is no bulk download, background download on startup or implicit purchase of additional models.
7. Select **Start** and use the Local Inference Manager chat preset. The chat picker and provider synchronization include paired targets. Service and Models also show pending targets. LIM launches a loopback-only, authenticated server with a temporary key. It checks the returned model ID and rejects an unprotected API. The internal address is separate from the Harness gateway. Stopping Splash retains its files.

## Draft matching and storage

The installed engine identifies the family and reports its draft repository, KV formats and context. Each model gets its own profile. One family can share a draft across several quantizations. For example, Qwen3.6-35B-A3B Q3, Q4 and MLX 4-bit used one compatible DFlash2 checkpoint in testing. Qwen3.5-9B was not accepted by the tested build. Always rescan after adding models or changing versions.

- Managed drafts live under `Engines/splash/Cache/hf/hub`. Splash resolves the family repository and records its revision. LIM rechecks the local draft after downloading. The launcher runs offline during inference.
- For manual use, place a complete checkpoint in a `DFlash2` subfolder of a model folder, including its original config, safetensors, any shard index and additional required tensors. LIM also checks a shared `LLMs/DFlash2` directory. Only use drafts from a trusted source for the intended family. Header validation cannot establish training provenance. Main weights stay in place.
- A missing draft blocks that target before LIM releases another engine. After an interrupted download retry from Service. For a stale library badge, refresh Model Library. If a custom checkout changes the inspection or serving interface, switch back to the tested revision.

## Tuning a single chat

Open **Models → Advanced settings**. Changes apply when the model reloads. The default profile uses text-only serving, one simultaneous request, 8,192 context tokens subject to the model limit, thinking requested off where supported, and standard LIM continuation rules.

| Setting | Default | When to change it |
|---|---|---|
| Metal memory budget | Adaptive | A lower fixed budget can leave room for other applications. Too little can prevent startup. |
| Expert store | Adaptive for routed models | Auto can keep all experts resident or stream them as needed. A fixed GiB store limits flexibility. Leave space for the rest of the model and context. |
| KV storage | Native | Only the formats reported by this build for the family are offered. The tested 35B uses int8 by default. BF16 uses more memory. |
| DFlash2 verification | Auto | Auto estimates the verification work worth doing. All checks every eligible row. Neither guarantees higher throughput. |
| Persistent prefix cache | Automatic | Choose Automatic, Off or Custom for each model. Expert streaming from SSD is independent of this setting. |
| Custom quota | 1 GiB when selected | Choose 1–512 whole GiB when using Custom. Check the volume first. |

## Recommended starting point for M4 Pro with 24 GiB

For Qwen3.6-35B-A3B UD-Q3_K_M, start with 8,192 context tokens, automatic response budget, thinking off, continuation on, one request, native KV (INT8 in the tested build), automatic DFlash2 verification and adaptive Metal and expert allocation. Keep sampling parameters unset initially. The model choice stays yours. Existing manual choices take precedence. **Reset** prepares defaults for the selected model. **Save** stages them for the next load. **Save and load** applies them now.

Treat this profile as a starting point for this model and Mac. Test one change at a time with the same document. Check memory pressure, time to first text and sustained generation speed before saving a different expert budget, KV precision or context length.

## Prefix reuse and storage

- **Automatic** checks the cache volume at startup. Its maximum per model is 1 GiB below 32 GiB of unified memory, 2 GiB from 32 GiB and 4 GiB from 64 GiB. It limits the quota to whole GiB above a 10 GiB free-space margin. Below 11 GiB free, or if capacity is unknown, it requests no persistent cache. This is a startup estimate, not a reservation. Multiple models can accumulate separate files.
- **Custom** uses your explicit quota. A legacy positive quota maps to Custom and an explicit zero maps to Off. An unset legacy quota follows Automatic. **Running quota** reports the launch setting. **Check cache size** shows a snapshot of logical file sizes and the next-start estimate for the saved profile. The total includes all saved variants of this model, including older configurations. Actual SSD allocation can differ. To check reuse, look for the restored token count on the last request. Without explicit disk evidence, the source of a cache hit is unknown.
- Stop Splash, then choose **Clear cache** and confirm to remove only that model's saved prefixes under `Engines/splash/Cache/prefix/<model-id>`. Other engines, weights, drafts and chat history are preserved. Off alone leaves files in place. Treat cached state as private.
- A matching prefix can avoid repeated prefill. Different templates, tools or earlier messages can invalidate it. When Splash explicitly reports disk reuse, the panel shows restored prefix tokens for the last request. Chat history can survive a switch even without a cache hit.
- With persistence enabled, LIM waits up to 15 seconds for a graceful exit before escalating. It proceeds immediately on exit. A crash or forced stop can still lose recent checkpoints.
- The memory estimate adds known DFlash2 weight bytes to the target size. A warning above 72% of unified memory suggests a smaller available option where possible. File sizes are not resident memory measurements. A streamed MoE can fit even when all weights would not. Runtime state and context also need space. A failed memory check in chat offers recovery guidance without silently changing the model.


LIM refreshes Splash counters on dashboard entry and after a completed gateway request, without a periodic Splash status timer. The acceptance percentage is accepted proposals divided by drafted tokens. A dash means no valid denominator or unavailable data. **Refresh readings** in the loaded model profile requests a local status snapshot without sending another prompt. Accepted and drafted tokens are cumulative for the server run. Very short answers may show zero proposals. The peak and expert counters are engine reports. Expert read bytes are logical reads and can include data served by the filesystem cache. Missing readings appear as a dash.

## Check your setup

Compare the number of draft tokens accepted with the cost of verification. Keep prompt, context and output length consistent.

[Communication profiles](../COMMUNICATION.md) · [Memory and performance](../PERFORMANCE.md) · [Troubleshooting](../TROUBLESHOOTING.md)
