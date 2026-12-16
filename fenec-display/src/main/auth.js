// Senha de acesso não supervisionado, sem nunca mandar a senha pela rede.
//
// O computador acessado guarda só sal + derivação scrypt da senha. A cada pedido ele manda um
// desafio aleatório (nonce); quem quer entrar responde HMAC(scrypt(senha, sal), nonce). Assim a
// senha não trafega, uma resposta gravada não serve de novo e o servidor no meio não aprende nada.
'use strict';

const crypto = require('crypto');

const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function derive(password, saltHex) {
  return crypto.scryptSync(String(password).normalize('NFC'), Buffer.from(saltHex, 'hex'), 32, SCRYPT).toString('hex');
}

/** Gera o que fica salvo nos Ajustes. */
function makeSecret(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: derive(password, salt) };
}

const nonce = () => crypto.randomBytes(24).toString('hex');

const proofFromHash = (hashHex, nonceHex) => crypto.createHmac('sha256', Buffer.from(hashHex, 'hex')).update(nonceHex).digest('hex');

/** Calculado por quem quer entrar, com a senha digitada. */
const makeProof = (password, saltHex, nonceHex) => proofFromHash(derive(password, saltHex), nonceHex);

/** Conferido pelo computador acessado, em tempo constante. */
function checkProof(secret, nonceHex, proof) {
  if (!secret || !secret.hash || typeof proof !== 'string' || !/^[0-9a-f]{64}$/.test(proof)) return false;
  const want = Buffer.from(proofFromHash(secret.hash, nonceHex), 'hex');
  return crypto.timingSafeEqual(want, Buffer.from(proof, 'hex'));
}

/** Freio contra adivinhação: 5 erros em 10 minutos bloqueiam aquele número por 10 minutos. */
class Throttle {
  constructor(max = 5, windowMs = 10 * 60 * 1000) {
    this.max = max;
    this.windowMs = windowMs;
    this.fails = new Map();
  }
  blocked(key, now = Date.now()) {
    const f = this.fails.get(key);
    if (!f) return false;
    if (now - f.first > this.windowMs) {
      this.fails.delete(key);
      return false;
    }
    return f.count >= this.max;
  }
  fail(key, now = Date.now()) {
    const f = this.fails.get(key);
    if (!f || now - f.first > this.windowMs) this.fails.set(key, { first: now, count: 1 });
    else f.count++;
  }
  ok(key) {
    this.fails.delete(key);
  }
}

module.exports = { makeSecret, makeProof, checkProof, nonce, Throttle };
