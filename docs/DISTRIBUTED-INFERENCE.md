[LIM home](../README.md) / [All guides](../README.md#documentation) / Share compute across computers

# Share compute across computers

[<img src="assets/diagrams/cluster.svg" width="100%" alt="EXO node discovery and llama.cpp RPC pairing use separate paths">](assets/diagrams/cluster.svg)

| Decision | EXO | llama.cpp RPC |
|---|---|---|
| Participants | Compatible EXO nodes on the same cluster | Mac coordinator and explicitly paired Workers |
| Model | EXO places a supported model across the cluster | Coordinator opens the GGUF and distributes work |
| Donor software | EXO node | Built-in LIM role or standalone Worker |
| Where to look | EXO dashboard for cluster placement | Cluster tab for selected devices and actual assignments |

## Join EXO

Open **EXO → Service** on each Mac. Check the cluster name, roles and download permissions. Join the same trusted cluster. On the coordinator select a compatible model, then inspect placement in the dashboard. A node count shows membership. It cannot confirm which network interface carried the traffic. Check for other users before leaving a busy cluster.

[Roles and downloads](engines/EXO.md) · [Saved launches and restart](../plugin/README.md#exo-cluster)

## Pair a llama.cpp Worker

1. Verify [local inference and RPC support](../plugin/README.md#rpc-coordinator) on the Mac that owns the GGUF.
2. On the donor choose [Worker only in LIM](../plugin/README.md#connect-two-macs-with-harness-and-lim) or [install LIM Worker](../worker/README.md). Run one donor service per machine.
3. Start sharing on a trusted network. Allow pairing, discover the donor on the Mac and compare the code on both screens. Never expose the RPC port to the internet.
4. Select the paired Worker and start with **Automatic**. Check assigned work during a real request. Stop the model before ending the sharing session.

[<img src="assets/screenshots/rpc.png" width="100%" alt="Coordinator with a paired Worker selected for automatic distribution">](assets/screenshots/rpc.png)

**Paired** establishes trust. **Selected** makes a device eligible for the next load. Assignment depends on capacity, model size and the plan. A small model may fit entirely on the coordinator. Network transfers can outweigh the additional compute.

[Trust boundaries](../plugin/README.md#network-and-trust-boundaries) · [Distribution and telemetry](../plugin/README.md#distribution-and-telemetry)

---

[All guides](../README.md#documentation) · [Plugin reference](../plugin/README.md) · [Worker manual](../worker/README.md)
