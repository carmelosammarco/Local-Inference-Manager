[LIM home](../README.md) / [Documentation](../README.md#documentation)

# How LIM handles a turn

1. **Harness** selects a chat, LIM mode and local model. Other modes keep their own request behavior.
2. **Manager** coordinates the active service, requested model, startup checks and handoffs. The selected profile may differ from the loaded profile until a reload.
3. **Request boundary** applies the communication policy to eligible turns. It preserves ambiguous input, fingerprints comparable prefixes and budgets space for output.
4. **Engine driver** translates the request into the supported local protocol. Each engine controls its native allocation and reuse.
5. **Response path** forwards output and collects available usage. An explicit length stop can qualify for bounded continuation. A broken stream is a separate failure.

The budget estimator uses up to six recent numeric ratios for the current matching group. It separates structured endings, model, context, thinking and tool presence. Three comparable samples are required. Media turns do not train it. It is an estimate, not the native tokenizer.

The visible dashboard slows idle polling to at most 30 seconds between normal checks. Pending RPC pairing has a faster cadence. Background engine management, user actions and update checks have separate schedules.

[Communication controls](COMMUNICATION.md) · [Integration checks](ENGINE-INTEGRATION.md) · [Data handling](PRIVACY.md)
