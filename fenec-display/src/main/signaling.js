// Conexões com servidores de sinalização (o embutido de cada computador na rede local e,
// se configurado, um servidor na internet) e a descoberta de computadores por perto.
'use strict';

const { EventEmitter } = require('events');
const dgram = require('dgram');
const os = require('os');
const WebSocket = require('ws');

class Endpoint extends EventEmitter {
  /**
   * @param {string} url      ws://host:porta
   * @param {object} me       { key, name }
   * @param {boolean} keep    reconectar sempre (servidor próprio) ou só enquanto for usado
   */
  constructor(url, me, keep) {
    super();
    this.url = url;
    this.me = me;
    this.keep = keep;
    this.ws = null;
    this.state = 'idle'; // idle · connecting · online · offline · error
    this.error = null;
    this.queue = [];
    this.retry = 0;
    this.timer = null;
    this.closed = false;
    this.users = 0;
    this.connect();
  }

  connect() {
    if (this.closed) return;
    clearTimeout(this.timer);
    this.state = 'connecting';
    this.emit('state', this.state);
    let ws;
    try {
      ws = new WebSocket(this.url, { handshakeTimeout: 6000, maxPayload: 256 * 1024 });
    } catch (err) {
      return this.fail(err.message);
    }
    this.ws = ws;
    ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', key: this.me.key, name: this.me.name })));
    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      if (msg.t === 'welcome') {
        this.retry = 0;
        this.state = 'online';
        this.error = null;
        this.emit('state', this.state);
        for (const m of this.queue.splice(0)) ws.send(m);
        return;
      }
      if (msg.t === 'error' && (msg.code === 'id-taken' || msg.code === 'bad-key' || msg.code === 'replaced')) {
        this.error = msg.code;
        if (msg.code !== 'replaced') this.keep = false;
      }
      this.emit('message', msg);
    });
    ws.on('close', () => this.fail(this.error));
    ws.on('error', (err) => (this.error = err.code || err.message));
  }

  fail(reason) {
    if (this.ws) this.ws.removeAllListeners('close');
    this.ws = null;
    this.state = this.closed ? 'idle' : 'offline';
    this.error = reason || this.error;
    this.emit('state', this.state);
    for (const m of this.queue.splice(0)) {
      try {
        const msg = JSON.parse(m);
        if (msg.t === 'relay') this.emit('message', { t: 'error', code: 'unreachable', to: msg.to, sid: msg.sid });
      } catch {}
    }
    if (this.closed || (!this.keep && this.users <= 0)) return;
    const wait = Math.min(30000, 1000 * 2 ** this.retry++);
    this.timer = setTimeout(() => this.connect(), wait);
  }

  send(msg) {
    const raw = JSON.stringify(msg);
    if (this.ws && this.state === 'online') this.ws.send(raw);
    else {
      this.queue.push(raw);
      if (!this.ws && !this.closed) this.connect();
    }
  }

  close() {
    this.closed = true;
    clearTimeout(this.timer);
    try {
      this.ws?.close();
    } catch {}
    this.ws = null;
  }
}

class Signal extends EventEmitter {
  constructor(me) {
    super();
    this.me = me; // { key, id, name }
    this.endpoints = new Map();
  }

  /** Abre (ou reaproveita) a conexão com um servidor. */
  open(url, keep = false) {
    let ep = this.endpoints.get(url);
    if (ep && !ep.closed) {
      if (keep) ep.keep = true;
      if (ep.state === 'offline' && !ep.ws) ep.connect();
      return ep;
    }
    ep = new Endpoint(url, this.me, keep);
    this.endpoints.set(url, ep);
    ep.on('message', (msg) => this.emit('message', url, msg));
    ep.on('state', () => this.emit('state', this.states()));
    return ep;
  }

  use(url) {
    const ep = this.open(url);
    ep.users++;
    return ep;
  }

  release(url) {
    const ep = this.endpoints.get(url);
    if (!ep) return;
    ep.users = Math.max(0, ep.users - 1);
    if (!ep.keep && ep.users === 0) {
      ep.close();
      this.endpoints.delete(url);
    }
  }

  drop(url) {
    const ep = this.endpoints.get(url);
    if (!ep) return;
    ep.close();
    this.endpoints.delete(url);
    this.emit('state', this.states());
  }

  send(url, msg) {
    this.open(url).send(msg);
  }

  relay(url, to, sid, data) {
    this.send(url, { t: 'relay', to, sid, data });
  }

  rename(name) {
    this.me.name = name;
  }

  states() {
    return [...this.endpoints.values()].filter((e) => e.keep).map((e) => ({ url: e.url, state: e.state, error: e.error }));
  }

  closeAll() {
    for (const ep of this.endpoints.values()) ep.close();
    this.endpoints.clear();
  }
}

// ------------------------------------------------------------------ descoberta na rede local
// Cada app anuncia "estou aqui" por UDP broadcast a cada 4 s e escuta os anúncios dos outros.
const DISCOVERY_PORT = 21119;

function broadcastAddresses() {
  const out = new Set(['255.255.255.255']);
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family !== 'IPv4' || a.internal || !a.netmask) continue;
      const ip = a.address.split('.').map(Number);
      const mask = a.netmask.split('.').map(Number);
      out.add(ip.map((b, i) => (b | (~mask[i] & 255)) & 255).join('.'));
    }
  }
  return [...out];
}

function localAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  return out;
}

class Discovery extends EventEmitter {
  constructor(getInfo) {
    super();
    this.getInfo = getInfo; // () => { id, name, port, os }
    this.peers = new Map();
    this.sock = null;
    this.timer = null;
  }

  start() {
    if (this.sock) return;
    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    this.sock = sock;
    sock.on('error', () => this.stop());
    sock.on('message', (buf, rinfo) => {
      let m;
      try {
        m = JSON.parse(buf);
      } catch {
        return;
      }
      if (m.app !== 'fenec-display' || !/^[1-9]\d{8}$/.test(String(m.id))) return;
      const me = this.getInfo();
      if (m.id === me.id) return;
      const before = this.peers.get(m.id);
      this.peers.set(m.id, { id: m.id, name: String(m.name || '').slice(0, 64), os: m.os, ip: rinfo.address, port: Number(m.port) || 21118, seen: Date.now() });
      if (!before || before.ip !== rinfo.address || before.name !== m.name) this.emit('update', this.list());
      // Respondemos direto a quem acabou de chegar, para ele nos ver na hora.
      if (!before && m.hello) this.announce(rinfo.address, false);
    });
    sock.bind(DISCOVERY_PORT, () => {
      try {
        sock.setBroadcast(true);
      } catch {}
      this.announce(null, true);
      this.timer = setInterval(() => {
        this.announce(null, false);
        const now = Date.now();
        let changed = false;
        for (const [id, p] of this.peers) if (now - p.seen > 13000) changed = this.peers.delete(id) || changed;
        if (changed) this.emit('update', this.list());
      }, 4000);
    });
  }

  announce(to, hello) {
    if (!this.sock) return;
    const info = this.getInfo();
    const msg = Buffer.from(JSON.stringify({ app: 'fenec-display', v: 1, id: info.id, name: info.name, port: info.port, os: info.os, hello }));
    for (const addr of to ? [to] : broadcastAddresses()) this.sock.send(msg, DISCOVERY_PORT, addr, () => {});
  }

  list() {
    return [...this.peers.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    try {
      this.sock?.close();
    } catch {}
    this.sock = null;
    if (this.peers.size) {
      this.peers.clear();
      this.emit('update', []);
    }
  }
}

module.exports = { Signal, Discovery, localAddresses, DISCOVERY_PORT };
