// Karakter portrelerini 3B modellerden üretir: node tools/portraits.mjs [chrome yolu]
// golfer.js içindeki bir karakter değişince yeniden çalıştır.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.argv[2] || (process.platform === 'win32'
  ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'google-chrome');
const PORT = 9399;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript' };

const server = http.createServer(async (req, res) => {
  const file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try {
    if (!file.startsWith(ROOT + path.sep)) throw new Error('dışarıda');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));

const profile = await mkdtemp(path.join(tmpdir(), 'golf-portre-'));
const url = `http://127.0.0.1:${server.address().port}/tools/portraits.html`;
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--enable-unsafe-swiftshader', '--no-first-run', url], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let page;
  for (let i = 0; i < 60 && !page; i++) {
    await wait(250);
    const tabs = await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json()).catch(() => []);
    page = tabs.find((t) => t.url === url);
  }
  if (!page) throw new Error('Chrome açılamadı');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, fail) => ws.on('open', ok).on('error', fail));
  const evaluate = (expression) => new Promise((ok) => {
    ws.once('message', (d) => ok(JSON.parse(d).result?.result?.value));
    ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }));
  });
  let list;
  for (let i = 0; i < 60 && !list; i++) { list = await evaluate('window.portraits'); if (!list) await wait(250); }
  if (!list) throw new Error('Portreler çizilemedi');
  for (const [id, data] of list) await writeFile(path.join(ROOT, 'public/img', `${id}.webp`), Buffer.from(data.split(',')[1], 'base64'));
  console.log(`${list.length} portre yazıldı`);
  ws.close();
} finally {
  chrome.kill();
  server.close();
}
