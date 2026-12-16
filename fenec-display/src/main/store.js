// Persistência simples em JSON dentro da pasta de dados do usuário.
const fs = require('fs');
const path = require('path');

class JsonStore {
  constructor(file, defaults) {
    this.file = file;
    this.defaults = defaults;
    this.data = this._load();
  }

  _load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (Array.isArray(this.defaults)) return Array.isArray(raw) ? raw : [...this.defaults];
      return { ...this.defaults, ...raw };
    } catch {
      return Array.isArray(this.defaults) ? [...this.defaults] : { ...this.defaults };
    }
  }

  save() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
      fs.renameSync(tmp, this.file);
    } catch (err) {
      console.error('Falha ao salvar', this.file, err);
    }
  }
}

module.exports = { JsonStore };
