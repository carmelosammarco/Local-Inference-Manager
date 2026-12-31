[LIM home](../../README.md) / [Engine comparison](../../README.md#choose-an-engine) / llama.cpp

# llama.cpp

**First setup.** Start with a local GGUF and automatic placement. Validate a local chat before connecting another computer.

[Installation](../INSTALLATION.md) · [Library](../MODEL-LIBRARY.md) · [Upstream project](https://github.com/ggml-org/llama.cpp)

## Configuration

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

## Expert memory

**Models → select a GGUF → Expert memory.** Refresh the catalog after upgrading. The panel appears for a confirmed mixture-of-experts (MoE) model. Each token uses a small selection of expert weights. Keeping frequently selected weights in a Metal cache can save reads when the full set is too large for the Mac. It also consumes unified memory. A smaller model can run faster without it.

Automatic uses the native planner for weights below 72% of physical memory at up to 16,384 context tokens under normal pressure. Otherwise, when supported, the bounded strategy starts from one sixth of RAM for weights smaller than RAM or one quarter for larger files, rounded down in 512 MiB steps. A separate ceiling reserves more space when context or pressure increases. The maximum automatic target is 8 GiB. A zero budget turns off the dedicated cache. These are starting heuristics, not measurements of available GPU memory.

![Custom expert memory controls for a local GGUF](../assets/screenshots/expert-memory.png)

*Component preview with sample data. The unsaved custom budget is separate from the running plan.*

The scanner reads the GGUF metadata directory, skips tokenizer arrays and adds up split files. Architecture, layer count, expert count, experts per token and declared context come from the file when available. Missing or unsupported metadata does not prove that a model is dense. An unconfirmed model runs without automatic expert overrides. Check the first shard and refresh the library before forcing a profile.

### Choose a strategy

| Strategy | What happens when you start the model |
|---|---|
| **Automatic** | For new MoE profiles, LIM checks the selected binary, model size, Mac memory and context. Lighter models can use the native planner. Larger ones use a bounded cache with host experts on supported builds. |
| **Standard** | No expert arguments from LIM. Use this baseline for models that fit, older builds and troubleshooting. Your existing GPU layer, batch, thread, KV and conversation settings still apply. |
| **Custom** | Set the host layers, cache budget and I/O requests for this model. Save for next time or choose **Save and load** to restart. |

RPC controls placement when enabled. Local expert preferences remain saved but inactive. A GPU layer count of zero selects CPU-only inference and cannot be combined with Custom. If the selected build lacks the required flags, Automatic falls back to Standard. Custom reports incompatible requests. Check the newly selected executable after changing versions.

### Custom controls

| Setting | What to choose |
|---|---|
| Expert cache · MiB | Leave blank for an adaptive target. Start with 2,048 or 4,096 MiB for a manual trial. Zero disables the dedicated cache. The GPU and CPU share physical memory. Leave room for non-expert weights, KV state and other apps. |
| Host experts | All layers keeps the experts on the host. First layers passes a positive layer count up to the model's declared depth. Remaining layers follow normal placement. |
| CPU share of misses | Optional 0–100%. Requests how often the CPU should compute a missing expert rather than uploading it. Support and performance depend on the backend. |
| Direct SSD reads | Automatic leaves the decision to llama.cpp. Request on or Off sets a child-process preference for the expert reader. Direct reads need mapped weights. A request can fall back to ordinary memory mapping. |
| Weight loading | Memory map is the default for bounded placement. Direct load changes how weights are initially loaded. Read into memory can increase pressure substantially on an oversized GGUF. |
| Expert warmup | Automatic follows the engine. Request on permits preloading available slots. Off skips the expert preload. This is separate from the server's synthetic startup pass. |

**Implementation details.** LIM uses the selected server's help to check for supported arguments. The light path can request `--moe-cache-fit`. The bounded path uses `--cpu-moe`, `--moe-cache-mib` and `--load-mode mmap`. It disables general fitting, repacking and server warmup where supported. Explicit GPU layers and batch settings take precedence. Custom can use `--n-cpu-moe` and `--moe-cache-cpu-share`. The native preferences `LLAMA_MOE_CACHE_DIRECT_IO` and `LLAMA_MOE_CACHE_WARMUP` affect only the launched server. Their effects are build-dependent. These settings never automatically lower KV precision.

### Optimize for this Mac

1. Disable RPC and thinking, save the profile and load it. Finish any active work. Close memory-intensive apps if you want a repeatable comparison.
2. Under **Optimize for this Mac**, choose **Quick** for one round or **Complete** for three rounds per candidate, then confirm. LIM reloads this model for each candidate. The active prompt cache can be replaced. It sends a short check, a story prompt and a Python task to the local server. No user conversation, file or external tool is needed.
3. Compare time per 40 tokens including the first token, time to first token (TTFT) and system swap growth. The score scales each timed turn to 40 output tokens. Startup is excluded. Treat small differences as noise. Quick reports the round mean. Complete uses the median of three round means and shows the gap between the fastest and slowest rounds. TTFT is the average across timed samples. If the spread rivals the gain, keep the current profile. These tests do not measure correctness or long-context stability.
4. LIM restores the original profile after a normal test. Under critical pressure or excessive swap growth it can leave the engine stopped. No trial changes saved expert settings. Select **Use recommendation** to preview a result, then **Save** or **Save and load**. Export the model profile if you want to keep a separate copy.

**During a trial** the panel shows the temporary plan and the cache size reported by llama.cpp when available. The comparison skips duplicate launch plans. When GGUF weights equal or exceed physical RAM, automatic trials use at most one quarter of RAM for experts. On a 24 GiB Mac that excludes the 8 GiB trial. You can still choose a different budget under **Custom**.

**Reading the result** · High memory pressure or system swap growth above 256 MiB excludes a result. LIM tests smaller budgets first and skips larger candidates after a memory warning. For ten minutes in the running plugin, a matching model, build and profile also skip the affected size and larger sizes across Quick and Complete. If fewer than two candidates remain, free memory and wait before trying again. Starting a new comparison clears the previous completion message. Check the profile context in the results, which can differ from the suggested starting value. A recommendation needs at least two eligible results and a completed run. A later plan must improve the score by more than 3% to replace the current choice. The fastest trial can therefore be excluded.

**If testing stops** · Missing swap readings, critical pressure or excessive swap growth can stop a comparison. After at least one successful trial, **Partial comparison** keeps completed measurements without recommending a winner. Close unused apps, restart the saved model if necessary and retry. Results are temporary. Recheck after changing the build, model, context or hardware.

### Read the evidence

Open **Performance**. Target is the requested budget. Reported size, warm slots and direct I/O status come from engine output. Small-batch hits and direct reads may appear only under **Last session** after a clean stop. A dash means no reading. A high hit rate alone does not guarantee a faster answer. Direct reads are cumulative bytes reported by the expert reader, not a disk speed or a count of physical SSD writes.

The expert cache contains model weights. **Conversation cache** stores prompt state and can contain private text. Clearing the conversation cache does not delete models or change the expert budget.

## Persistent GGUF state

[llama-server](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md)'s disk cache is experimental. LIM checks the options exposed by the selected build before starting it. If missing, select Temporary or update the build. The oMLX configuration is not touched.

- **SSD limit** accepts 128–65,536 MiB. Auto requests 4,096 MiB per variant. Allow another 512 MiB of RAM for the prompt cache in persistent mode.
- **Minimum prefix** accepts 32–65,536 tokens below the context size. Auto uses 128. This controls disk reuse separately from the runtime reuse threshold. Very small thresholds can lead to unnecessary reads.
- **Expiration** accepts 1–365 inactive days. Auto leaves expiry unset. Checks run on the next persistent start.
- Build, file metadata including shards, context, KV precision, attention, thinking and RPC layout can change the cache identity. Clear obsolete variants after manual weight changes. See [RPC distribution](../../plugin/README.md#distribution-and-telemetry) for the separate worker cache.

## Check your setup

Try a repeated prefix locally. For remote devices, check actual assignments in the [cluster guide](../DISTRIBUTED-INFERENCE.md).

[Communication profiles](../COMMUNICATION.md) · [Memory and performance](../PERFORMANCE.md) · [Troubleshooting](../TROUBLESHOOTING.md)
