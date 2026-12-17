// Generates docs/ROUTING-REPORT-LIVE.md from a real run: outbound flows,
// source IP through the mixnet vs direct, the bypass check with phases,
// and latency medians. The direct path is used only as a labelled baseline
// and only after the guard baseline host is toggled for the echo service;
// direct RPC latency uses native fetch explicitly, never the agent path.
import { writeFile } from 'node:fs/promises';
import { BypassRecorder } from '../src/bypass.mjs';
import { JsonRpcClient } from '../src/rpc.mjs';
import { openMixTransport, watchOneHead } from '../src/mix-transport.mjs';
import { buildRoutingReport, median, summariseConnections } from '../src/routing-report.mjs';
import { BSC_RPC, BSC_WS, ECHO } from '../src/config.mjs';

const recorder = new BypassRecorder().start();
const mix = await openMixTransport();
recorder.setPhase('app');
const rpc = new JsonRpcClient({ url: BSC_RPC, transport: mix.mixFetch });
const timed = async (fn) => { const s = performance.now(); const v = await fn();
  return { v, ms: Math.round(performance.now() - s) }; };
const mixBlock = [], mixChain = [];
for (let i = 0; i < 3; i++) {
  mixBlock.push((await timed(() => rpc.blockNumber())).ms);
  mixChain.push((await timed(() => rpc.chainId())).ms);
}
const wsHead = await watchOneHead(mix.MixWebSocket, BSC_WS);
const mixnetIp = (await (await mix.mixFetch(ECHO, { signal: AbortSignal.timeout(60_000) })).text()).trim();
recorder.setPhase('baseline');
const directRpc = new JsonRpcClient({ url: BSC_RPC, transport: fetch });
const dirBlock = [], dirChain = [];
for (let i = 0; i < 3; i++) {
  dirBlock.push((await timed(() => directRpc.blockNumber())).ms);
  dirChain.push((await timed(() => directRpc.chainId())).ms);
}
const directIp = (await (await fetch(ECHO)).text()).trim();
recorder.stop();
const v = recorder.verdict();
const report = buildRoutingReport({
  title: 'QuietTill payment agent, BSC mainnet read flow',
  nodeVersion: process.versions.node, tunnelMs: mix.tunnelMs,
  flows: [
    { flow: 'eth_chainId and eth_blockNumber to bsc-dataseed.bnbchain.org', route: 'mixnet' },
    { flow: 'eth_getLogs USDT Transfer watch to bsc-rpc.publicnode.com', route: 'mixnet' },
    { flow: 'eth_subscribe newHeads to bsc-rpc.publicnode.com (websocket)', route: 'mixnet' },
    { flow: 'echo service api.ipify.org, mixnet leg', route: 'mixnet' },
    { flow: 'nym-api topology validator.nymtech.net and entry gateway wss', route: 'clearnet',
      reason: 'the tunnel itself: the client must reach the mixnet before it can route' },
    { flow: 'echo service and BSC RPC direct legs', route: 'clearnet',
      reason: 'deliberate baseline for parts 2 and 4 of this report only, never the agent path' },
    { flow: 'wallet extension, vendor SDKs, analytics', route: 'clearnet',
      reason: 'none present in this agent; a browser wallet extension would be clearnet and is admitted, not routed' },
  ],
  echoService: ECHO, mixnetIp, directIp,
  bypass: { rows: summariseConnections(recorder.connections), appSockets: v.appSockets,
    proxyCollapsed: v.proxyCollapsed,
    resultText: v.result === 'FAIL' ? `FAIL, direct connections to ${v.bypassHosts.join(', ')}`
      : v.proxyCollapsed
        ? `PASS on socket count (${v.appSockets} new sockets in app phase), host-level INCONCLUSIVE behind egress proxy`
        : 'PASS, no new TCP connection to a host other than the tunnel hosts' },
  latency: [
    { flow: 'eth_blockNumber', mixnetMs: median(mixBlock), directMs: median(dirBlock) },
    { flow: 'eth_chainId', mixnetMs: median(mixChain), directMs: median(dirChain) },
  ],
  notes: [`websocket newHead received through the mixnet at block ${parseInt(wsHead.number, 16)}`,
    'RPC content remains visible to the RPC provider; only the agent IP is hidden from it',
    'the entry gateway sees the agent IP but not request destinations; the IPR exit sees destination IP and port, payload is TLS ciphertext for https and wss'],
});
await writeFile(new URL('../docs/ROUTING-REPORT-LIVE.md', import.meta.url), report);
console.log(report);
await mix.close();
process.exit(0);
