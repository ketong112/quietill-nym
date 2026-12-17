// Live demo, no funds, no keys, no account. Read-only against BSC mainnet
// through the Nym mixnet, plus one websocket head subscription.
// The payment it verifies is a real onchain USDT transfer observed through
// the mixnet. It was not sent by this agent and no money moves here.
import { LeakGuard } from '../src/leak-guard.mjs';
import { JsonRpcClient, hex } from '../src/rpc.mjs';
import { createInvoice, PaymentAgent, TRANSFER_TOPIC } from '../src/payment-agent.mjs';
import { openMixTransport, watchOneHead } from '../src/mix-transport.mjs';
import { BSC_RPC, BSC_WS, USDT_BSC } from '../src/config.mjs';

const guard = new LeakGuard();
const guardedFetch = guard.wrapFetch(fetch);
try { await guardedFetch(BSC_RPC); console.log('LEAK GUARD FAILED'); process.exit(1); }
catch (e) { console.log('leak guard blocked direct RPC before any socket:', e.message); }

const mix = await openMixTransport();
console.log(`tunnel ready in ${mix.tunnelMs} ms`);
try {
  const rpc = new JsonRpcClient({ url: BSC_RPC, transport: mix.mixFetch });
  const agent = new PaymentAgent({ rpc: new JsonRpcClient({ url: 'https://bsc-rpc.publicnode.com', transport: mix.mixFetch }), guard });
  console.log('chainId via mixnet:', await rpc.chainId());
  const head = await rpc.blockNumber();
  console.log('head via mixnet:', head);
  // dataseed rejects wide USDT log scans, so discovery uses one block on a
  // second public endpoint, still through the mixnet. The invoice check
  // itself is recipient-filtered and stays narrow.
  const logsRpc = new JsonRpcClient({ url: 'https://bsc-rpc.publicnode.com', transport: mix.mixFetch });
  const logs = await logsRpc.call('eth_getLogs', [{ address: USDT_BSC,
    fromBlock: hex(head - 1), toBlock: hex(head - 1), topics: [TRANSFER_TOPIC] }]);
  if (!logs.length) throw new Error('no USDT transfers in range, retry');
  const log = logs[0];
  const payTo = '0x' + log.topics[2].slice(-40);
  const invoice = agent.add(createInvoice({ id: 'demo-1', payTo, token: USDT_BSC,
    amountWei: BigInt(log.data), fromBlock: head - 1, confirmations: 1 }));
  const verdict = await agent.check(invoice);
  console.log('invoice verdict via mixnet:', verdict.status,
    'value', verdict.payment.valueWei.toString(), 'tx', verdict.payment.txHash);
  const wsHead = await watchOneHead(mix.MixWebSocket, BSC_WS);
  console.log('websocket newHead via mixnet:', parseInt(wsHead.number, 16), wsHead.hash);
  console.log('guard attempts recorded:', guard.attempts.length);
} finally { await mix.close(); }
process.exit(0);
