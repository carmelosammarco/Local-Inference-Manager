[LIM home](../README.md) / [All guides](../README.md#documentation) / What reaches the model

# What reaches the model

A chat turn has a cost before the first word appears. The engine reads instructions, history, available tools and results. Choose the smallest tool set that can complete the task. This filtering applies to the **Local Inference Manager** preset.

## Choose a profile

Open the gear in chat, choose **Manage → Assistant**, select a profile and save. Check the model override if the next turn behaves differently.

| Assistant profile | Tool set | Practical example |
|---|---|---|
| Quick chat | None | Explain an algorithm or review code pasted into chat. |
| Essential files | Read, write and edit | Update a known Markdown file without access to the shell. |
| Development | File tools, search and terminal | Find an implementation, change it and run its tests. |
| Custom | Your chosen switches | Enable reading and search for a review with no edits. |

[<img src="assets/screenshots/assistant.png" width="100%" alt="Per-model assistant settings, tool selection and compaction strategy">](assets/screenshots/assistant.png)

## Follow a request

Colibrì also provides **Chat only** to change the tool set alone. Its **Quick chat** shortcut requests disabled reasoning, light context, continuity, stable slot affinity and compact descriptions. Check individual switches after choosing a shortcut. Disabling a tool prevents offering it on future requests. Previous messages and results can still be part of the chat.

- **Instructions and titles.** LIM keeps its static prefix stable where possible and avoids adding a changing timestamp or session ID. Rename a chat from the Harness sidebar. Automatic title generation is suppressed on the managed path to avoid a separate inference.
- **Tool descriptions and reminders.** Compact descriptions reduce repeated input. Unneeded runtime reminders, including those for disabled Computer Use, can be filtered. Turning on tools changes the prompt and can invalidate prefix reuse.
- **Files and selections.** Refer to a specific path and section. Avoid pasting the whole repository. An enabled read tool can still return a large result.
- **Reasoning.** Off asks a compatible engine and template to suppress thinking. A hidden trace or missing counter cannot establish that the model skipped it.
- **Long replies.** For automatic continuation, enable it, leave the response limit unset and use a plain text request with tools and thinking off. A reported length stop can trigger up to two extra calls if context remains. Check the result before repeating any file operation.

## Keep the conversation useful

The context window must hold instructions, the conversation, tool schemas, results and new output. A larger response ceiling leaves less room for history. A larger context can cost more memory. Choose the smallest window that comfortably fits the task and check the matching window in Harness after changing it.

**Switching models in a conversation** · A loaded model can differ from the model that answered the previous turn. When Harness reports that difference, **Next turn** identifies the selected destination. After a dashboard switch, **Loaded** can identify the resident model while Harness still points to another provider. Select the model in chat to confirm the destination. With automatic linking enabled, selecting an unregistered entry asks LIM to synchronize the catalog. The history stays in the chat. A new model may need to process that history again. If a switch fails, check the selected model before retrying.

In the LIM preset, the per-model compaction policy accounts for the margin Harness keeps for summaries. For an 8,192-token window, reserving 1,366 tokens leaves at least 1,024 usable summary tokens after that margin. Smaller windows scale the summary budget down. These limits do not increase the configured context or change other presets.

| Strategy | Additional model work | When to choose it |
|---|---|---|
| Local | JavaScript prepares the historical summary. No summary inference on the managed path. | Start here to minimize background work. |
| Automatic | Tries local reduction first. Can request a targeted prose summary if necessary. | Older assistant explanations dominate the chat. |
| Native | Harness controls summarization and can call the model. | You want Harness's own compaction behavior. |
| Follow the engine | Inherits the engine preference where offered. | Keep chat overrides aligned with the engine. |

If a long debugging session has been compacted, ask the model to read the current file again before editing it. A summary can retain the decision to change a function and omit individual lines of its implementation.

## Why a long chat can leave little room for a reply

Harness can set a very small reply budget before LIM removes unused instructions and tools. For an ordinary text turn with a confirmed automatic budget, LIM recalculates the allowance from the filtered request. A one-token limit alone never authorizes an increase. Manual caps, ambiguous limits, structured output and tool calls keep their constraints.

If the engine still reports a length stop after one visible token, eligible automatic continuation can retry the same prompt once when measured space permits. LIM only appends text if the new answer starts with the exact fragment already displayed. If it differs, the original fragment stays visible. Check the context and response limit before retrying. This safeguard does not replay a failed tool call.

## Check the result

Look at **Performance → Input breakdown** after sending a request. The bars measure serialized UTF-8 bytes. They help identify a large tool result or instruction block. Use the engine's token counters when available for token counts. A missing measurement is unknown.

[Output budget and continuation](../plugin/README.md#response-budget-and-continuation) · [Compaction rules](../plugin/README.md#compaction-under-pressure) · [Cache reuse](PERFORMANCE.md)

---

[All guides](../README.md#documentation) · [Plugin reference](../plugin/README.md) · [Worker manual](../worker/README.md)
