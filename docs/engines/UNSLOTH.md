[LIM home](../../README.md) / [Engine comparison](../../README.md#choose-an-engine) / Unsloth Studio

# Unsloth Studio

**First setup.** Use a model downloaded in Studio. Keep the local API key private and let Harness handle tools.

[Installation](../INSTALLATION.md) · [Library](../MODEL-LIBRARY.md) · [Upstream project](https://github.com/unslothai/unsloth)

## Configuration

Finish downloading the desired weights in Studio and close any competing session. Verify the `unsloth` CLI, refresh the native catalog and choose the base model. The managed service uses the installed runtime and local Hugging Face library in offline mode for inference. Draft models and auxiliary files are not independent chat candidates.

**Authentication.** Automatic mode uses a separate Studio profile. LIM starts the equivalent of `unsloth studio --api-only --disable-tools -H 127.0.0.1 -p 8888` with the configured port. Let LIM launch it. A second manual process can occupy the port. LIM initializes a random password through the environment, checks the managed process and listener, then creates and verifies a dedicated API key. It reuses the key and can replace a rejected automatic key after HTTP 401.

In **Service → Authentication**, reveal the key for 15 seconds, copy it, verify it or rotate it with confirmation. Rotation verifies the replacement before revocation. Use **Verify** if revocation is pending. A copied key remains on the clipboard. With Studio stopped, **Use existing key** selects the regular account. LIM checks that key at the next start and leaves manual rotation to you. **Back to automatic** removes LIM's manual copy and returns to the dedicated profile.

> **Private credentials.** The default file is `~/.dsh/lim-unsloth/credentials.json` in the Harness profile. It stores the dedicated password, automatic key and any manual key in plain text. The directory uses mode 700 and the file 600. There is no Keychain encryption. Protect the account and backups. Credentials survive plugin removal. Keep the profile database and its credentials together. Never include them in a support archive.

**Inference.** Studio's own tools are disabled so Harness remains in charge of tool execution. **Speculative decoding** accepts Off, MTP, n-gram, MTP + n-gram, DFlash or DSpark. The selected engine and model must support the method and any required draft assets. Start with Off. MTP proposes future tokens from a compatible head, n-gram uses repeated patterns, and the draft methods require compatible resources. **Proposed tokens** accepts 1–16. More proposals can cost more to verify. **Top K** accepts 1–1,024 and **Min P** accepts 0–1 in steps of 0.01. These filter candidate tokens. If loading fails, disable speculation before changing other variables.

## Check your setup

Send a plain chat request first. If authorization fails, verify the local service and credentials before changing the model.

[Communication profiles](../COMMUNICATION.md) · [Memory and performance](../PERFORMANCE.md) · [Troubleshooting](../TROUBLESHOOTING.md)
