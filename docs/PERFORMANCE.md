[LIM home](../README.md) / [All guides](../README.md#documentation) / Memory and performance

# Memory and performance

## Expert weights or chat history?

For a large local llama.cpp MoE model, open [Expert memory](engines/LLAMA-CPP.md#expert-memory). Test the same context and KV precision before comparing cache budgets. Look at first-token delay and full response time together. **Optimize for this Mac** runs only when requested. A direct SSD reader fetches model weights and does not restore your chat.

## Identify the slow part

| Symptom | First check | Change one thing |
|---|---|---|
| Long delay only on first use | Service startup and model loading | Load immediately before the session if memory allows. |
| Long delay before the first word on every turn | Input size and prefix reuse | Keep tools and instructions stable across related turns. |
| Slow generation after the first word | Active weights, swap, offload and remote transfers | Test a smaller model or reduce the working set. |
| Delay after a long conversation | Context use and compaction | Check the response reserve and summary strategy. |

## Terms you'll see in model profiles

| Term | What it means for a chat |
|---|---|
| Prefill | The engine processes the input before it starts generating. Large tool results can make this step slow. |
| Context window | Space shared by instructions, conversation history, tools and the reply. A larger window can require more memory. |
| KV cache | Stored attention keys and values let the model reuse work on earlier tokens. Lower precision can save memory and affect output quality. |
| Prefix reuse | A matching beginning of a request can reuse cached state. A change near the start can invalidate everything after it. |
| MoE | A mixture-of-experts model activates a subset of its expert weights for each token. Reading missing experts from storage can slow generation. |
| MTP and draft models | Multi-token prediction heads or a smaller companion model propose tokens for verification. Speed depends on how many proposals the main model accepts and how much verification costs. |

## Protect unified memory

The dashboard setting applies to all nine engines. Before startup, Balanced and Conservative can block a load after two critical readings 650 ms apart. During loading, **LM Studio and EXO report pressure only**. A running answer is never interrupted by this protection.

| Mode | During loading |
| --- | --- |
| Balanced (default) | Stop a supported load after at least four seconds of consecutive critical readings. |
| Conservative | Stop after two seconds critical, or at least four seconds high or worse with current swap up at least 512 MiB since the first sample (256 MiB for a memory-intensive model). |
| Monitor only | Keep warnings and measurements. Skip pressure-based refusals and cancellations, including the preflight block. |

If loading is blocked, close unused applications, review memory pressure and reduce the context or cache budget before retrying. Monitor only leaves the decision to you.

## Check reuse

1. Keep the model, build, template, tool set and context fixed. Send a multi-paragraph passage and ask for a short title.
2. In the same conversation, ask for a second title. Look for reported cached tokens or a prefix hit. Record time to first text separately from tokens per second.
3. For engines with **persistent** state, check the storage location and budget. Stop cleanly, restart with the same settings and try a matching prefix. Check for an explicit restore or hit. Speed alone cannot establish a cache hit.
4. Treat saved state as potentially sensitive. Inspect the engine's storage controls before clearing data. A new conversation can still share a static prefix.

A GGUF memory map, a cache of MoE expert weights, a KV cache and a saved conversation each store different data. Changing engines preserves chat history where Harness supplies it. The new engine may need to compute attention state again.

[Cache behavior by engine](../plugin/README.md#cache-behavior-by-engine) · [Persistent state setup](../plugin/README.md#enable-persistence-for-llamacpp-or-omlx) · [Reading delivery counters](../plugin/README.md#last-delivery)

---

[All guides](../README.md#documentation) · [Plugin reference](../plugin/README.md) · [Worker manual](../worker/README.md)
