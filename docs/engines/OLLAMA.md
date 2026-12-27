[LIM home](../../README.md) / [Engine comparison](../../README.md#choose-an-engine) / Ollama

# Ollama

**First setup.** Choose a model already installed in Ollama. Decide how long it should stay resident between turns.

[Installation](../INSTALLATION.md) · [Library](../MODEL-LIBRARY.md) · [Upstream project](https://github.com/ollama/ollama)

## Configuration

Install the `ollama` executable and download a model in Ollama. Check the native library first. If you have configured a custom archive, verify that it contains the models you expect before refreshing. LIM starts `ollama serve` directly in the background with cloud use disabled for that process, one resident model and one request at a time. Stop an independently running server before asking LIM to own the same port.

| Setting | Range or choice | Practical effect |
|---|---|---|
| Batch | 1–2,048 | Larger prompt batches can improve prefill while raising peak memory. |
| CPU thread | 1–128 | Controls CPU parallelism. Leave headroom for the desktop. |
| Release after | 0–1,440 minutes | Zero keeps the model resident until shutdown. Use a short positive timeout to reclaim memory between tasks. |
| Flash Attention | Auto, On, Off | Use Auto first. Check runtime support before forcing a choice. |
| KV precision | F16, Q8_0, Q4_0 | Start at F16. Quantized caches require compatible attention support. Do not force Flash Attention off with quantization. |

Keep-alive can avoid reloading weights between messages. A resident model alone does not establish that the matching prompt was reused. Check the engine counters after a follow-up.

## Check your setup

Run two short turns close together. Check residency after the keep-alive period before increasing it.

[Communication profiles](../COMMUNICATION.md) · [Memory and performance](../PERFORMANCE.md) · [Troubleshooting](../TROUBLESHOOTING.md)
