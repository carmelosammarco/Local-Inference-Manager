[LIM home](../README.md) / [Documentation](../README.md#documentation)

# Diagnose a slow request

| Symptom | First check | Next step |
|---|---|---|
| Loading model | Memory pressure and swap | Close unused applications or reduce the profile context |
| Processing prompt | Input size, tool definitions and prefix changes | Compare a short follow-up with unchanged settings |
| Receiving response | Last observed progress and partial text | Inspect output before retrying. Check for completed tool effects |
| Context almost full | Remaining window vs requested reply | Compact the conversation or choose a larger supported context |
| No SSD evidence | Runtime counters after clean restart | Follow the [cache check](CACHE-EXPLAINED.md) |
| Conflicting status | Active model vs selected profile | Reopen Overview and verify the service before sending |

The progress phase describes the last event observed by LIM. It cannot distinguish an internal GPU stall from an engine still computing. A long pause alone does not trigger a replay.

Record versions, format, quantization, profile, context, cold or warm start and whether tools were enabled. Remove private text, addresses and keys. See [troubleshooting](TROUBLESHOOTING.md).
