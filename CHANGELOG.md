# Local Inference Manager 6.2.0 and LIM Worker 1.0.3

[Project and guides](https://github.com/carmelosammarco/Local-Inference-Manager) · [Installation](https://github.com/carmelosammarco/Local-Inference-Manager/blob/main/docs/INSTALLATION.md) · [Worker manual](https://github.com/carmelosammarco/Local-Inference-Manager/blob/main/worker/README.md)

## Local Inference Manager 6.2.0

### Model switching and calibration

- Allow for the Harness summary margin when switching models in the LIM preset. Distinguish the next chat selection from the previous turn.
- Show temporary trial settings, preserve partial results and explain exclusions. Limit automatic trials for models that fill or exceed physical RAM.

### Local MoE models in llama.cpp

- Refresh the catalog to discover expert counts, layer depth and complete split GGUF sizes.
- Choose Automatic, Standard or Custom for each model. Control Metal cache size, host layers, CPU misses, direct SSD reads and warmup.
- Run **Optimize for this Mac** on demand. Review the recommendation before saving. Check reported cache size and final reader counters in Performance.
- RPC stays independent. Dense models keep normal placement. LIM Worker remains at 1.0.3.

[Expert memory guide](https://github.com/carmelosammarco/Local-Inference-Manager/blob/main/docs/engines/LLAMA-CPP.md#expert-memory)

Install the compressed plugin TGZ in DeepSeek Harness on an Apple silicon Mac. Select among nine local engines, manage shared model folders, tune chat profiles and inspect memory use. The plugin includes a llama.cpp RPC donor role for a second Mac with Harness.

## LIM Worker 1.0.3

Use the standalone Worker to offer resources to a paired Mac without installing Harness on the donor. Choose the Apple silicon DMG, Linux x86-64 DEB or AppImage, or Windows x64 installer or portable ZIP. The Worker uses RPC protocol 12.0.0 and accepts one coordinator at a time.

Compare the selected download with SHA256SUMS. The Worker is optional for single-machine inference. Engines and model weights are obtained separately.
