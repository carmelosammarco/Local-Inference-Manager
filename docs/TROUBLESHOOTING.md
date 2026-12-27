[LIM home](../README.md) / [All guides](../README.md#documentation) / Troubleshooting

# Troubleshooting

Start with the engine card, then inspect **Service** and the model status in chat. Note the exact error before restarting.

| What you see | Next action |
|---|---|
| Engine missing | Check the application or selected executable in [Installation](INSTALLATION.md). For a source engine, verify a build is selected. |
| Empty catalog | Confirm the correct app library or folder, refresh the [Model Library](MODEL-LIBRARY.md) and synchronize the engine catalog. |
| Model selected but idle | Check deferred loading. Send a short message in the LIM preset. Verify the provider [gateway address](../plugin/README.md#provider-addresses). |
| Load refused | Read the warning, check [memory pressure](PERFORMANCE.md) and reduce the working set. Check the port owner before stopping any service. |
| Splash cannot find a draft | Compare the family, draft configuration and files with the [matching rules](engines/SPLASH.md#draft-matching-and-storage). |
| EXO resumes a different model | Inspect the [saved launch](../plugin/README.md#resume-exo-after-a-restart) and cluster activity before replacing it. |
| Reply cut short | Check remaining context, explicit output limits and [continuation eligibility](../plugin/README.md#response-budget-and-continuation). Verify files before repeating a tool call. |
| Worker visible but idle | Verify selection, protocol and actual layer assignment in [RPC troubleshooting](../plugin/README.md#rpc-troubleshooting). |

## Share a useful report

Include the LIM version, engine build, chip, memory, model format, profile and smallest reproducible request. Remove keys, pairing codes, private paths, network identifiers and conversation content. [Review backups](../plugin/README.md#preferences-exports-and-backups) before changing folders.

---

[All guides](../README.md#documentation) · [Plugin reference](../plugin/README.md) · [Worker manual](../worker/README.md)
