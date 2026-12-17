# Routing Report: QuietTill payment agent, BSC mainnet read flow

Node 24.22.1. Tunnel ready after 30618 ms. Direct IP redacted to 203.0.113.7 per Nym docs.

## 1. Outbound flows

| Flow | Route | Reason for clearnet |
|---|---|---|
| eth_chainId and eth_blockNumber to bsc-dataseed.bnbchain.org | mixnet |  |
| eth_getLogs USDT Transfer watch to bsc-rpc.publicnode.com | mixnet |  |
| eth_subscribe newHeads to bsc-rpc.publicnode.com (websocket) | mixnet |  |
| echo service api.ipify.org, mixnet leg | mixnet |  |
| nym-api topology validator.nymtech.net and entry gateway wss | clearnet | the tunnel itself: the client must reach the mixnet before it can route |
| echo service and BSC RPC direct legs | clearnet | deliberate baseline for parts 2 and 4 of this report only, never the agent path |
| wallet extension, vendor SDKs, analytics | clearnet | none present in this agent; a browser wallet extension would be clearnet and is admitted, not routed |

## 2. Source IP seen by an echo service (https://api.ipify.org)

| Path | IP |
|---|---|
| Mixnet | 91.134.242.4 |
| Direct | 203.0.113.7 (redacted) |

Result: PASS, the IPs differ

## 3. Bypass check

Mechanism: Node net.client.socket diagnostics channel, phases setup, app, baseline. mixFetch opens no socket for a request, so app-phase sockets are the signal.

| Host | Phase | Connections |
|---|---|---|
| hatch-egress-proxy:3128 | setup | 7 |
| hatch-egress-proxy:3128 | baseline | 2 |

App-phase new sockets: 0. Result: PASS on socket count (0 new sockets in app phase), host-level INCONCLUSIVE behind egress proxy

Limits: tunnel hosts are allowed after setup; reused sockets, UDP and other threads do not show. This run sat behind an egress proxy, so every socket shows the proxy host and host-level destination proof is inconclusive here. The app-phase socket count is the usable evidence in this environment; rerun on a direct connection for host-level proof.

## 4. Latency (median of runs)

| Flow | Mixnet ms | Direct ms |
|---|---|---|
| eth_blockNumber | 669 | 86 |
| eth_chainId | 723 | 85 |

Note: websocket newHead received through the mixnet at block 139924770
Note: RPC content remains visible to the RPC provider; only the agent IP is hidden from it
Note: the entry gateway sees the agent IP but not request destinations; the IPR exit sees destination IP and port, payload is TLS ciphertext for https and wss
