[LIM home](../README.md) / [Installation](INSTALLATION.md) / Updates & recovery

# Updates & recovery

LIM 6.2.1 introduced update checks for the **Harness plugin on macOS**. If you are using an earlier version, install the latest stable TGZ manually. From then on, open **Settings → Local Inference Manager** and choose the version badge in Overview. The gear in a LIM chat can also show a small notification dot. Open it to reach the same dashboard.

## Choose when to update

| Control | Effect |
|---|---|
| Automatically check for updates | On by default. Check GitHub in the background when idle, at most once per 24 hours. Turn it off for manual checks only. |
| Check for updates | Contact GitHub now. A failed check leaves your installation intact. |
| What's new | Read the published notes or open the full release on GitHub. |
| Remind me later | Hide the offer for 24 hours. A different newer version can appear sooner. |
| Skip this version | Hide this exact version across restarts. A later release will still be offered. |
| Restore notification | Open the version badge and bring back a hidden offer. |
| Update now | Review the plan before confirming. Opening the panel or checking for a release never installs anything. |

An update changes the plugin only. Engine builds, model weights, provider settings, chat history and LIM Worker have separate lifecycles. No model is called to check for updates. The check contacts GitHub directly and works independently of the documentation website. It sends a normal HTTPS request without prompts, local models, chat data or provider keys. GitHub sees network metadata, including the source IP. Turn off automatic checks if you want to avoid this traffic.

## Update and restart

1. Save your work. Finish any active generation, model transfer or build. Disconnect an active Worker lease and coordinate with anyone using your Mac.
2. Select **Update now → Update and restart**. LIM checks the release again, downloads the TGZ and checks its SHA-256 against both the GitHub asset digest and the release checksum list. It checks the package identity, version, entry points and archive structure. A changed release requires another review.
3. LIM prepares a recovery archive, identifies the main Harness process and its Desktop Host, then asks macOS to quit that session normally. Reply to any save or permission prompts. **Cancelling quit cancels this update**. A later quit will not install it. You can also press **Cancel update** while Harness is waiting to quit.
4. Leave Harness closed during installation. A temporary helper waits for the recorded processes to exit, checks for another instance, verifies the profile again and runs the official Harness CLI offline with package scripts disabled. No process is force-quit. The quit request has a 40-second response timeout and the shutdown window is one minute. After a timeout, start a fresh update. If the app is closed, open it manually.
5. A separate macOS process waits for the installer to exit, then asks macOS to open Harness. It checks the application path and launch status. If Harness has not appeared after 10 seconds, it tries once more. A slow launch or an app you have already opened will not trigger another request. Check the version badge and start a short chat.

The built-in install path targets a standard Desktop profile with one enabled, locally installed LIM bundle and a working Desktop CLI. Linked sources, customized profiles and packages with new dependency or platform requirements can require [manual installation](INSTALLATION.md#install-the-plugin). Harness makes the final compatibility decision. An archive hash checks integrity and relies on the security of the publishing account. It is not an independent publisher signature.

## If something goes wrong

| Symptom | Next step |
|---|---|
| Update issue | Check your internet connection and GitHub availability. Retry manually later. A previous result can still be displayed with its verification time. |
| An expected release is missing | Check the version badge for a skipped or deferred offer. Confirm the publisher released a stable LIM tag with a TGZ and checksums. Drafts, prereleases and Worker-only updates do not trigger installation. |
| Manual installation required | Use **Download on GitHub** and verify the official TGZ. Install it through Harness Plugins. |
| Preparation failed | Check free disk space, profile access and the release assets. Do not bypass an integrity failure. |
| Restart cancelled or timed out | No installation is pending. Select **Update now** again when ready. |
| macOS blocked the quit request | Check **System Settings → Privacy & Security → Automation** if prompted, or use the manual TGZ. |
| Cannot identify one Harness session | Close extra instances. A main process and its own Desktop Host are expected. |
| Harness reopened before installation | Wait for the updater to reopen Harness automatically on the next attempt. |
| Automatic restart unconfirmed | If Harness is still closed after 30 seconds, open it manually. Check the version badge before retrying an update. A restart issue alone does not roll back an installation. |
| Profile changed | Check whether Harness restarted or another plugin changed. Confirm the current version before trying again. |
| Previous plugin restored | The CLI or installed-file check failed. The helper reinstalled the recovery archive. Verify the badge before retrying. |
| Harness fails to load LIM | Open Plugins and install the recovery TGZ or a known-good official version. Do not delete the profile, model library or engine folders. |

## Verify the restart

![Version badge and actions for a simulated update](assets/screenshots/updates.png)

*Example with simulated release data.* Open Overview after the restart. **Update installed** means the helper verified the installation. **Update confirmed** means the matching plugin also handled a dashboard request. Check the version badge. Engine health is a separate check.

## Storage and recovery

In Finder press **⇧⌘G** and enter `~/.dsh/lim-updates`. Each installation has a separate folder. Its preferences include the last check, release metadata and dismissal choices. The helper records its outcome in `result.json`. The matching `reopen.json` records the macOS launch check and attempt count. Each prepared update has a `release-*` directory holding the previous plugin archive and the verified download. The previous version is the lower version number in that directory.

Keep the active archive in place. Starting with updates prepared by 6.3.0, LIM can remove older update folders after confirmation when both archives match their recorded checksums and the profile no longer references them. It keeps the current recovery pair, unmarked older updates, modified folders and anything it cannot verify. Harness can retain a file reference to it. Recovery covers plugin files, not a backup of your whole Harness profile. If the CLI reports failure or the installed version or entry points differ, the helper attempts to restore the previous plugin. A problem that only appears when Harness loads the new code can still require manual recovery.

[Release history](https://github.com/carmelosammarco/Local-Inference-Manager/releases) · [Verification](VERIFICATION.md) · [Troubleshooting](TROUBLESHOOTING.md)
