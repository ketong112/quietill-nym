// Routing Report generator in the four-part format from the Nym docs:
// 1 outbound flows, 2 source IP, 3 bypass check, 4 latency.
// The direct IP is always redacted to a documentation address before the
// report can be shared, as the docs require.
export const DOC_IP = '203.0.113.7';
export const median = (xs) => { const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : Math.round((s[s.length / 2 - 1] + s[s.length / 2]) / 2); };
export function buildRoutingReport({ title, nodeVersion, tunnelMs, flows, echoService,
  mixnetIp, directIp, bypass, latency, notes = [] }) {
  const ipPass = mixnetIp && directIp && mixnetIp !== directIp;
  const lines = [
    `# Routing Report: ${title}`, '',
    `Node ${nodeVersion}. Tunnel ready after ${tunnelMs} ms. Direct IP redacted to ${DOC_IP} per Nym docs.`, '',
    '## 1. Outbound flows', '',
    '| Flow | Route | Reason for clearnet |', '|---|---|---|',
    ...flows.map((f) => `| ${f.flow} | ${f.route} | ${f.reason ?? ''} |`), '',
    `## 2. Source IP seen by an echo service (${echoService})`, '',
    '| Path | IP |', '|---|---|',
    `| Mixnet | ${mixnetIp ?? 'not measured'} |`,
    `| Direct | ${directIp ? DOC_IP + ' (redacted)' : 'not measured'} |`, '',
    `Result: ${ipPass ? 'PASS, the IPs differ' : 'FAIL or not measured'}`, '',
    '## 3. Bypass check', '',
    'Mechanism: Node net.client.socket diagnostics channel, phases setup, app, baseline. ' +
    'mixFetch opens no socket for a request, so app-phase sockets are the signal.', '',
    '| Host | Phase | Connections |', '|---|---|---|',
    ...bypass.rows.map((r) => `| ${r.host}:${r.port} | ${r.phase} | ${r.count} |`), '',
    `App-phase new sockets: ${bypass.appSockets}. Result: ${bypass.resultText}`, '',
    'Limits: tunnel hosts are allowed after setup; reused sockets, UDP and other threads do not show. ' +
    (bypass.proxyCollapsed
      ? 'This run sat behind an egress proxy, so every socket shows the proxy host and host-level ' +
        'destination proof is inconclusive here. The app-phase socket count is the usable evidence ' +
        'in this environment; rerun on a direct connection for host-level proof.'
      : 'Host-level destinations are visible in this environment.'), '',
    '## 4. Latency (median of runs)', '',
    '| Flow | Mixnet ms | Direct ms |', '|---|---|---|',
    ...latency.map((l) => `| ${l.flow} | ${l.mixnetMs} | ${l.directMs} |`), '',
    ...notes.map((n) => `Note: ${n}`), '',
  ];
  return lines.join('\n');
}
export function summariseConnections(connections) {
  const map = new Map();
  for (const c of connections) {
    const k = `${c.host}|${c.port}|${c.phase}`;
    map.set(k, { host: c.host, port: c.port, phase: c.phase, count: (map.get(k)?.count ?? 0) + 1 });
  }
  return [...map.values()];
}
