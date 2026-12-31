[LIM home](../README.md) / [Documentation](../README.md#documentation)

# Tune for this Mac

## Compare llama.cpp expert budgets

1. Load a saved local MoE profile with GPU layers, a bounded expert-cache build and thinking off. Disable RPC and finish other requests.
2. Under **Optimize for this Mac**, choose **Quick** for a first pass. The model reloads for each candidate and the active prompt cache may be replaced.
3. Choose **Complete** for close results. Each candidate gets three rounds. Each round runs a warm-up, a short story and a coding task. No conversation is used. Each timed duration is scaled to 40 output tokens including first-token delay. Startup time is excluded.
4. Compare the median round time, range, average TTFT and swap growth. High pressure or more than 256 MiB swap growth excludes a candidate. Severe pressure or swap growth can stop the run and leave the engine unloaded.
5. The first eligible result remains preferred until another is more than 3% faster. Treat the range as a noise check. **Use recommendation** only edits the form. Review and save explicitly.

The trial has a ten-minute time limit. Interrupted comparisons cannot recommend a partial winner. Confirm your normal workload separately, especially with larger contexts. [Full llama.cpp settings](engines/LLAMA-CPP.md).
