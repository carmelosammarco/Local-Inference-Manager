[LIM home](../README.md) / [Documentation](../README.md#documentation)

# Engine integration checklist

Read the existing driver, profile defaults, manager lifecycle and local request boundary. Keep app-owned catalogs independent from the shared model library. Probe features for the selected executable and preserve user overrides.

## Regression cases

- Test absent installation, empty catalog, unsupported weights and an external session. Never assume an arbitrary listener belongs to LIM.
- Exercise start, failed load, same-chat switch, stop and restart. Confirm the previous engine releases resources and selected state agrees with the loaded model.
- Test tools off and on, reasoning, a normal stop, a length limit and an interrupted stream. Check that tool calls are not duplicated.
- Compare cold and warm requests. Record missing counters as unknown. Validate disk reuse separately if supported.

Use [Build from source](BUILD.md) and [Verification](VERIFICATION.md). From the plugin source run **node tests/overhead.mjs** for synthetic request overhead. It requires no engine. Do not compare these numbers with inference throughput.
