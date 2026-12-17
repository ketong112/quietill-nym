import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { buildCsp } from '../src/csp.mjs';
const files = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'],
  '/styles.css': ['styles.css', 'text/css'] };
createServer(async (req, res) => {
  const entry = files[req.url];
  if (!entry) { res.writeHead(404).end('not found'); return; }
  const body = await readFile(new URL(`../public/${entry[0]}`, import.meta.url));
  res.writeHead(200, { 'content-type': entry[1], 'content-security-policy': buildCsp() }).end(body);
}).listen(4173, () => console.log('QuietTill UI at http://localhost:4173 with CSP leak guard'));
