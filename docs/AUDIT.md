# Dependency audit before install, 18 Dec 2026

Measured before install with npm view, then installed with scripts disabled.

| Package | Pinned version | Unpacked size | License | Install scripts |
|---|---|---|---|---|
| @nymproject/mix-fetch | 3.1.2 | 29757 bytes | Apache 2.0 | none |
| @nymproject/mix-websocket | 0.3.7 | 16103 bytes | Apache 2.0 | none |
| @nymproject/mix-tunnel | 0.3.7 | 28856966 bytes | Apache 2.0 | none |

mix-tunnel carries the WASM mixnet client, which is why it is large. Total node_modules after install: 29 MB. Install took about 11 seconds. Versions are pinned exact in package.json because the Nym docs warn the mix family API is still settling. No other runtime dependency is used. The core agent code has zero dependencies and the Nym packages load only through dynamic import on the live path.
