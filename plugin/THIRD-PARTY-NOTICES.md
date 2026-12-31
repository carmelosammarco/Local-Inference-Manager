# Local Inference Manager 6.3.0 — third-party notices

[Plugin manual](README.md) · [Worker distribution](WORKER-AUDIT.md) · [License](LICENSE)

## Code included in this archive

The original LIM plugin is licensed under Apache-2.0. See LICENSE and NOTICE.
The generated JavaScript bundle `drivers/rpc-deps.js` contains third-party software used for discovery and pairing. Preserve its embedded notices and distribute [the complete dependency notices](drivers/RPC-NOTICES.txt) with it. The notice file lists 28 entries under MIT, BSD-3-Clause, 0BSD and Apache-2.0, including bonjour-service, multicast-dns, selfsigned, ASN.1 libraries, tslib and reflect-metadata. The original terms continue to apply to each component. A listed dependency may contribute only part of its code to the bundle.

## Separately obtained software

These links identify upstream projects. No rights to their names, marks, model weights, runtimes or installers are granted by the LIM license. Check the actual release, dependencies and applicable service terms before repackaging anything.

- [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) supplies the host and UI environment.
- LIM can prepare user-selected source builds of [Colibrì](https://github.com/JustVugg/colibri), [llama.cpp](https://github.com/ggml-org/llama.cpp), [oMLX](https://github.com/jundot/omlx), [EXO](https://github.com/exo-explore/exo) and [Splash](https://github.com/incoai/splash). Local build steps and any changes to downloaded code are subject to the selected upstream terms. Review modifications and preserve notices if sharing a build.
- [Ollama](https://ollama.com/), [LM Studio](https://lmstudio.ai/app-terms), [Unsloth Studio](https://github.com/unslothai/unsloth) and [Strata](https://github.com/Niko1221/Strata) are installed separately. LIM does not supply their applications. An upstream repository license may differ from terms for desktop software, cloud services or runtime downloads.
- Model repositories, tokenizers and DFlash2 checkpoints have their own permissions. Check each model card and license.
- The standalone LIM Worker installers are separate artifacts. See [the Worker distribution guide](WORKER-AUDIT.md) before considering redistribution. The plugin's LICENSE does not cover the installed Worker bundle as a whole.

Project names identify interoperability. No upstream endorsement is implied.
