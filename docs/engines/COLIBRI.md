[LIM home](../../README.md) / [Engine comparison](../../README.md#choose-an-engine) / Colibrì

# Colibrì

**First setup.** Use a complete build if you change model families. For a mixture-of-experts model, start with the native expert cache and check which Metal options the selected build exposes.

[Installation](../INSTALLATION.md) · [Library](../MODEL-LIBRARY.md) · [Upstream project](https://github.com/JustVugg/colibri)

## Configuration

Select the project containing `c/coli`, its `c` directory or the script itself. Set Python if needed. A complete build prepares the registered families even with an empty library. Selective compilation follows recognized families in the library and can require another build after adding a new architecture.

**Model layout.** Give each model its own directory within `LLMs`. Keep related files together. For a supported GGUF, refresh the catalog and use the import control to create the Colibrì metadata. Inspect the detected architecture before enabling acceleration. An adapter, a projector or an MTP sidecar alone is insufficient.

## Model profile and resource controls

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

## Conversation memory and prediction

Native mode leaves prefix handling to the build. Optimized and custom modes use adapter-specific controls. For `qwen36`, the custom prefix store accepts 64–4,096 MiB. For `deepseek_v4`, tune the minimum prefix (64–1,048,576 tokens), checkpoint count (1–4) and disk policy (disabled, prefixes or prompt end as well). Explicit environment overrides can take precedence. Keep **Engine KV Diagnostic** off for everyday use. Enable it briefly when checking a suspected miss, reload and inspect a new turn.

The managed MTP controls require a recognized `qwen36` head and a single KV slot. Automatic leaves the decision to Colibrì. Explicit activation checks the detected embedded, external or container head. The Metal path requires the compatible non-dense container case. Draft depth (0–7) is available with explicit CPU MTP. Keep the original weights when testing. A similarly named sidecar does not prove compatibility. Draft verification costs time, so acceptance rate and end-to-end time matter more than the number of proposed tokens.

Use **Performance** to check the actual backend, compare Metal expert budgets or test MTP where offered. Comparisons generate real requests and can reload the model. Wait for restoration and verify the original profile after stopping. **Optimize for this Mac** suggests values for review. Apply them manually. Export the engine and individual model profiles separately before experiments.

## Check your setup

Compare the same prompt with a single change to the expert cache. Record memory pressure and generation speed separately.

[Communication profiles](../COMMUNICATION.md) · [Memory and performance](../PERFORMANCE.md) · [Troubleshooting](../TROUBLESHOOTING.md)
