// Payment agent core. An invoice is a promise to watch for one payment:
// a token (or native BNB), a receiving address, an exact minimum amount and
// a confirmation depth. The agent never holds keys and never sends funds.
// It answers one question privately: has this invoice been paid?
// Watching many invoices from one clearnet IP links them all to one operator
// in the RPC provider logs. Routing the watch through the mixnet breaks
// that link; the provider still sees the query content itself.
import { hex } from './rpc.mjs';
export const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const addrTopic = (a) => '0x' + a.toLowerCase().replace(/^0x/, '').padStart(64, '0');
const topicAddr = (t) => '0x' + t.slice(-40).toLowerCase();
export function createInvoice({ id, payTo, token = null, amountWei, fromBlock = 0, confirmations = 3 }) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(payTo)) throw new Error('payTo must be an EVM address');
  if (token !== null && !/^0x[0-9a-fA-F]{40}$/.test(token)) throw new Error('token must be an EVM address or null');
  const amount = BigInt(amountWei);
  if (amount <= 0n) throw new Error('amountWei must be positive');
  return Object.freeze({ id, payTo: payTo.toLowerCase(), token: token?.toLowerCase() ?? null,
    amountWei: amount, fromBlock, confirmations });
}
// Pure evaluation over ERC20 Transfer logs. Exact rules, no fuzzy matching:
// right token contract, right recipient, value at or above the invoice
// amount, block at or after fromBlock. Underpayment is reported, not hidden.
export function evaluateInvoice(invoice, logs, headBlock) {
  let best = null; let underpaid = null;
  for (const log of logs) {
    if (log.topics?.[0] !== TRANSFER_TOPIC) continue;
    if (invoice.token && log.address.toLowerCase() !== invoice.token) continue;
    if (topicAddr(log.topics[2]) !== invoice.payTo) continue;
    const block = parseInt(log.blockNumber, 16);
    if (block < invoice.fromBlock) continue;
    const value = BigInt(log.data);
    const entry = { txHash: log.transactionHash, from: topicAddr(log.topics[1]),
      valueWei: value, block, depth: headBlock - block + 1 };
    if (value >= invoice.amountWei) { if (!best || block < best.block) best = entry; }
    else if (!underpaid || value > underpaid.valueWei) underpaid = entry;
  }
  if (best) return { status: best.depth >= invoice.confirmations ? 'confirmed' : 'seen', payment: best };
  if (underpaid) return { status: 'underpaid', payment: underpaid,
    shortfallWei: invoice.amountWei - underpaid.valueWei };
  return { status: 'unpaid', payment: null };
}
export class PaymentAgent {
  constructor({ rpc, guard }) { this.rpc = rpc; this.guard = guard; this.invoices = new Map(); }
  add(invoice) { this.invoices.set(invoice.id, invoice); return invoice; }
  async check(invoice) {
    if (!invoice.token) throw new Error('native BNB invoices need balance-delta watching; use a token invoice');
    const head = await this.rpc.blockNumber();
    const logs = await this.rpc.call('eth_getLogs', [{
      address: invoice.token, fromBlock: hex(invoice.fromBlock), toBlock: hex(head),
      topics: [TRANSFER_TOPIC, null, addrTopic(invoice.payTo)],
    }]);
    return { head, ...evaluateInvoice(invoice, logs, head) };
  }
}
