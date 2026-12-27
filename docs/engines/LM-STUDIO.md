[LIM home](../../README.md) / [Engine comparison](../../README.md#choose-an-engine) / LM Studio

# LM Studio

**First setup.** Use the existing LM Studio library and check the matching MLX or GGUF runtime. Prefer llmster for a headless session.

[Installation](../INSTALLATION.md) · [Library](../MODEL-LIBRARY.md) · [Upstream project](https://lmstudio.ai/docs)

## Configuration

LIM requires `lms` and prefers the headless **llmster** daemon. If it is unavailable or fails to start, LIM can try the installed desktop application when process ownership and the port allow. A running external session can block startup. Finish its work and close it in the application that owns it. A different HTTP port alone cannot resolve competing runtime ownership.

- **Batch of evaluation** accepts 1–2,048. Lower it if prompt processing causes memory spikes.
- **Flash Attention · GGUF** and **KV cache on GPU · GGUF** are runtime-specific toggles. GPU placement changes where attention data lives. It does not select a lower precision. MLX uses its own implementation.
- **LM Studio Compatibility** is optional. Start LM Studio from LIM, choose **Service → Update catalog**, select the exact model in **Models**, then click **Compatibility check**. LIM reads the local [models endpoint](https://lmstudio.ai/docs/developer/rest/list) without generating text, downloading weights or editing metadata.
  - **Thinking Off is available** means the model advertises `off`. When Thinking is disabled in LIM, the adapter requests `reasoning_effort: "none"`. The server decides how to apply the request.
  - **This model does not list Off** means other levels were reported. LIM does not force an unsupported Off value.
  - **No reasoning options reported** means the server did not supply a usable list. This alone cannot tell you whether the model reasons.
  - You can chat in all three cases. If needed, review the model and selected runtime in LM Studio, refresh the catalog and repeat the check. This check leaves your existing model cards unchanged.
- **Headless setup** shows optional installation instructions. Detecting the `lms` command alone does not establish that llmster is installed. LIM checks [daemon status](https://lmstudio.ai/docs/cli/daemon/daemon-status) before startup. A server error after a successful launch does not trigger a second desktop session.
- **MLX startup errors** can come from the runtime, a missing component, an unsupported processor or memory pressure. Check `lms runtime ls` and the selected package. An unverified runtime means LIM could not establish the version. Do not delete weights to repair a runtime.
- **Stop** unloads the managed model and checks process ownership before shutting down llmster. Wait for the port to be released. A desktop confirmation can require attention. LIM avoids forcibly terminating an unrelated app.

## Check your setup

Confirm that the runtime loaded the intended model. Check reported reasoning support before relying on a switch.

[Communication profiles](../COMMUNICATION.md) · [Memory and performance](../PERFORMANCE.md) · [Troubleshooting](../TROUBLESHOOTING.md)
