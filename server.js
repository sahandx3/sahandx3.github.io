// Tiny local game server (no installs needed). Started by start.bat.
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const PORT = Number(process.env.PORT) || 8000, ROOT = __dirname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png' };

// Developer Mode saves here: only groups of plain numbers are accepted, written to settings.json
function validSettings(d) {
  const ok = k => /^[A-Za-z0-9]{1,30}$/.test(k), plain = o => o && typeof o === 'object' && !Array.isArray(o);
  if (!plain(d) || Object.keys(d).length > 40) return false;
  return Object.entries(d).every(([g, fields]) => ok(g) && plain(fields) && Object.keys(fields).length <= 60 &&
    Object.entries(fields).every(([k, v]) => ok(k) && typeof v === 'number' && isFinite(v)));
}
function saveSettings(req, res) {
  let body = '';
  const reply = (code, ok) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok })); };
  req.on('data', c => { body += c; if (body.length > 100000) { reply(413, false); req.destroy(); } });
  req.on('end', () => {
    let data;
    try { data = JSON.parse(body); } catch { return reply(400, false); }
    if (!validSettings(data)) return reply(400, false);
    fs.writeFile(path.join(ROOT, 'settings.json'), JSON.stringify(data, null, 2), err => {
      if (!err) console.log(' Developer Mode: settings saved ' + new Date().toLocaleTimeString());
      reply(err ? 500 : 200, !err);
    });
  });
}

const server = http.createServer((req, res) => {
  if (req.method === 'POST') return req.url === '/save-settings' ? saveSettings(req, res) : (res.writeHead(404), res.end());
  let name;
  try { name = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end(); }
  if (name === '/') name = '/index.html';
  const file = path.join(ROOT, name), type = TYPES[path.extname(file).toLowerCase()];
  if (!type || !file.startsWith(ROOT + path.sep)) { res.writeHead(404); return res.end('Not found'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

// ---------- Multiplayer: a tiny WebSocket relay for two devices ----------
// The first device to join is the host (runs the battle), the second is the guest. Messages are passed between them.
const crypto = require('crypto');
let peers = [];
const lanAddrs = () => Object.values(os.networkInterfaces()).flat()
  .filter(a => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map(a => 'http://' + a.address + ':' + PORT);
function wsSend(sock, obj) {
  if (sock.destroyed) return;
  const data = Buffer.from(typeof obj === 'string' ? obj : JSON.stringify(obj)), n = data.length;
  const head = n < 126 ? Buffer.from([0x81, n]) : n < 65536 ? Buffer.from([0x81, 126, n >> 8, n & 255])
    : Buffer.concat([Buffer.from([0x81, 127]), (b => (b.writeBigUInt64BE(BigInt(n)), b))(Buffer.alloc(8))]);
  sock.write(Buffer.concat([head, data]));
}
function roles() {
  const n = peers.filter(p => p.role).length;
  peers.forEach(p => { wsSend(p.sock, { type: 'hello', role: p.role, addrs: lanAddrs() }); wsSend(p.sock, { type: 'peers', n }); });
}
server.on('upgrade', (req, sock) => {
  const key = req.headers['sec-websocket-key'];
  if (req.url !== '/mp' || !key) return sock.destroy();
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' +
    crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
  sock.setNoDelay(true);   // send each update right away (no batching delay)
  if (peers.length >= 4) { wsSend(sock, { type: 'full' }); return sock.end(); }
  const me = { sock, role: '' };
  peers.push(me); roles();
  console.log(' Multiplayer: a device joined (' + peers.length + '/2)');
  let buf = Buffer.alloc(0);
  sock.on('data', chunk => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const op = buf[0] & 15; let len = buf[1] & 127, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      if (len > 2e6) return sock.destroy();
      if (buf.length < off + 4 + len) return;
      const mask = buf.slice(off, off + 4), data = buf.slice(off + 4, off + 4 + len);
      for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
      buf = buf.slice(off + 4 + len);
      if (op === 8) return sock.end();                                   // close
      if (op === 9) { sock.write(Buffer.concat([Buffer.from([0x8a, data.length]), data])); continue; }   // ping -> pong
      if (op !== 1) continue;
      const txt = data.toString();
      if (txt.startsWith('{"type":"want"')) {   // the player pressed Host or Join
        let w; try { w = JSON.parse(txt).role; } catch { continue; }
        if (w !== 'host' && w !== 'guest') continue;
        if (peers.some(p => p !== me && p.role === w)) wsSend(sock, { type: 'taken', role: w }); else me.role = w;
        roles(); continue;
      }
      if (me.role) for (const p of peers) if (p !== me && p.role) wsSend(p.sock, txt);   // relay to the other player
    }
  });
  const leave = () => {
    if (!peers.includes(me)) return;
    peers = peers.filter(p => p !== me);
    console.log(' Multiplayer: a device left (' + peers.length + '/2)');
    peers.forEach(p => wsSend(p.sock, { type: 'left' }));
    roles();
  };
  sock.on('close', leave); sock.on('error', leave);
});

server.on('error', e => {
  console.log(e.code === 'EADDRINUSE'
    ? ' Port 8000 is already in use. Close the other game window and try again.'
    : ' Could not start: ' + e.message);
  process.exitCode = 1;
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('\n Dota 2D Wars is running!\n\n On this PC:     http://localhost:' + PORT +
              '\n Developer Mode: http://localhost:' + PORT + '/developer.html\n\n On your phone, use the line for the network it is on:');
  for (const [name, list] of Object.entries(os.networkInterfaces()))
    for (const a of list)
      if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
        console.log('   http://' + a.address + ':' + PORT + '   (' + name + ')');
  console.log('\n If Windows Firewall asks, click Allow.\n Keep this window open while you play. Close it to stop.\n');
});
