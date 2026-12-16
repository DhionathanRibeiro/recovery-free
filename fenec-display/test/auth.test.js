'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { makeSecret, makeProof, checkProof, nonce, Throttle } = require('../src/main/auth');
const { KEYS } = require('../src/main/keymap');

test('a prova da senha certa passa e a errada não', () => {
  const secret = makeSecret('raposa-do-deserto');
  const n = nonce();
  assert.ok(checkProof(secret, n, makeProof('raposa-do-deserto', secret.salt, n)));
  assert.ok(!checkProof(secret, n, makeProof('raposa', secret.salt, n)));
  // A prova de um desafio não serve para outro.
  assert.ok(!checkProof(secret, nonce(), makeProof('raposa-do-deserto', secret.salt, n)));
  assert.ok(!checkProof(secret, n, 'lixo'));
  assert.ok(!checkProof(null, n, makeProof('x', secret.salt, n)));
});

test('o sal muda a cada senha salva', () => {
  const a = makeSecret('mesma');
  const b = makeSecret('mesma');
  assert.notStrictEqual(a.salt, b.salt);
  assert.notStrictEqual(a.hash, b.hash);
  assert.ok(!JSON.stringify(a).includes('mesma'));
});

test('5 erros bloqueiam por um tempo, e um acerto zera', () => {
  const t = new Throttle(5, 1000);
  for (let i = 0; i < 4; i++) t.fail('1', 0);
  assert.ok(!t.blocked('1', 10));
  t.fail('1', 20);
  assert.ok(t.blocked('1', 30));
  assert.ok(!t.blocked('1', 2000));
  t.fail('2', 0);
  t.ok('2');
  assert.ok(!t.blocked('2', 1));
});

test('tabela de teclas cobre o teclado ABNT2 nos três sistemas', () => {
  for (const code of ['KeyA', 'Digit1', 'Enter', 'Space', 'ShiftLeft', 'ControlLeft', 'AltLeft', 'Backquote', 'IntlBackslash', 'IntlRo', 'NumpadComma', 'Semicolon', 'Slash', 'ArrowUp', 'Delete', 'F5']) {
    const k = KEYS.get(code);
    assert.ok(k, code);
    assert.ok(k.win != null && k.linux != null, code);
  }
  // Teclas estendidas no Windows levam o prefixo E0.
  assert.ok(KEYS.get('ArrowLeft').win & 0xe000);
  assert.ok(!(KEYS.get('KeyA').win & 0xe000));
  // Sem códigos repetidos por sistema.
  for (const os of ['win', 'mac', 'linux']) {
    const vals = [...KEYS.values()].map((k) => k[os]).filter((v) => v != null);
    assert.strictEqual(new Set(vals).size, vals.length, os);
  }
});
