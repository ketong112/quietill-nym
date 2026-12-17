// Browser Content Security Policy for the control-plane UI.
// mixFetch runs inside a Web Worker over the gateway WebSocket, so blocking
// https connect-src to every RPC host does not break mixnet traffic: the
// request never touches the browser network stack as an https connection.
// Admitted limit: the entry gateway host is chosen at runtime, so wss: must
// stay broad in connect-src. The JS leak guard narrows main-thread
// WebSocket use to the allowlist; CSP alone cannot.
export function buildCsp({ echoHost = null } = {}) {
  const connect = ["'self'", 'https://validator.nymtech.net', 'wss:'];
  if (echoHost) connect.push(`https://${echoHost}`);
  return [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "worker-src 'self' blob:",
    `connect-src ${connect.join(' ')}`,
    "img-src 'self' data:",
    "style-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
}
