[LIM home](../README.md) / [Documentation](../README.md#documentation)

# Understanding cache reuse

| Mechanism | Reuses | Useful evidence |
|---|---|---|
| Prompt prefix or KV cache | Computation for an unchanged token prefix | Cached input tokens on the next turn |
| Persistent prompt cache | Compatible blocks saved across restarts | A runtime restore counter tied to that request |
| MoE expert cache | Frequently routed weights | Reported allocation, hits or misses where available |
| OS file cache | Recently read pages | File activity alone cannot identify prompt reuse |

## A two-turn check

1. Keep the model, profile, tools and conversation fixed. Ask for a short summary of a non-sensitive passage.
2. Ask for one more detail without pasting the passage again. Compare prompt tokens, cached tokens and time to first token.
3. For an SSD test, stop cleanly and restart the same compatible profile. Ask a follow-up in the same conversation. Check the **first** request after restart.

Splash reports an SSD restore in the chat receipt only when the positive disk count fits the reported cached input. **Reuse · source unknown** means the engine did not establish the source. Missing counters do not mean zero reuse. Faster responses alone prove neither a cache hit nor a disk restore.

Changed instructions, templates, tools or compacted history can break the shared prefix. See [communication](COMMUNICATION.md) and [performance](PERFORMANCE.md).
