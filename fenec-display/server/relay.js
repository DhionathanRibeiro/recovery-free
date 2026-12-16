#!/usr/bin/env node
// Servidor de sinalização do Fenec Display.
//
// Ele só apresenta um computador ao outro: cada app se registra com o seu número (ID de 9 dígitos)
// e as mensagens de combinação da conexão (oferta, resposta, candidatos de rede, pedido de acesso)
// passam por aqui. A imagem, o teclado, o mouse e os arquivos vão direto de um computador ao outro,
// criptografados de ponta a ponta pelo WebRTC (DTLS-SRTP): o servidor nunca os vê.
//
// O mesmo código roda embutido em cada app (para a rede local, sem internet) e sozinho, para quem
// quiser um servidor próprio na internet:
//
//   node server/relay.js [--port 21118] [--host 0.0.0.0] [--data ids.json]
//   PORT=21118 node server/relay.js
'use strict';

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const { WebSocketServer } = require('ws');

const PROTOCOL = 1;
const ID_RE = /^[1-9]\d{8}$/;
const MAX_PAYLOAD = 256 * 1024;

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

/** O número de um computador sai da sua chave secreta: o mesmo computador tem sempre o mesmo número. */
function idFromKey(key) {
  const n = BigInt(`0x${sha(key).slice(0, 15)}`);
  return String((n % 900000000n) + 100000000n);
}

function createRelay({ port = 21118, host = '0.0.0.0', dataFile = null, log = () => {}, server = null, owner = null } = {}) {
  // owner: () => id do dono, no servidor embutido de cada app. Quem conecta pelo IP manda para "host".
  const online = new Map(); // id -> { ws, name, keyHash, ip }
  // Números já vistos: impede que alguém "roube" o número de um computador desligado.
  let known = {};
  if (dataFile) {
    try {
      known = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    } catch {
      known = {};
    }
  }
  let saveTimer = null;
  const persist = () => {
    if (!dataFile || saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      try {
        fs.writeFileSync(`${dataFile}.tmp`, JSON.stringify(known));
        fs.renameSync(`${dataFile}.tmp`, dataFile);
      } catch (err) {
        log('falha ao salvar', err.message);
      }
    }, 1000);
  };

  const httpServer =
    server ||
    http.createServer((req, res) => {
      if (req.url === '/health') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: true, app: 'fenec-display', protocol: PROTOCOL, online: online.size }));
        return;
      }
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Servidor do Fenec Display. Use o endereço ws:// (ou wss://) deste servidor nos Ajustes do app.\n');
    });

  const wss = new WebSocketServer({ server: httpServer, maxPayload: MAX_PAYLOAD });
  // Erros do servidor (porta ocupada, por exemplo) chegam pela promessa `listening`.
  wss.on('error', () => {});

  const send = (ws, msg) => {
    if (ws.readyState === 1) ws.send(JSON.stringify(msg));
  };

  wss.on('connection', (ws, req) => {
    const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress;
    let me = null;
    ws.isAlive = true;
    // Limite simples de mensagens: 200 a cada 5 s por conexão.
    let budget = 200;
    const refill = setInterval(() => (budget = 200), 5000);

    ws.on('pong', () => (ws.isAlive = true));

    ws.on('message', (raw) => {
      if (--budget < 0) return;
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;

      if (msg.t === 'hello') {
        const key = String(msg.key || '');
        if (key.length < 32) return send(ws, { t: 'error', code: 'bad-key' });
        const id = idFromKey(key);
        const keyHash = sha(key);
        if (known[id] && known[id] !== keyHash) return send(ws, { t: 'error', code: 'id-taken' });
        const current = online.get(id);
        if (current && current.ws !== ws) {
          // O mesmo computador reconectou (rede caiu e voltou): a conexão antiga sai.
          send(current.ws, { t: 'error', code: 'replaced' });
          current.ws.close();
        }
        known[id] = keyHash;
        persist();
        me = id;
        online.set(id, { ws, name: String(msg.name || '').slice(0, 64), keyHash, ip });
        log(`+ ${id} (${ip})`);
        return send(ws, { t: 'welcome', id, protocol: PROTOCOL });
      }

      if (!me) return send(ws, { t: 'error', code: 'hello-first' });

      if (msg.t === 'relay') {
        let to = String(msg.to || '');
        if (to === 'host' && owner) to = owner() || '';
        const sid = String(msg.sid || '').slice(0, 64);
        const peer = online.get(to);
        if (!peer) return send(ws, { t: 'error', code: 'offline', to, sid });
        return send(peer.ws, { t: 'relay', from: me, name: online.get(me)?.name || '', sid, data: msg.data });
      }

      if (msg.t === 'lookup') {
        const ids = (Array.isArray(msg.ids) ? msg.ids : []).slice(0, 200).map(String);
        return send(ws, { t: 'presence', online: ids.filter((id) => ID_RE.test(id) && online.has(id)) });
      }

      if (msg.t === 'ping') return send(ws, { t: 'pong' });
    });

    ws.on('close', () => {
      clearInterval(refill);
      if (me && online.get(me)?.ws === ws) {
        online.delete(me);
        log(`- ${me}`);
      }
    });
    ws.on('error', () => {});
  });

  // Conexões mortas (computador que sumiu sem avisar) saem em até 60 s.
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      try {
        ws.ping();
      } catch {}
    }
  }, 30000);

  const listening = server
    ? Promise.resolve()
    : new Promise((resolve, reject) => {
        httpServer.once('error', (err) => {
          clearInterval(heartbeat);
          reject(err);
        });
        httpServer.listen(port, host, () => {
          httpServer.removeAllListeners('error');
          httpServer.on('error', () => {});
          resolve();
        });
      });

  return {
    listening,
    get port() {
      const a = httpServer.address();
      return a && typeof a === 'object' ? a.port : port;
    },
    online,
    close() {
      clearInterval(heartbeat);
      if (saveTimer) clearTimeout(saveTimer);
      for (const ws of wss.clients) ws.terminate();
      wss.close();
      return new Promise((resolve) => (server ? resolve() : httpServer.close(() => resolve())));
    },
  };
}

module.exports = { createRelay, idFromKey, PROTOCOL };

if (require.main === module) {
  const arg = (name, fallback) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > 0 ? process.argv[i + 1] : fallback;
  };
  const port = Number(arg('port', process.env.PORT || 21118));
  const host = arg('host', process.env.HOST || '0.0.0.0');
  const dataFile = arg('data', process.env.DATA_FILE || null);
  const relay = createRelay({ port, host, dataFile, log: (...a) => console.log(new Date().toISOString(), ...a) });
  relay.listening.then(
    () => console.log(`Fenec Display · servidor de sinalização em ws://${host}:${relay.port}`),
    (err) => {
      console.error('Não foi possível abrir a porta:', err.message);
      process.exit(1);
    },
  );
  const stop = () => relay.close().then(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
