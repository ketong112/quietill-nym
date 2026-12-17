// Live Nym transport. Dynamic import keeps the 28 MB WASM tunnel out of
// unit tests and out of any code path that does not explicitly go live.
export async function openMixTransport() {
  const started = performance.now();
  const { setupMixTunnel, mixFetch, disconnectMixTunnel } = await import('@nymproject/mix-fetch');
  const { MixWebSocket } = await import('@nymproject/mix-websocket');
  await setupMixTunnel();
  const tunnelMs = Math.round(performance.now() - started);
  return {
    tunnelMs, mixFetch, MixWebSocket,
    async close() { await disconnectMixTunnel().catch(() => {}); },
  };
}
// Subscribe to newHeads over the mixnet and resolve with the first head.
// The websocket RPC endpoint sees the IPR exit IP, not the agent IP.
export async function watchOneHead(MixWebSocket, wsUrl, timeoutMs = 120_000) {
  const ws = new MixWebSocket(wsUrl);
  try {
    await Promise.race([ws.opened(),
      new Promise((_, rej) => setTimeout(() => rej(new Error('websocket open timeout')), timeoutMs))]);
    if (ws.readyState !== 1) throw new Error(`websocket not open, readyState ${ws.readyState}`);
    const head = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('newHeads timeout')), timeoutMs);
      ws.addEventListener('message', (event) => {
        const msg = JSON.parse(String(event.data));
        if (msg.method === 'eth_subscription') { clearTimeout(timer); resolve(msg.params.result); }
        else if (msg.error) { clearTimeout(timer); reject(new Error(JSON.stringify(msg.error))); }
      });
    });
    await ws.send(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_subscribe', params: ['newHeads'] }));
    return await head;
  } finally { await ws.close().catch(() => {}); }
}
