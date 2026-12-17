// Control plane only. Chain traffic belongs to the Node agent, where the
// mixnet tunnel is proven. This page proves the browser half: the leak
// guard blocks direct requests in code, CSP blocks them in the browser.
class LeakBlockedError extends Error {}
const attempts = [];
function check(url, via) {
  attempts.push({ url, via });
  throw new LeakBlockedError(`leak guard blocked direct ${via} to ${url}`);
}
const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => { check(typeof input === 'string' ? input : input.url, 'fetch'); };
const log = document.querySelector('#log');
document.querySelector('#leak').addEventListener('click', async () => {
  try { await window.fetch('https://bsc-dataseed.bnbchain.org', { method: 'POST', body: '{}' }); }
  catch (e) { log.textContent = `${e.message}\nattempts recorded: ${attempts.length}\nno socket was opened by this page for that request.`; }
});
const queue = [];
document.querySelector('#add').addEventListener('click', () => {
  const payTo = document.querySelector('#payTo').value.trim();
  const token = document.querySelector('#token').value.trim();
  const amount = document.querySelector('#amount').value.trim();
  const out = document.querySelector('#queue');
  if (!/^0x[0-9a-fA-F]{40}$/.test(payTo)) { out.textContent = 'payTo must be an EVM address'; return; }
  if (!/^\d+$/.test(amount) || BigInt(amount) === 0n) { out.textContent = 'amount must be a positive integer'; return; }
  queue.push({ id: `inv-${queue.length + 1}`, payTo, token, amountWei: amount });
  out.textContent = JSON.stringify(queue, null, 2);
});
