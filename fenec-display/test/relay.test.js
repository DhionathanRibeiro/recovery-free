'use strict';
const test = require('node:test');
const assert = require('node:assert');
const WebSocket = require('ws');
const { createRelay, idFromKey } = require('../server/relay');

const KEY_A = 'a'.repeat(64);
const KEY_B = 'b'.repeat(64);

function client(port, key, name) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`);
  const inbox = [];
  const waiters = [];
  ws.on('message', (raw) => {
    const msg = JSON.parse(raw);
    const i = waiters.findIndex((w) => w.pred(msg));
    if (i >= 0) waiters.splice(i, 1)[0].resolve(msg);
    else inbox.push(msg);
  });
  const next = (pred = () => true) => {
    const i = inbox.findIndex(pred);
    if (i >= 0) return Promise.resolve(inbox.splice(i, 1)[0]);
    return new Promise((resolve) => waiters.push({ pred, resolve }));
  };
  const ready = new Promise((r) => ws.on('open', r)).then(() => ws.send(JSON.stringify({ t: 'hello', key, name })));
  return { ws, next, ready, send: (m) => ws.send(JSON.stringify(m)) };
}

test('o número sai da chave: 9 dígitos e sempre o mesmo', () => {
  const id = idFromKey(KEY_A);
  assert.match(id, /^[1-9]\d{8}$/);
  assert.strictEqual(idFromKey(KEY_A), id);
  assert.notStrictEqual(idFromKey(KEY_B), id);
});

test('registra, repassa mensagens e avisa quem está offline', async () => {
  const relay = createRelay({ port: 0, host: '127.0.0.1' });
  await relay.listening;
  const a = client(relay.port, KEY_A, 'A');
  const b = client(relay.port, KEY_B, 'B');
  await Promise.all([a.ready, b.ready]);
  const wa = await a.next((m) => m.t === 'welcome');
  const wb = await b.next((m) => m.t === 'welcome');
  assert.strictEqual(wa.id, idFromKey(KEY_A));

  a.send({ t: 'relay', to: wb.id, sid: 'sessao-teste-1', data: { k: 'request' } });
  const got = await b.next((m) => m.t === 'relay');
  assert.deepStrictEqual(got, { t: 'relay', from: wa.id, name: 'A', sid: 'sessao-teste-1', data: { k: 'request' } });

  a.send({ t: 'relay', to: '999999999', sid: 'x', data: {} });
  const err = await a.next((m) => m.t === 'error');
  assert.strictEqual(err.code, 'offline');

  a.send({ t: 'lookup', ids: [wb.id, '123456789'] });
  const p = await a.next((m) => m.t === 'presence');
  assert.deepStrictEqual(p.online, [wb.id]);

  a.ws.close();
  b.ws.close();
  await relay.close();
});

test('"host" chega ao dono do servidor embutido (conexão por IP)', async () => {
  const owner = idFromKey(KEY_B);
  const relay = createRelay({ port: 0, host: '127.0.0.1', owner: () => owner });
  await relay.listening;
  const a = client(relay.port, KEY_A, 'A');
  const b = client(relay.port, KEY_B, 'B');
  await Promise.all([a.ready, b.ready]);
  await a.next((m) => m.t === 'welcome');
  await b.next((m) => m.t === 'welcome');
  a.send({ t: 'relay', to: 'host', sid: 'sessao-ip', data: { k: 'request' } });
  const got = await b.next((m) => m.t === 'relay');
  assert.strictEqual(got.sid, 'sessao-ip');
  a.ws.close();
  b.ws.close();
  await relay.close();
});

test('o número de um computador não pode ser tomado por outra chave', async () => {
  const relay = createRelay({ port: 0, host: '127.0.0.1' });
  await relay.listening;
  const a = client(relay.port, KEY_A, 'A');
  await a.ready;
  await a.next((m) => m.t === 'welcome');
  // Uma chave curta é recusada.
  const bad = client(relay.port, 'curta', 'X');
  await bad.ready;
  assert.strictEqual((await bad.next()).code, 'bad-key');
  // Antes do hello, nada passa.
  const c = new WebSocket(`ws://127.0.0.1:${relay.port}`);
  await new Promise((r) => c.on('open', r));
  c.send(JSON.stringify({ t: 'relay', to: idFromKey(KEY_A), sid: 's', data: {} }));
  const reply = await new Promise((r) => c.once('message', (m) => r(JSON.parse(m))));
  assert.strictEqual(reply.code, 'hello-first');
  for (const x of [a.ws, bad.ws, c]) x.close();
  await relay.close();
});
