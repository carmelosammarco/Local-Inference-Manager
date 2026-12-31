# Local Inference Manager 6.3.0

## What changed

- Recalculate verified automatic text budgets after filtering. Recover eligible one-token cutoffs without joining unrelated replies.
- Show a loaded model during dashboard handoff and allow catalog synchronization from chat when enabled.
- Carry recent llama.cpp memory exclusions across comparisons and separate stored Splash cache size from measured reuse.

- Compare llama.cpp expert memory settings in one or three rounds. Review the timing range and memory exclusions before choosing what to save.
- Distinguish SSD prefix restores from unspecified reuse in Splash. Watch the current request phase during prolonged silence.
- Reduce repeated input processing, library lookups and idle dashboard checks. Preserve partial output if a stream breaks.
- Confirm plugin startup in Overview after an update. Keep the current recovery pair and skip unverified archives during cleanup.

## Installation

Install the plugin TGZ in DeepSeek Harness or check the version badge in LIM 6.2.1 or later. Open Overview after restart to verify the version. Existing model libraries and manual profiles stay in place.

LIM Worker remains at 1.0.4. No Worker upgrade is required for 1.0.4 users. Use SHA256SUMS to verify downloads.
