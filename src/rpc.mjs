// Minimal JSON-RPC client over an injected transport. The transport decides
// the route; in production it is mixFetch, in tests it is a stub, and for the
// Routing Report baseline it is the native fetch, labelled as clearnet.
export class RpcError extends Error {
  constructor(method, error) {
    super(`${method} failed: ${error?.message ?? JSON.stringify(error)}`);
    this.name = 'RpcError'; this.code = error?.code; this.data = error?.data;
  }
}
export class JsonRpcClient {
  #id = 0;
  constructor({ url, transport, timeoutMs = 60_000 }) {
    if (!url || typeof transport !== 'function') throw new Error('url and transport are required');
    this.url = url; this.transport = transport; this.timeoutMs = timeoutMs;
  }
  async call(method, params = []) {
    const id = ++this.#id;
    const res = await this.transport(this.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) throw new Error(`${method} HTTP ${res.status}`);
    const json = await res.json();
    if (json.error) throw new RpcError(method, json.error);
    if (json.id !== id) throw new Error(`${method} id mismatch: sent ${id}, got ${json.id}`);
    return json.result;
  }
  chainId() { return this.call('eth_chainId').then((h) => parseInt(h, 16)); }
  blockNumber() { return this.call('eth_blockNumber').then((h) => parseInt(h, 16)); }
}
export const hex = (n) => '0x' + BigInt(n).toString(16);
