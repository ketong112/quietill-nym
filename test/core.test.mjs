import test from 'node:test';
import assert from 'node:assert/strict';
import { LeakGuard, LeakBlockedError } from '../src/leak-guard.mjs';
import { buildCsp } from '../src/csp.mjs';
import { JsonRpcClient, RpcError } from '../src/rpc.mjs';
import { createInvoice, evaluateInvoice, TRANSFER_TOPIC } from '../src/payment-agent.mjs';
import { buildRoutingReport, median } from '../src/routing-report.mjs';
import { BypassRecorder, nodeSupportsBypassCheck } from '../src/bypass.mjs';

const USDT = '0x55d398326f99059ff775485246999027b3197955';
const TO = '0x1111111111111111111111111111111111111111';
const FROM = '0x2222222222222222222222222222222222222222';
const topic = (a) => '0x' + a.slice(2).padStart(64, '0');
const log = ({ value = 100n, block = 10, to = TO, token = USDT }) => ({
  address: token, topics: [TRANSFER_TOPIC, topic(FROM), topic(to)],
  data: '0x' + value.toString(16), blockNumber: '0x' + block.toString(16),
  transactionHash: '0xabc' });

test('leak guard blocks direct RPC before network and records attempt', async () => {
  const guard = new LeakGuard();
  let called = false;
  const f = guard.wrapFetch(async () => { called = true; });
  await assert.rejects(() => f('https://bsc-dataseed.bnbchain.org'), LeakBlockedError);
  assert.equal(called, false);
  assert.equal(guard.attempts.length, 1);
});
test('leak guard baseline allows only the named echo host', async () => {
  const guard = new LeakGuard();
  const f = guard.wrapFetch(async () => 'ok');
  guard.setBaselineHost('api.ipify.org');
  assert.equal(await f('https://api.ipify.org'), 'ok');
  await assert.rejects(() => f('https://bsc-dataseed.bnbchain.org'), LeakBlockedError);
  guard.setBaselineHost(null);
  await assert.rejects(() => f('https://api.ipify.org'), LeakBlockedError);
});
test('CSP blocks https RPC hosts, allows validator and gateway wss', () => {
  const csp = buildCsp();
  assert.match(csp, /connect-src 'self' https:\/\/validator\.nymtech\.net wss:/);
  assert.doesNotMatch(csp, /bnbchain|publicnode/);
  assert.match(csp, /object-src 'none'/);
});
test('rpc client returns result, surfaces error and id mismatch', async () => {
  const ok = new JsonRpcClient({ url: 'https://x', transport: async (_u, init) => {
    const { id } = JSON.parse(init.body);
    return { ok: true, json: async () => ({ jsonrpc: '2.0', id, result: '0x38' }) }; } });
  assert.equal(await ok.chainId(), 56);
  const bad = new JsonRpcClient({ url: 'https://x', transport: async (_u, init) => {
    const { id } = JSON.parse(init.body);
    return { ok: true, json: async () => ({ jsonrpc: '2.0', id, error: { code: -32000, message: 'nope' } }) }; } });
  await assert.rejects(() => bad.call('eth_call'), RpcError);
});
test('invoice confirmed at depth, seen before depth', () => {
  const inv = createInvoice({ id: 'a', payTo: TO, token: USDT, amountWei: 100n, fromBlock: 5, confirmations: 3 });
  assert.equal(evaluateInvoice(inv, [log({})], 12).status, 'confirmed');
  assert.equal(evaluateInvoice(inv, [log({})], 10).status, 'seen');
});
test('invoice underpaid, wrong recipient, wrong token, early block', () => {
  const inv = createInvoice({ id: 'a', payTo: TO, token: USDT, amountWei: 100n, fromBlock: 5 });
  const under = evaluateInvoice(inv, [log({ value: 40n })], 20);
  assert.equal(under.status, 'underpaid'); assert.equal(under.shortfallWei, 60n);
  assert.equal(evaluateInvoice(inv, [log({ to: FROM })], 20).status, 'unpaid');
  assert.equal(evaluateInvoice(inv, [log({ token: TO })], 20).status, 'unpaid');
  assert.equal(evaluateInvoice(inv, [log({ block: 4 })], 20).status, 'unpaid');
  assert.equal(evaluateInvoice(inv, [], 20).status, 'unpaid');
});
test('invoice validation rejects bad address and zero amount', () => {
  assert.throws(() => createInvoice({ id: 'a', payTo: 'nope', amountWei: 1n }));
  assert.throws(() => createInvoice({ id: 'a', payTo: TO, amountWei: 0n }));
});
test('routing report has four parts and redacts direct IP', () => {
  const md = buildRoutingReport({ title: 't', nodeVersion: '24.0.0', tunnelMs: 1000,
    flows: [{ flow: 'rpc', route: 'mixnet' }],
    echoService: 'https://api.ipify.org', mixnetIp: '198.51.100.24', directIp: '1.2.3.4',
    bypass: { rows: [{ host: 'gw', port: 9001, phase: 'setup', count: 1 }],
      appSockets: 0, proxyCollapsed: false, resultText: 'PASS' },
    latency: [{ flow: 'eth_blockNumber', mixnetMs: 600, directMs: 100 }] });
  for (const part of ['## 1. Outbound flows', '## 2. Source IP', '## 3. Bypass check', '## 4. Latency'])
    assert.match(md, new RegExp(part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.doesNotMatch(md, /1\.2\.3\.4/);
  assert.match(md, /203\.0\.113\.7/);
  assert.equal(median([3, 1, 2]), 2); assert.equal(median([4, 1, 2, 3]), 3);
});
test('bypass verdict: bypass host fails, proxy collapse is inconclusive', () => {
  const r = new BypassRecorder();
  r.connections = [{ phase: 'setup', host: 'gw', port: 9001 },
    { phase: 'app', host: 'bsc-dataseed.bnbchain.org', port: 443 }];
  assert.equal(r.verdict().result, 'FAIL');
  const p = new BypassRecorder();
  p.connections = [{ phase: 'setup', host: 'proxy', port: 3128 },
    { phase: 'baseline', host: 'proxy', port: 3128 }];
  const v = p.verdict();
  assert.equal(v.result, 'INCONCLUSIVE-HOST'); assert.equal(v.appSockets, 0);
  assert.equal(nodeSupportsBypassCheck('24.22.1'), true);
  assert.equal(nodeSupportsBypassCheck('22.10.0'), false);
});
