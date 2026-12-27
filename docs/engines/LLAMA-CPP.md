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

## Persistent GGUF state

[llama-server](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md)'s disk cache is experimental. LIM checks the options exposed by the selected build before starting it. If missing, select Temporary or update the build. The oMLX configuration is not touched.

- **SSD limit** accepts 128–65,536 MiB. Auto requests 4,096 MiB per variant. Allow another 512 MiB of RAM for the prompt cache in persistent mode.
- **Minimum prefix** accepts 32–65,536 tokens below the context size. Auto uses 128. This controls disk reuse separately from the runtime reuse threshold. Very small thresholds can lead to unnecessary reads.
- **Expiration** accepts 1–365 inactive days. Auto leaves expiry unset. Checks run on the next persistent start.
- Build, file metadata including shards, context, KV precision, attention, thinking and RPC layout can change the cache identity. Clear obsolete variants after manual weight changes. See [RPC distribution](../../plugin/README.md#distribution-and-telemetry) for the separate worker cache.

## Check your setup

Try a repeated prefix locally. For remote devices, check actual assignments in the [cluster guide](../DISTRIBUTED-INFERENCE.md).

[Communication profiles](../COMMUNICATION.md) · [Memory and performance](../PERFORMANCE.md) · [Troubleshooting](../TROUBLESHOOTING.md)
