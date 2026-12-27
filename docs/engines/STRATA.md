[LIM home](../../README.md) / [Engine comparison](../../README.md#choose-an-engine) / Strata

# Strata

**First setup.** Prepare the model in Strata Desktop first. Leave MTP off for a baseline and review the active launch settings.

[Installation](../INSTALLATION.md) · [Library](../MODEL-LIBRARY.md) · [Upstream project](https://github.com/Niko1221/Strata)

## Configuration

**Read the running model in Models or Performance.** The editable form is your next configuration. **Launch settings** describes the running profile, so an unsaved edit does not change it. **Desktop default** means LIM left that option to the prepared profile. **Reported by Strata** shows evidence from this run only. **Not reported** means the log supplied no matching evidence. Stopping or switching the model clears the active view.

| Control | How to interpret it |
|---|---|
| Prompt checkpoint limit | Single-chat requests a limit of one. The last logged prompt can still have zero checkpoints. A count of one alone does not establish reuse. |
| Inactive chat cache | An explicit off request and a confirmed shutdown are separate. Desktop may also disable this cache when memory is tight. The active prefix may still be reusable. |
| Shared expert slots | A Metal bypass takes precedence over a requested slot count. This setting does not control the Metal window. |
| Prefill chunk | The requested token count and the number of Metal kernel rows describe different things. |
| Free VRAM at load | A startup sample reported by Strata. Check Mac memory pressure separately for current system conditions. |

**Example for one conversation.** On a 24 GiB Mac under memory pressure, try a 4,096-token context, Single-chat cache on, Thinking and MTP off, Continue long answers on, and Auto for expert slots and prefill. Keep Balanced protection. This is a per-model starting point, not a universal preset. A smaller context leaves less room for history and output. If macOS still slows down, try smaller weights.

**Check actual reuse.** Send two turns without reloading. Open Performance. A last logged prompt with 439 input tokens, 406 reused and 33 processed reused about 92.5% of that prompt. This example comes from a previous run. A session-wide cache percentage can differ. The last logged prompt can lag the UI or represent only one call of a multi-call turn. LIM reads counters during existing inspections and stores no prompt text in this summary.

**Reading the indicators.** Active or confirmed means LIM has engine evidence. Requested means the setting was passed to the engine. Automatic leaves the choice to the engine. Unavailable means a specific control cannot be used or a selected backend explicitly bypassed it. Unreported data is not zero. Check **Performance** after a request for Flash Attention and KV precision where exposed. A reported precision takes precedence over a requested value.

**Metal memory.** Strata may map experts directly from GGUF while ignoring the shared expert cache. When the current engine explicitly reports that bypass, LIM hides the empty slot override and leaves existing overrides editable so you can clear them. Expert mapping alone does not establish how many slots are resident. Free memory at load is the engine's own startup reading, not current free Mac RAM. Kernel rows are not proof that the prefill value was applied. Memory pressure may prevent parking inactive conversations even while the active prefix remains usable.

**Optional single-chat cache.** Under **Models → Advanced settings**, turn on **Single-chat cache** and save. LIM asks Strata Control to verify the selected profile, checks the installed Metal component for both native options, then uses a private launch copy with `--prompt-cache 1` and `--conversation-cache-mib 0`. One prompt checkpoint is requested. Parking inactive chats is disabled. Switching chats or revisiting earlier prompts may require more processing. Neither chat history nor the Desktop model is edited. Disabled by default. If verification fails, leave it off and update the catalog. No memory savings or latency improvement are assumed from the flags alone.

**Per-model resources** · In the Metal profile, Auto keeps the values prepared by Desktop. In Advanced, **Expert cache** accepts a slot count from zero up to the prepared value. Slots are expert blobs, not MiB. **Prefill** requests a prompt chunk size from 128 to 8192 tokens in powers of two within the context. Smaller chunks may save temporary memory at the cost of more passes. Both controls appear only for matching native profile flags. Memory mapping follows Desktop. LIM edits a private launch copy, checks the current profile again before launch and leaves Desktop files intact. Reset overrides to Auto after switching to an incompatible profile. Requested values do not prove GPU residency or a speed increase.

Strata Desktop manages downloads, model preparation and Metal components. LIM runs the bundled control CLI in the background. The two applications use the same prepared weights. LIM creates a private launch profile for each run, so a change in LIM does not change the default in Desktop.

## First connection

1. Install [Strata Desktop](https://github.com/Niko1221/Strata/releases) on Apple silicon. Use Desktop to download a supported **Metal** model and wait for preparation and component installation to finish. A loose GGUF in another library is insufficient. Verify that Desktop can load the model, then quit it with **⌘Q**. Closing a window may leave a session running.
2. Open **Strata → Manage → Installation**. LIM checks the application bundle in `/Applications` and `~/Applications`. If needed, select `Strata.app/Contents/Resources/control/bin/strata` manually. In Finder, use **Show Package Contents** to locate it. The launcher can work even if Terminal reports `command not found`. No global installation or shell changes are required.
3. In **Service**, select **Update catalog**. LIM asks the CLI for installed models and checks each local run profile and matching component. It lists prepared Metal profiles and reports missing components or unreadable profiles separately. After downloading, repairing or removing models in Desktop, quit it and refresh again. LIM checks the catalog again before loading.
4. Choose **Models**, select the model and press **Save and load**, or use **Start** with the saved selection. With deferred loading, only the gateway starts initially. The first chat request starts the Metal engine. A waiting status is expected until then.
5. In Harness choose **Local Inference Manager** and the Strata model. Use **Service** to check authentication, Metal and MTP. Use **Performance** to check response metrics after sending a message. **Stop** releases the managed process and its active conversation cache. Stop LIM's service before using Desktop again.

## Strata model settings

| Control | Effect | Starting point |
|---|---|---|
| Context | A prepared `--max-context` limit can be adjusted at launch. Otherwise LIM budgets requests and the native allocation follows the profile. The reported engine limit can reduce the effective budget. | 8,192 tokens or the smaller declared limit. Shorten it under memory pressure. |
| Response limit and continuation | Bound each generation and allow guarded continuation of eligible text responses. | Leave the limit automatic and continuation enabled. Continuation consumes additional inference. |
| Thinking | Requests thinking on or off in the launch profile and the message template. The model determines actual support. | Off. Check reported reasoning after the first turn. |
| Single-chat cache | Request one prompt checkpoint and no parked chats on a verified component. | Off. |
| Expert cache | Request shared slots within the prepared range. Metal may bypass them. | Auto keeps the Desktop value. |
| Prefill | Set the prompt chunk size on supported native profiles. | Auto keeps the Desktop value. |
| Multi-token prediction (MTP) | Uses a compatible draft layer to propose tokens for verification. The toggle appears for profiles declaring a supported sidecar or native draft argument. | **Off for each new model**, even if Desktop normally enables it. Enabling one model does not change the others. |
| Temperature and Top P | Control sampling for that model. | Leave unset for the engine defaults. |
| Assistant | Applies the selected communication profile, tool filters and compaction strategy within the LIM preset. | Start with the smallest set of tools needed for the task. |

**Save** stores the profile. **Save and load** applies it. **Reset** restores initial controls for the selected model. Save to keep the reset. A missing draft file can prevent an MTP-enabled launch. Disable MTP and save or repair that model in Desktop. Turning off the draft layer does not necessarily disable other native optimizations such as prompt lookup. LIM leaves the expert mapping strategy, Flash Attention and KV precision to Strata.

## Comparing MTP and reading the indicators

Load the saved model first, finish the active turn and choose **Performance → Compare MTP · Off / On**. Confirm only when it is safe to replace the warm cache. LIM reloads the same model with MTP off and then on. Each pass makes one warm-up request, three short requests and three code requests. Review the medians, answer checks, time to first text and memory pressure together. Draft verification needs additional memory and can make some workloads slower.

The comparison uses temporary overrides. It attempts to reload the saved profile after completion, cancellation or failure. That reload can take time. If the engine cannot confirm the draft layer, LIM withholds the comparison. If restoration fails, correct the reported problem and start the saved profile again. No result automatically changes the preference.

- **Requested** means the option was sent. **Active** requires a matching engine diagnostic. **Unavailable** indicates a reported problem. A missing diagnostic is inconclusive.
- **Metal confirmed** means LIM saw native Metal activity. Kernel preparation and expert mapping may take time. The loading card shows elapsed time and the latest phase. Startup times out after three minutes without observed progress or ten minutes total.
- **Inactive chat caching unavailable** concerns parked conversations. An active chat may still reuse a stable prefix. Check cached tokens on the next turn. Strata has no LIM-managed SSD conversation restore. Switching engines preserves chat history subject to context limits and compaction, but the new engine must process its own input.
- CPU and disk readings target the native child process when identifiable. Memory pressure and swap describe the whole Mac. They cannot be attributed entirely to Strata.

## Service and recovery

LIM requests offline serving on loopback with one parallel slot. It generates a new service key in process memory, verifies the listener and model, and sends the credential only to the local backend. Harness uses the LIM gateway on port 8018. Do not copy the temporary key into Harness. The temporary launch profile and engine log are removed on normal shutdown. The original weights, Desktop profile and app preferences stay in their existing locations.

| Symptom | Action |
|---|---|
| No ready models | Finish preparation in Desktop and refresh. Check for an absent Metal component or a changed profile format. |
| Access denied while reading weights | Allow **DeepSeek Harness** to access the relevant folder in macOS **Privacy & Security → Files and Folders**. Restart Harness if macOS requires it. Access previously granted to another app is separate. |
| External session or port busy | Quit Desktop or stop its server from its owner. Check the service port in Installation. LIM does not take control of an unrelated listener. |
| Slow start or high pressure | Wait for the load to finish or for a protection warning. Close other large workloads, turn off MTP and reduce context before retrying. |
| A model changes after a Desktop update | Refresh the catalog and verify the component, model ID and saved profile before loading. |

## Check your setup

Compare the same task with MTP on only if the model supports it. Watch memory pressure during loading.

[Communication profiles](../COMMUNICATION.md) · [Memory and performance](../PERFORMANCE.md) · [Troubleshooting](../TROUBLESHOOTING.md)
