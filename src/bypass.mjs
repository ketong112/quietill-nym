// Node bypass recorder using the net.client.socket diagnostics channel,
// following the Nym Routing Report method. Phases separate tunnel setup,
// application traffic and the deliberate clearnet baseline. mixFetch opens
// no socket for a request, so any new socket in the app phase is a bypass
// or a tunnel refresh to an already-seen tunnel host.
import dc from 'node:diagnostics_channel';
export function nodeSupportsBypassCheck(version = process.versions.node) {
  const [major, minor] = version.split('.').map(Number);
  return major === 22 ? minor >= 17 : major === 24 ? minor >= 2 : major >= 25;
}
export class BypassRecorder {
  constructor() { this.connections = []; this.phase = 'setup'; this.handler = null; }
  start() {
    if (!nodeSupportsBypassCheck()) throw new Error(
      `Node ${process.versions.node} does not publish every socket; use 22.17+ or 24.2+`);
    this.handler = ({ socket }) => {
      const phase = this.phase; let host; let recorded = false;
      socket.once('lookup', (_e, _a, _f, name) => { host = name; });
      socket.on('connectionAttempt', (ip, port) => {
        if (recorded) return; recorded = true;
        this.connections.push({ phase, host: host ?? ip, port });
      });
    };
    dc.subscribe('net.client.socket', this.handler);
    return this;
  }
  setPhase(p) { this.phase = p; }
  stop() { if (this.handler) dc.unsubscribe('net.client.socket', this.handler); }
  verdict() {
    const tunnelHosts = new Set(this.connections.filter((c) => c.phase === 'setup').map((c) => c.host));
    const app = this.connections.filter((c) => c.phase === 'app');
    const bypass = app.filter((c) => !tunnelHosts.has(c.host));
    // If every socket in every phase went to one identical host, an egress
    // proxy is collapsing destination hosts. Host-level verdict is then
    // inconclusive, but the app-phase socket count still speaks: mixnet
    // requests open no socket at all.
    const allHosts = new Set(this.connections.map((c) => c.host));
    const proxyCollapsed = allHosts.size === 1 && this.connections.length > 1;
    return { tunnelHosts: [...tunnelHosts], appSockets: app.length,
      bypassHosts: [...new Set(bypass.map((c) => c.host))], proxyCollapsed,
      result: bypass.length ? 'FAIL' : proxyCollapsed ? 'INCONCLUSIVE-HOST' : 'PASS' };
  }
}
