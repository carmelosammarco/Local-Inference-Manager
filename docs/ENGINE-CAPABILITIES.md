[LIM home](../README.md) / [Documentation](../README.md#documentation)

# Engine capabilities

Choose a runtime for your files and constraints. Features depend on the exact build, model and profile. A catalog entry alone does not prove that the weights will load.

| Engine | Start with | What to verify |
|---|---|---|
| [Colibrì](engines/COLIBRI.md) | Compatible GGUF or native weights | CPU or Metal path, expert budget and MTP |
| [llama.cpp](engines/LLAMA-CPP.md) | GGUF | Local expert cache and KV precision, or RPC placement |
| [oMLX](engines/OMLX.md) | MLX folder | RAM blocks, SSD persistence and optional Metal kernels |
| [Splash](engines/SPLASH.md) | Supported GGUF or MLX target | Matching DFlash2, draft acceptance and SSD restores |
| [EXO](engines/EXO.md) | EXO catalog or prepared MLX entry | Node role, saved instance and placement |
| [Ollama](engines/OLLAMA.md) | App library | Loaded model and active context |
| [LM Studio](engines/LM-STUDIO.md) | App library | Runtime, model definition and reasoning support |
| [Unsloth Studio](engines/UNSLOTH.md) | Studio library | Local authentication and Harness tool ownership |
| [Strata](engines/STRATA.md) | Desktop library | Memory during loading, active context and optional MTP |

Use [Model Library](MODEL-LIBRARY.md) for shared weights. App catalogs stay separate. Check [diagnostics](DIAGNOSTICS.md) before changing settings.
