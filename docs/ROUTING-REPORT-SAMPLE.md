# Routing Report sample, structure only

This sample shows the shape of the report with documentation IP addresses. It is not evidence. The real generated report from a live run is ROUTING-REPORT-LIVE.md in this folder, produced by npm run report.

# Routing Report: QuietTill payment agent, BSC mainnet read flow

Node 24.22.1. Tunnel ready after 30618 ms. Direct IP redacted to 203.0.113.7 per Nym docs.

## 1. Outbound flows

| Flow | Route | Reason for clearnet |
|---|---|---|
| eth_chainId and eth_blockNumber to bsc-dataseed.bnbchain.org | mixnet |  |
| eth_getLogs USDT Transfer watch to bsc-rpc.publicnode.com | mixnet |  |
| eth_subscribe newHeads to bsc-rpc.publicnode.com, websocket | mixnet |  |
| nym-api topology and entry gateway wss | clearnet | the tunnel itself |
| wallet extension traffic | clearnet | admitted, not routed by this agent |

## 2. Source IP seen by an echo service

| Path | IP |
|---|---|
| Mixnet | 198.51.100.24 |
| Direct | 203.0.113.7, redacted |

Result: PASS, the IPs differ

## 3. Bypass check

Mechanism: Node net.client.socket diagnostics channel with setup, app and baseline phases. Result line states app phase socket count, the verdict, and the mechanism limits, including proxy collapse when it applies.

## 4. Latency, median of runs

| Flow | Mixnet ms | Direct ms |
|---|---|---|
| eth_blockNumber | 669 | 86 |
| eth_chainId | 723 | 85 |
