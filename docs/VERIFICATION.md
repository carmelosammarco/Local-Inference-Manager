[LIM home](../README.md) / [All guides](../README.md#documentation) / Verification and limits

# Verification and limits

**Local Inference Manager 6.3.0 · LIM Worker 1.0.4** · [Release files](https://github.com/carmelosammarco/Local-Inference-Manager/releases/tag/lim-v6.3.0) · [Release workflow](https://github.com/carmelosammarco/Local-Inference-Manager/actions/workflows/release.yml)

## What is checked

| Component | Evidence | Scope |
|---|---|---|
| Plugin | Node regression tests, 7 Python tests, 30 loopback cases plus 16 automatic and manual budget checks and a separate Colibrì gateway isolation check | Request handling and integration behavior with test fixtures |
| Plugin updates | Stable release selection, skip and reminder persistence, integrity checks, offline handling, archive validation, parent/child process detection, cancellation, launch verification and a single bounded retry | Automated fixtures. Verify the complete quit and reopen cycle on a disposable Desktop profile before a public rollout. |
| Worker | Archive checks, isolated startup, inventory parsing, RPC HELLO, status and shutdown | Local pairing, exclusive access, busy state and release after disconnect |
| Distribution | [Build jobs](../.github/workflows/worker.yml) on macOS, Ubuntu and Windows | Full builds check native packaging and Windows installation. Reuse checks ancestry, build inputs and the five published binaries. |
| Release and site | [Build and release guide](BUILD.md) | Validate the plugin manifest, six package names and checksums, then check the public homepage and installation guide after deployment. |
| Dependencies | [Audit](../.github/workflows/audit.yml) and [license inventory](LICENSES.md) | Locked versions, bundled notices and source materials |

## Release checks for 6.3.0

- In an 8,192-token local context, recall a short code after about 3,000 input tokens. Switch between Splash and llama.cpp in the same chat and repeat with automatic output. Confirm a manually selected one-token cap still applies.
- Start Complete after Quick. Verify that stale results disappear and any recent memory exclusions are respected. Check the loaded model label when returning from Overview.

- Exercise **Quick** and **Complete** on a local llama.cpp MoE model. Confirm that the comparison never saves a candidate without review.
- Check an interrupted stream for duplicate output or tool calls. Verify that cached input cannot exceed the reported prompt size.
- After an update, open Overview and check the matching version and confirmation. Verify that the current recovery archive is retained.
- Compare the [manual overhead test](ENGINE-INTEGRATION.md) under the same runtime and workload. Use separate model tests for tokens per second.

## Verify a download

Download [SHA256SUMS](https://github.com/carmelosammarco/Local-Inference-Manager/releases/download/lim-v6.3.0/SHA256SUMS) from the same trusted release. It covers the plugin TGZ, Mac DMG, Linux DEB and AppImage, and Windows installer and portable ZIP. GitHub also provides source archives separately. Compare the chosen file with its own entry before installation.

## Check the experience on your hardware

1. Complete a [first conversation](INSTALLATION.md#first-conversation) on a local model. Check the selected engine, the loaded model and the response.
2. Switch models and ask about a detail from the previous turn. Check the tool set and [input breakdown](COMMUNICATION.md#check-the-result).
3. Stop the service and check that its status returns to idle. For persistence, check [cache evidence](PERFORMANCE.md#check-reuse) after restarting.
4. For distributed use, verify an actual assignment on the other computer. A loopback check cannot measure network performance.

The screenshots use interface components with demonstration data. They illustrate controls and do not establish benchmark results, hardware compatibility or model quality. [Run the local checks](BUILD.md).

---

[All guides](../README.md#documentation) · [Plugin reference](../plugin/README.md) · [Worker manual](../worker/README.md)
