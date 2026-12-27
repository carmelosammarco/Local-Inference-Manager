[LIM home](../../README.md) / [Engine comparison](../../README.md#choose-an-engine) / EXO

# EXO

**First setup.** Start with one Mac and check the selected cluster before sharing compute. Decide whether this node may download models.

[Installation](../INSTALLATION.md) · [Library](../MODEL-LIBRARY.md) · [Upstream project](https://github.com/exo-explore/exo)

## Configuration

EXO is a separate distributed inference engine. Begin with a single coordinator that also computes. Confirm local model loading before adding nodes.

1. Open **EXO → Installation**. Check the requirements for your Mac. You need Apple Silicon, Xcode, Git, Python, [uv](https://docs.astral.sh/uv/), Node.js and npm. Even with ZIP, some dependencies require Git.
2. Use **Download and build** from a trusted repository. LIM uses the indicated version, by default HEAD. To replicate the tested version choose the commit [a60b956](https://github.com/exo-explore/exo/tree/a60b95698ca81737d367443674dd5563cbc9559b) of EXO 0.3.70. Use the same code and dependencies on each Mac. Future versions may change EXO's internal APIs. Alternatively, connect `.venv/bin/exo` of the ready version with its Python and `dashboard/build/index.html`.
3. The first managed download uses `LIM/Engines/exo/Sources`. Separate builds reside in `Builds`. The dashboard is prepared with `npm ci` and `npm run build`, then `uv sync --frozen --extra mlx --no-dev` prepares the environment. If Rust is missing, the plugin verifies the checksum of the official installer and prepares the private toolchain without changing the shell's PATH. In the standard structure `Tools` and `Cache` collect the private tools and build caches. Already available system programs remain prerequisites. Python environments contain absolute paths. Rebuild after a move if the environment is no longer valid.
4. Every Mac keeps its own `LIM/LLMs`. You can change this path for each version in **Installation**. Node data, including logs, are in `LIM/Engines/exo/Node/<cluster-name>`. LIM preferences remain in Harness. Do not include node, model, or cache data in a package to share.

Use the common model settings for request limits, sampling, reasoning and continuation on the submitting node. EXO manages model placement and distributed execution. The number of visible nodes can exceed the number assigned to a model.

**Dashboard and files.** Use **Open local dashboard** from the coordinator. **Start** can download and deploy a model. **Download models** lets you choose a target node without loading the model. Each node stores dashboard downloads in `LLMs/EXO/organization--model` when sharing is enabled. A usable model also needs the correct EXO card.

**Allow downloads from the dashboard and cluster** is active for new nodes. LIM preserves your saved preference. If the library is empty and the downloads are disabled, exit the cluster, enable them on the affected nodes, save and re-enter. After an update, restart the node from LIM and reload the page in the browser.

On the coordinator, LIM checks the status every three seconds even with a closed panel. LIM refreshes the local catalog when downloads finish and applies the profile once the model is ready. The link to Models follows the synchronization preferences. If you copy the files by hand, verify that EXO recognizes the folder and the model card. Choose **Update catalog** to refresh the list from EXO. If necessary, restart the node. Already associated chats keep their explicit choice. When managing models directly in the EXO dashboard, stop the current model before starting another one. Stopping releases memory and keeps the model files on disk. Wait for active requests to finish first. Use the Harness chat to generate responses.

For **Couldn't start … {}**, check the target node's download permission, library path, free disk space, compatible model card and deployment status. Inspect the dashboard before retrying. An HTTP 409 can mean a saved deployment already exists. Follow [resume instructions](../../plugin/README.md#exo-cluster) before creating another.

## Check your setup

Restart on the same cluster and check the active model. Review [saved launches](../../plugin/README.md#exo-cluster) before changing an existing deployment.

[Communication profiles](../COMMUNICATION.md) · [Memory and performance](../PERFORMANCE.md) · [Troubleshooting](../TROUBLESHOOTING.md)
