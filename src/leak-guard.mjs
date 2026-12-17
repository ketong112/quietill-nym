// Fail-closed leak guard. The agent has exactly one network path for chain
// data: the Nym tunnel. Any direct request from application code is blocked
// before it leaves the process, not merely detected after the fact.
// The only exception is an explicitly toggled baseline mode used by the
// Routing Report to measure the clearnet path on purpose, and even then
// only the named echo host is allowed.
export class LeakBlockedError extends Error {
  constructor(url, via) {
    super(`leak guard blocked direct ${via} to ${url}. Chain traffic must use the mixnet tunnel.`);
    this.name = 'LeakBlockedError';
    this.url = url; this.via = via;
  }
}
export class LeakGuard {
  #allow = new Set(); #baselineHost = null; attempts = [];
  constructor({ allowHosts = [] } = {}) { for (const h of allowHosts) this.#allow.add(h.toLowerCase()); }
  allow(host) { this.#allow.add(host.toLowerCase()); }
  // Baseline mode is deliberate and narrow: one host, for the report only.
  setBaselineHost(host) { this.#baselineHost = host ? host.toLowerCase() : null; }
  check(url, via = 'fetch') {
    let u; try { u = new URL(url); } catch { throw new LeakBlockedError(String(url), via); }
    const host = u.hostname.toLowerCase();
    if (this.#allow.has(host) || host === this.#baselineHost) return true;
    this.attempts.push({ url: u.origin + u.pathname, via, at: new Date().toISOString() });
    throw new LeakBlockedError(u.origin + u.pathname, via);
  }
  wrapFetch(realFetch) {
    return async (input, init) => {
      const url = typeof input === 'string' ? input : input?.url ?? String(input);
      this.check(url, 'fetch');
      return realFetch(input, init);
    };
  }
  // Browser enforcement layer: patch the globals application code can reach.
  // The tunnel runs in its own Web Worker with its own globals, so patching
  // the main thread does not break the tunnel. CSP is the second layer.
  installBrowserGuard(g = globalThis) {
    const guard = this;
    const realFetch = g.fetch?.bind(g);
    if (realFetch) g.fetch = guard.wrapFetch(realFetch);
    const RealWS = g.WebSocket;
    if (RealWS) {
      g.WebSocket = class extends RealWS {
        constructor(url, protocols) { guard.check(url, 'websocket'); super(url, protocols); }
      };
    }
    if (g.XMLHttpRequest) {
      const open = g.XMLHttpRequest.prototype.open;
      g.XMLHttpRequest.prototype.open = function (method, url, ...rest) {
        guard.check(new URL(url, g.location?.href).href, 'xhr');
        return open.call(this, method, url, ...rest);
      };
    }
    if (g.navigator?.sendBeacon) {
      const beacon = g.navigator.sendBeacon.bind(g.navigator);
      g.navigator.sendBeacon = (url, data) => { guard.check(new URL(url, g.location?.href).href, 'beacon'); return beacon(url, data); };
    }
    return guard;
  }
}
