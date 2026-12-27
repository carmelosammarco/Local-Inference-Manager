[LIM home](../../README.md) / [Engine comparison](../../README.md#choose-an-engine) / oMLX

# oMLX

**First setup.** Select a complete MLX folder. Start with the standard MLX path and set a disk budget if you want to keep cache blocks between sessions.

[Installation](../INSTALLATION.md) · [Library](../MODEL-LIBRARY.md) · [Upstream project](https://github.com/jundot/omlx)

## Configuration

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

## Check your setup

Compare repeated turns and a clean restart. Check the cache counters before attributing a speed change to SSD reuse.

[Communication profiles](../COMMUNICATION.md) · [Memory and performance](../PERFORMANCE.md) · [Troubleshooting](../TROUBLESHOOTING.md)
