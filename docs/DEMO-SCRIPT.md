# Demo video script, about 90 seconds

Record a real screen capture. Start the tunnel before recording or speed up the wait and say so on screen. Tunnel setup took 31 to 93 seconds in our runs.

1. Open the UI. Say: this agent watches BNB Chain invoices through the Nym mixnet, and it refuses clearnet fallback.
2. Click the leak attempt button. Show the guard blocking the direct BSC RPC fetch and the attempt count.
3. Terminal: npm run demo. Show the guard line, tunnel ready, chainId 56, live head.
4. Show the invoice verdict confirmed with the tx hash. Say plainly: this is a real USDT payment observed through the mixnet, not sent by us, no funds moved.
5. Show the websocket newHead line. Say: subscriptions travel the mixnet too.
6. Open docs/ROUTING-REPORT-LIVE.md. Walk the four parts: flows, source IP, bypass check, latency. Point at the clearnet rows and the proxy limit. Honesty is the pitch.
7. Close with the trust shift: IP moves to the entry gateway, query content stays visible to the RPC provider, bootstrap stays clearnet.
