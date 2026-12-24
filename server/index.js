import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { randomInt } from 'node:crypto';
import { WebSocketServer } from 'ws';
import QRCode from 'qrcode';
import { Room } from './room.js';
import { lanAddress, certificate } from './net.js';

// Yerel kullanım: HTTP (bu bilgisayar) + HTTPS (telefonlar).
// Barındırma: PUBLIC_URL verilirse TLS'i önündeki sunucu çözer, yalnızca HTTP açılır.
// Render bu adresi RENDER_EXTERNAL_URL ile kendisi bildirir.
const HTTP_PORT = Number(process.env.PORT) || 8080;
const HTTPS_PORT = Number(process.env.HTTPS_PORT) || 8443;
const PUBLIC_URL = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL)?.replace(/\/+$/, '') || null;

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGES = { '/': 'index.html', '/watch': 'watch.html', '/play': 'play.html' };
const MOUNTS = [
  ['/vendor/three/', path.join(ROOT, 'node_modules/three/build')],
  ['/vendor/addons/', path.join(ROOT, 'node_modules/three/examples/jsm')],
  ['/vendor/archivo/', path.join(ROOT, 'node_modules/@fontsource-variable/archivo/files')],
  ['/', path.join(ROOT, 'public')],
];
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
};

const ip = PUBLIC_URL ? null : await lanAddress();
const playBase = PUBLIC_URL || `https://${ip}:${HTTPS_PORT}`;

// --- Odalar ---

const rooms = new Map();
const LETTERS = 'ABCDEFGHJKLMNPRSTUVYZ'; // Karışan harfler (I, O, Q) yok.

function createRoom() {
  if (rooms.size >= 200) return null;
  let code;
  do code = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (rooms.has(code));
  const room = new Room(code);
  rooms.set(code, room);
  return room;
}

setInterval(() => {
  for (const [code, room] of rooms) {
    if (room.empty && Date.now() - room.touched > 20 * 60e3) { room.destroy(); rooms.delete(code); }
  }
}, 60e3).unref();

// --- HTTP ---

const gzipCache = new Map();

function sendFile(req, res, file, vendor) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Bulunamadı'); }
    const ext = path.extname(file);
    const etag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`;
    const head = {
      'Content-Type': TYPES[ext] || 'application/octet-stream', ETag: etag,
      'Cache-Control': vendor ? 'public, max-age=86400' : 'no-cache', 'X-Content-Type-Options': 'nosniff',
    };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, head); return res.end(); }
    if (ext === '.woff2' || ext === '.webp' || !/\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      res.writeHead(200, { ...head, 'Content-Length': st.size });
      return fs.createReadStream(file).pipe(res);
    }
    const hit = gzipCache.get(file);
    const reply = (buf) => { res.writeHead(200, { ...head, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' }); res.end(buf); };
    if (hit?.etag === etag) return reply(hit.buf);
    fs.readFile(file, (e, raw) => {
      if (e) { res.writeHead(500); return res.end(); }
      zlib.gzip(raw, (e2, buf) => {
        if (e2) { res.writeHead(500); return res.end(); }
        gzipCache.set(file, { etag, buf });
        reply(buf);
      });
    });
  });
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end(); }

  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }

  if (pathname === '/qr.svg') {
    const code = String(url.searchParams.get('oda') || '').toUpperCase();
    if (!/^[A-Z]{4}$/.test(code)) { res.writeHead(400); return res.end(); }
    const svg = await QRCode.toString(`${playBase}/play?oda=${code}`, {
      type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#12372a', light: '#0000' },
    });
    res.writeHead(200, { 'Content-Type': TYPES['.svg'], 'Cache-Control': 'no-cache' });
    return res.end(svg);
  }

  // Oyuncu sayfası HTTP'den açılırsa sensör çalışmaz; HTTPS'e yönlendir.
  const host = (req.headers.host || '').split(':')[0];
  if (pathname === '/play' && !PUBLIC_URL && !req.socket.encrypted && host !== 'localhost' && host !== '127.0.0.1') {
    res.writeHead(302, { Location: `https://${host}:${HTTPS_PORT}/play${url.search}` });
    return res.end();
  }

  if (PAGES[pathname]) return sendFile(req, res, path.join(ROOT, 'public', PAGES[pathname]));
  for (const [prefix, dir] of MOUNTS) {
    if (!pathname.startsWith(prefix)) continue;
    const file = path.join(dir, pathname.slice(prefix.length));
    if (!file.startsWith(dir + path.sep)) { res.writeHead(403); return res.end(); }
    return sendFile(req, res, file, prefix !== '/');
  }
}

const onRequest = (req, res) => handle(req, res).catch((err) => {
  console.error(err);
  if (!res.headersSent) res.writeHead(500);
  res.end();
});

// --- WebSocket ---

const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });

wss.on('connection', (ws) => {
  let room = null, player = null, viewer = false, host = false;
  let budget = 120; // Saniyede en fazla mesaj
  const refill = setInterval(() => { budget = 120; }, 1000);
  ws.alive = true;

  const conn = {
    sendRaw: (data) => { if (ws.readyState === 1 && ws.bufferedAmount < 1e6) ws.send(data); },
    send: (msg) => conn.sendRaw(JSON.stringify(msg)),
    replaced: () => { conn.send({ t: 'replaced' }); player = null; room = null; ws.close(); },
  };

  const handlers = {
    view(m) {
      if (room) return;
      const wanted = String(m.room || '').toUpperCase();
      room = wanted ? rooms.get(wanted) : createRoom();
      if (!room) return conn.send({ t: 'error', code: 'room', text: wanted ? `${wanted} kodlu oda bulunamadı.` : 'Yeni oda açılamadı.' });
      viewer = true;
      host = !wanted || m.hostKey === room.hostKey;
      conn.send({ t: 'viewing', room: room.code, hostKey: host ? room.hostKey : null, playUrl: playBase.replace(/^https?:\/\//, '') });
      room.addViewer(conn);
    },
    join(m) {
      if (room) return;
      const wanted = String(m.room || '').toUpperCase();
      const r = rooms.get(wanted);
      if (!r) return conn.send({ t: 'error', code: 'room', text: `${wanted || 'Bu'} kodlu oda bulunamadı.` });
      const out = r.join(conn, m);
      if (out.error) return conn.send({ t: 'error', code: 'full', text: out.error });
      room = r;
      player = out.player;
      conn.send({ t: 'joined', id: player.id, token: player.token, room: r.code });
      conn.send(r.snapshot());
    },
    setup(m) { if (player || host) room.setup(m); },
    look(m) { if (player) room.look(player, m.char); },
    start() { if (player || host) room.start(); },
    next() { if (player || host) room.next(); },
    skip() { if (host) room.skip(); },
    aim(m) { if (player) room.aim(player, m.a); },
    club(m) { if (player) room.club(player, m.id); },
    arm(m) { if (player) room.arm(player, m.on); },
    pose(m) { if (player) room.pose(player, m.a, m.w); },
    swing(m) { if (player) room.swing(player, m); },
    back() { if (player) room.back(player); },
    leave() { if (player) { const p = player, r = room; player = null; room = null; r.leave(p); } },
  };

  ws.on('message', (data, binary) => {
    if (binary || --budget < 0) return;
    let m;
    try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m.t !== 'string' || !Object.hasOwn(handlers, m.t)) return;
    if (!room && m.t !== 'view' && m.t !== 'join') return;
    handlers[m.t](m);
  });
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('close', () => {
    clearInterval(refill);
    if (viewer) room?.removeViewer(conn);
    if (player) room?.dropPlayer(player, conn);
  });
});

// Ekranı kapanan ya da ağdan kopan telefonları yakala.
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 8000).unref();

function listen(server, port) {
  server.on('upgrade', (req, socket, head) => {
    if (new URL(req.url, 'http://x').pathname !== '/ws') return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });
  server.on('error', (err) => {
    console.error(err.code === 'EADDRINUSE' ? `Port ${port} kullanımda. PORT / HTTPS_PORT ile başka port verebilirsin.` : err);
    process.exit(1);
  });
  return new Promise((ok) => server.listen(port, ok));
}

await listen(http.createServer(onRequest), HTTP_PORT);
if (!PUBLIC_URL) {
  const { key, cert } = await certificate(path.join(ROOT, '.cert'), ip);
  await listen(https.createServer({ key, cert }, onRequest), HTTPS_PORT);
}

console.log(`
  Golf hazır

  Büyük ekran (bu bilgisayar) : ${PUBLIC_URL || `http://localhost:${HTTP_PORT}`}
  Telefonlar (aynı Wi-Fi)     : ${playBase}
`);
