// Arquivos para o gerenciador de arquivos da sessão: listar pastas, ler e gravar em pedaços.
// Usado dos dois lados: por quem envia/recebe localmente e, no computador acessado, só quando a
// pessoa liberou "Arquivos" para aquela sessão (main.js confere isso antes de chamar).
'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');

const CHUNK = 64 * 1024;

async function roots() {
  if (process.platform === 'win32') {
    const letters = 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    const found = await Promise.all(letters.map((l) => fsp.access(`${l}:\\`).then(() => `${l}:\\`, () => null)));
    return found.filter(Boolean);
  }
  return ['/'];
}

async function list(dir) {
  const target = dir ? path.resolve(dir) : os.homedir();
  const names = await fsp.readdir(target, { withFileTypes: true });
  const items = await Promise.all(
    names
      .filter((d) => !d.name.startsWith('.') || process.platform === 'win32')
      .map(async (d) => {
        const full = path.join(target, d.name);
        try {
          const st = await fsp.stat(full);
          return { name: d.name, path: full, dir: st.isDirectory(), size: st.isDirectory() ? 0 : st.size, mtime: st.mtimeMs };
        } catch {
          return null; // sem permissão, link quebrado…
        }
      }),
  );
  const parent = path.dirname(target);
  return {
    path: target,
    parent: parent !== target ? parent : null,
    home: os.homedir(),
    roots: await roots(),
    sep: path.sep,
    items: items.filter(Boolean).sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name, 'pt-BR', { numeric: true }) : a.dir ? -1 : 1)),
  };
}

/** Nome livre na pasta: "foto.jpg" vira "foto (2).jpg" se já existir. */
function freeName(dir, name) {
  const safe = path.basename(String(name)).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_') || 'arquivo';
  const ext = path.extname(safe);
  const base = safe.slice(0, safe.length - ext.length);
  let candidate = path.join(dir, safe);
  for (let i = 2; fs.existsSync(candidate); i++) candidate = path.join(dir, `${base} (${i})${ext}`);
  return candidate;
}

class Handles {
  constructor() {
    this.map = new Map();
    this.next = 1;
  }

  async openRead(file) {
    const st = await fsp.stat(file);
    if (!st.isFile()) throw new Error('Não é um arquivo');
    const fh = await fsp.open(file, 'r');
    const h = this.next++;
    this.map.set(h, { fh, pos: 0, size: st.size, path: file, mode: 'r' });
    return { handle: h, size: st.size, name: path.basename(file) };
  }

  async read(h, size = CHUNK) {
    const e = this.map.get(h);
    if (!e || e.mode !== 'r') throw new Error('Arquivo fechado');
    const buf = Buffer.alloc(Math.min(size, CHUNK * 4));
    const { bytesRead } = await e.fh.read(buf, 0, buf.length, e.pos);
    e.pos += bytesRead;
    return buf.subarray(0, bytesRead);
  }

  async openWrite(dir, name) {
    await fsp.mkdir(dir, { recursive: true });
    const target = freeName(dir, name);
    const part = `${target}.fenecpart`;
    const fh = await fsp.open(part, 'w');
    const h = this.next++;
    this.map.set(h, { fh, path: target, part, mode: 'w', written: 0 });
    return { handle: h, path: target };
  }

  async write(h, data) {
    const e = this.map.get(h);
    if (!e || e.mode !== 'w') throw new Error('Arquivo fechado');
    await e.fh.write(data);
    e.written += data.length;
    return e.written;
  }

  /** Fecha. Na gravação, ok=true troca o ".fenecpart" pelo nome final; ok=false apaga o pedaço. */
  async close(h, ok = true) {
    const e = this.map.get(h);
    if (!e) return null;
    this.map.delete(h);
    await e.fh.close().catch(() => {});
    if (e.mode === 'w') {
      if (ok) {
        const final = fs.existsSync(e.path) ? freeName(path.dirname(e.path), path.basename(e.path)) : e.path;
        await fsp.rename(e.part, final);
        return final;
      }
      await fsp.unlink(e.part).catch(() => {});
    }
    return e.path;
  }

  async closeAll() {
    await Promise.all([...this.map.keys()].map((h) => this.close(h, false)));
  }
}

module.exports = { list, Handles, freeName, CHUNK };
