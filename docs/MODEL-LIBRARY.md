[LIM home](../README.md) / [All guides](../README.md#documentation) / Model Library

# Model Library

The shared library lets multiple engines read one copy of the weights. Each engine keeps its own profile, build checks and caches. App integrations use their own catalogs.

[<img src="assets/screenshots/lib.png" width="100%" alt="Model Library with format and feature filters and per-engine status for a GGUF">](assets/screenshots/lib.png)

## Add weights

Open **Overview → Storage & paths** to check the shared location. Use **Shared model library → Change** to switch model storage alone. The following example uses the default layout.

```text
~/LIM/
├── Engines/
└── LLMs/
    ├── my-gguf/
    │   └── model.gguf
    └── my-mlx/
        ├── config.json
        ├── tokenizer.json
        ├── model.safetensors.index.json
        └── model-00001-of-00002.safetensors  … and all remaining shards
```

Include the tokenizer assets supplied with the model and its index when sharded. Keep split GGUF files together. For Colibrì, separate each quantization into its own folder. A DFlash2 companion belongs in a dedicated subfolder. Finish downloads before refreshing.

## Read the status

Expand **Model Library**, select **Refresh library** and open the model row. Filter by format first, then combine feature filters. Safetensors is a storage format. Only an appropriate configuration and complete weights can establish MLX compatibility.

| What you see | Next step |
|---|---|
| Available · Load to verify | The catalog or a local EXO card identifies a candidate. Start the engine and select the model in chat. With deferred loading, send a message. Refresh after a successful load. |
| Ready | A successful load was recorded with this build. Select the model in chat. It may currently be off. |
| Setup needed | Read the instruction in that engine's tile. Stop the active service before preparing weights. An incomplete download must finish first. |
| Unsupported | The current scanner excludes this combination. Use another compatible engine or a different model format. |
| Check compatibility | Recognition is still uncertain. Refresh metadata and available catalogs, then follow the engine hint. This button sends no prompt and starts no server. |

**Ready** is recorded separately for each file and build. **Loaded** in chat describes the current service. With deferred loading, send a message before checking verification again.

## Which refresh do I need?

| What changed | What to use |
|---|---|
| You copied files into the shared folder | **Refresh library** checks the files on disk. |
| You downloaded a model through an app | **Service → Update catalog** asks the engine which models it can offer. Start Ollama or LM Studio first. |
| The engine lists a model but Harness does not | Check **Connect to Harness** for the provider, then **Synchronize models** to update the picker. |

## Share weights across engines

- **GGUF → llama.cpp and Colibrì.** Check llama.cpp first. If offered, stop the service and prepare the folder for Colibrì. Metadata belongs with the original weights. [Preparation details](../plugin/README.md#prepare-a-gguf-for-colibrì).
- **MLX → oMLX and EXO.** Use a complete MLX folder. If EXO needs a card, choose **Prepare for EXO**. Supply the exact published repository ID only when identification needs help. Check the imported model on the chosen cluster. [EXO mapping and persistence](../plugin/README.md#share-an-mlx-model-with-exo).
- **GGUF or MLX → Splash.** Verify the model family and its companion in **Service**. [Match a DFlash2 draft](engines/SPLASH.md).

LIM checks metadata when idle and reuses a local index. Open the picker again after a file change or refresh manually. **Compare weights** reads candidate weights to compare hashes. Identical weights can still have different templates, tokenizers or profiles. Deleting a shared folder affects every engine using it. [Inspect duplicate candidates](../plugin/README.md#compare-possible-duplicates).

---

[All guides](../README.md#documentation) · [Plugin reference](../plugin/README.md) · [Worker manual](../worker/README.md)
