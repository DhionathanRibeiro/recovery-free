// Fenec Display: processo principal (Electron).
//
// Janelas:
//   principal  (#)        o número deste computador, conectar a outro, contatos, recentes, ajustes
//   sessão     (#view)    a tela do outro computador, com barra de ferramentas
//   acesso     (#host)    pedido de acesso a este computador e o painel da sessão em andamento
//
// A combinação da conexão passa pelo servidor de sinalização (signaling.js / server/relay.js).
// Depois, imagem, som, teclado, mouse, área de transferência, chat e arquivos vão direto entre os
// computadores por WebRTC, criptografados de ponta a ponta.
'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, nativeTheme, Notification, screen, Tray, Menu, nativeImage, desktopCapturer, safeStorage, systemPreferences, powerSaveBlocker } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');

const { JsonStore } = require('./store');
const { Signal, Discovery, localAddresses } = require('./signaling');
const { Input } = require('./input');
const files = require('./files');
const auth = require('./auth');
const { createRelay, idFromKey } = require('../../server/relay');

const isDev = process.argv.includes('--dev');
const startHidden = process.argv.includes('--hidden');
// --profile=nome: um segundo "computador" na mesma máquina (útil para testar).
const profile = (process.argv.find((a) => a.startsWith('--profile=')) || '').split('=')[1];
if (profile) app.setPath('userData', `${app.getPath('userData')}-${profile.replace(/[^\w-]/g, '')}`);

const RENDERER = path.join(__dirname, '../../dist-renderer');
const ICON = path.join(RENDERER, 'assets/icon.png');
if (process.platform === 'win32') app.setAppUserModelId('com.dhionathanribeiro.fenecdisplay');

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

const DATA = app.getPath('userData');
const settings = new JsonStore(path.join(DATA, 'settings.json'), {
  key: '',
  name: os.userInfo().username ? `${os.userInfo().username} · ${os.hostname()}` : os.hostname(),
  theme: 'system',
  access: 'ask', // ask: com aceite ou senha · off: ninguém entra
  unattended: null, // { salt, hash }
  unattendedPerms: { control: true, clipboard: true, files: true, audio: true },
  askPerms: { control: true, clipboard: true, files: true, audio: true },
  aclEnabled: false,
  acl: [],
  server: '',
  lanServer: true,
  localPort: 21118,
  discovery: true,
  stun: 'stun:stun.l.google.com:19302',
  turnUrl: '',
  turnUser: '',
  turnPass: '',
  quality: 'balanced',
  viewMode: 'fit',
  audio: true,
  swapCmdCtrl: true,
  recordFolder: path.join(app.getPath('videos'), 'Fenec Display'),
  filesFolder: path.join(app.getPath('downloads'), 'Fenec Display'),
  runInBackground: true,
  openAtLogin: false,
  notifications: true,
});
if (!settings.data.key) {
  settings.data.key = crypto.randomBytes(32).toString('hex');
  settings.save();
}
const MY_ID = idFromKey(settings.data.key);
const contacts = new JsonStore(path.join(DATA, 'contacts.json'), []);
const history = new JsonStore(path.join(DATA, 'history.json'), []);

const signal = new Signal({ key: settings.data.key, id: MY_ID, name: settings.data.name });
const discovery = new Discovery(() => ({ id: MY_ID, name: settings.data.name, port: relay?.port || 0, os: process.platform }));
const input = new Input(path.join(DATA, 'helpers'));
const handles = new files.Handles();
const throttle = new auth.Throttle();

let relay = null;
let localUrl = null;
let win = null;
let tray = null;
let quitting = false;
let presence = new Set();
let blocker = null;

/** sid -> sessão */
const sessions = new Map();

const fmtId = (id) => String(id).replace(/(\d{3})(?=\d)/g, '$1 ');
const isId = (s) => /^[1-9]\d{8}$/.test(s);
const send = (w, channel, payload) => w && !w.isDestroyed() && w.webContents.send(channel, payload);

// ---------------------------------------------------------------- tema e janelas
function isDark() {
  return settings.data.theme === 'dark' || (settings.data.theme === 'system' && nativeTheme.shouldUseDarkColors);
}
function overlayColors() {
  return isDark() ? { color: '#111113', symbolColor: '#A1A1AA' } : { color: '#F5F5F7', symbolColor: '#52525B' };
}

function makeWindow(opts, hash) {
  const overlay = overlayColors();
  const w = new BrowserWindow({
    show: false,
    backgroundColor: overlay.color,
    icon: ICON,
    titleBarStyle: 'hidden',
    titleBarOverlay: process.platform === 'darwin' ? true : { ...overlay, height: 44 },
    trafficLightPosition: { x: 18, y: 15 },
    ...opts,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      ...(opts.webPreferences || {}),
    },
  });
  if (isDev && process.env.VITE_DEV_SERVER_URL) w.loadURL(`${process.env.VITE_DEV_SERVER_URL}${hash ? `#${hash}` : ''}`);
  else w.loadFile(path.join(RENDERER, 'index.html'), hash ? { hash } : undefined);
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  return w;
}

function createMain() {
  nativeTheme.themeSource = settings.data.theme;
  win = makeWindow({ width: 1080, height: 720, minWidth: 860, minHeight: 600, title: 'Fenec Display' }, '');
  win.once('ready-to-show', () => !startHidden && win.show());
  if (isDev) win.webContents.openDevTools({ mode: 'detach' });
  win.on('close', (e) => {
    if (quitting || !settings.data.runInBackground) return;
    e.preventDefault();
    win.hide();
    if (!settings.data.trayHintShown && Notification.isSupported()) {
      settings.data.trayHintShown = true;
      settings.save();
      new Notification({ title: 'O Fenec Display continua aberto', body: 'Ele fica na bandeja para você poder receber conexões.', icon: ICON }).show();
    }
  });
  win.on('closed', () => {
    win = null;
    if (!settings.data.runInBackground) quit();
  });
}

function showMain() {
  if (!win || win.isDestroyed()) createMain();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function createTray() {
  if (tray) return;
  const size = process.platform === 'darwin' ? 18 : 16;
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: size, height: size }));
  tray.setToolTip(`Fenec Display · ${fmtId(MY_ID)}`);
  const menu = () =>
    Menu.buildFromTemplate([
      { label: `Este computador: ${fmtId(MY_ID)}`, click: () => clipboard.writeText(MY_ID).catch(() => {}) },
      { type: 'separator' },
      { label: 'Abrir o Fenec Display', click: showMain },
      ...[...sessions.values()]
        .filter((s) => s.state === 'connected')
        .map((s) => ({ label: `${s.role === 'host' ? 'Desconectar' : 'Fechar sessão com'} ${s.peerName || fmtId(s.peerId)}`, click: () => endSession(s.sid, 'local') })),
      { type: 'separator' },
      { label: 'Sair', click: quit },
    ]);
  tray.setContextMenu(menu());
  tray.on('click', showMain);
  tray.refresh = () => tray && tray.setContextMenu(menu());
}

function quit() {
  quitting = true;
  for (const s of sessions.values()) endSession(s.sid, 'local');
  app.quit();
}

// ---------------------------------------------------------------- rede
function normalizeServer(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  if (!/^wss?:\/\//i.test(s)) s = `${/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(s) ? 'ws' : 'wss'}://${s}`;
  try {
    const u = new URL(s);
    if (!u.port && u.protocol === 'ws:') u.port = '21118';
    return u.toString().replace(/\/$/, '');
  } catch {
    return '';
  }
}

async function startRelay() {
  if (!settings.data.lanServer) return;
  const owner = () => MY_ID;
  try {
    relay = createRelay({ port: settings.data.localPort, owner });
    await relay.listening;
  } catch {
    // Porta ocupada (outro perfil ou programa): qualquer porta livre serve, a descoberta avisa qual.
    relay = createRelay({ port: 0, owner });
    await relay.listening;
  }
  localUrl = `ws://127.0.0.1:${relay.port}`;
  signal.open(localUrl, true);
}

function applyServer() {
  for (const ep of signal.endpoints.values()) if (ep.keep && ep.url !== localUrl) signal.drop(ep.url);
  const url = normalizeServer(settings.data.server);
  if (url) signal.open(url, true);
  broadcastNet();
}

function applyDiscovery() {
  if (settings.data.discovery) discovery.start();
  else discovery.stop();
}

function netStatus() {
  return {
    endpoints: signal.states().map((e) => ({ ...e, local: e.url === localUrl })),
    port: relay?.port ?? null,
    addresses: localAddresses(),
  };
}
const broadcastNet = () => send(win, 'net', netStatus());

/** Para onde mandar o pedido de conexão: rede local primeiro, depois o servidor da internet. */
function routeTo(target) {
  const t = String(target).trim().replace(/\s+/g, '');
  if (isId(t)) {
    const peer = discovery.peers.get(t);
    if (peer) return { url: `ws://${peer.ip}:${peer.port}`, to: t };
    const server = normalizeServer(settings.data.server);
    if (server) return { url: server, to: t };
    return { error: 'Esse computador não apareceu na sua rede local. Para conectar pela internet, configure um servidor em Ajustes › Rede.' };
  }
  // Endereço IP ou nome na rede: fala com o servidor embutido daquele computador.
  const m = t.match(/^\[?([\w.:-]+?)\]?(?::(\d+))?$/);
  if (m && (m[1].includes('.') || m[1].includes(':') || /^[a-z][\w-]*$/i.test(m[1]))) {
    const host = m[1].includes(':') ? `[${m[1]}]` : m[1];
    return { url: `ws://${host}:${m[2] || 21118}`, to: 'host' };
  }
  return { error: 'Digite o número de 9 dígitos do outro computador ou o endereço IP dele.' };
}

signal.on('state', broadcastNet);

const DEBUG = !!process.env.FENEC_DEBUG;
// Um erro inesperado não pode abrir a caixa modal do Electron (ela congela o app no meio de uma
// sessão): registra e segue.
process.on('uncaughtException', (err) => console.error('[fenec] erro inesperado:', err));
process.on('unhandledRejection', (err) => console.error('[fenec] promessa rejeitada:', err));
if (DEBUG) setInterval(() => console.log('[fenec] vivo', new Date().toISOString()), 1000);

signal.on('message', (url, msg) => {
  if (DEBUG) console.log('[fenec] <-', url, msg.t, msg.data?.k || msg.code || '');
  if (msg.t === 'presence') {
    presence = new Set(msg.online);
    return broadcastPresence();
  }
  if (msg.t === 'error') {
    if (msg.sid && sessions.has(msg.sid)) {
      const s = sessions.get(msg.sid);
      if (s.role === 'viewer') toWindow(s, { type: 'state', state: msg.code === 'offline' ? 'offline' : 'unreachable' });
    }
    if (msg.code === 'id-taken') send(win, 'notice', { kind: 'error', title: 'Número em uso', text: 'Outro computador já usa este número nesse servidor.' });
    return;
  }
  if (msg.t !== 'relay' || !msg.data || typeof msg.data !== 'object') return;
  const sid = String(msg.sid || '');
  const s = sessions.get(sid);
  if (s) {
    // Mensagens de uma sessão só valem vindas do mesmo computador e do mesmo servidor.
    if (s.url !== url) return;
    if (s.peerId === 'host' || !s.peerId) s.peerId = msg.from;
    if (s.peerId !== msg.from) return;
    if (msg.name && !s.peerName) s.peerName = msg.name;
    return s.role === 'host' ? onHostMessage(s, msg.data) : onViewerMessage(s, msg.data);
  }
  if (msg.data.k === 'request' && /^[\w-]{8,64}$/.test(sid)) onRequest(url, msg.from, msg.name, sid, msg.data);
});

discovery.on('update', (list) => {
  send(win, 'peers', list);
  broadcastPresence();
});

function broadcastPresence() {
  const lan = new Set(discovery.list().map((p) => p.id));
  send(win, 'presence', [...new Set([...presence, ...lan])]);
}

// Pergunta ao servidor quem dos contatos está online, a cada 20 s.
setInterval(() => {
  const server = normalizeServer(settings.data.server);
  const ids = contacts.data.map((c) => c.id);
  if (server && ids.length && signal.endpoints.get(server)?.state === 'online') signal.send(server, { t: 'lookup', ids });
}, 20000);

// ---------------------------------------------------------------- sessões
function newSession(fields) {
  const s = { sid: crypto.randomBytes(12).toString('hex'), state: 'connecting', perms: null, started: Date.now(), ...fields };
  sessions.set(s.sid, s);
  return s;
}

// Eventos para a janela da sessão. Até ela carregar (e pedir session:info), ficam na fila.
function toWindow(s, ev) {
  if (!s.ready) {
    (s.queue ||= []).push(ev);
    return;
  }
  send(s.win, 'session:event', ev);
}

function relayTo(s, data) {
  signal.relay(s.url, s.peerId || 'host', s.sid, data);
}

function broadcastSessions() {
  send(
    win,
    'sessions',
    [...sessions.values()].map((s) => ({ sid: s.sid, role: s.role, peerId: s.peerId, peerName: s.peerName, state: s.state, started: s.started })),
  );
  tray?.refresh();
  const active = [...sessions.values()].some((s) => s.state === 'connected');
  if (active && blocker === null) blocker = powerSaveBlocker.start('prevent-display-sleep');
  if (!active && blocker !== null) {
    powerSaveBlocker.stop(blocker);
    blocker = null;
  }
}

function endSession(sid, why = 'local') {
  const s = sessions.get(sid);
  if (!s) return;
  sessions.delete(sid);
  if (why !== 'remote') relayTo(s, { k: 'bye' });
  if (s.role === 'host' && ![...sessions.values()].some((x) => x.role === 'host')) input.stop();
  if (s.state === 'connected' || s.connectedAt) {
    history.data.unshift({ sid, dir: s.role === 'host' ? 'in' : 'out', id: s.peerId, name: s.peerName || '', start: s.connectedAt || s.started, end: Date.now(), by: s.by || null });
    history.data = history.data.slice(0, 300);
    history.save();
    send(win, 'history', history.data);
  }
  signal.release(s.url);
  if (s.win && !s.win.isDestroyed()) {
    toWindow(s, { type: 'ended', why });
    if (s.role === 'host') setTimeout(() => s.win && !s.win.isDestroyed() && s.win.destroy(), why === 'local' ? 0 : 2500);
  }
  broadcastSessions();
}

// ------------------------------------------- lado de quem acessa (viewer)
function contactPassword(id) {
  const c = contacts.data.find((x) => x.id === id);
  if (!c || !c.password) return null;
  try {
    return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(Buffer.from(c.password, 'base64')) : Buffer.from(c.password, 'base64').toString('utf8');
  } catch {
    return null;
  }
}

function sealPassword(pw) {
  return safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(pw).toString('base64') : Buffer.from(pw, 'utf8').toString('base64');
}

function connect({ target, password }) {
  const route = routeTo(target);
  if (route.error) return { ok: false, error: route.error };
  const peerId = route.to;
  const existing = [...sessions.values()].find((s) => s.role === 'viewer' && s.peerId === peerId && peerId !== 'host');
  if (existing?.win && !existing.win.isDestroyed()) {
    existing.win.show();
    existing.win.focus();
    return { ok: true, sid: existing.sid };
  }
  const contact = contacts.data.find((c) => c.id === peerId);
  const s = newSession({ role: 'viewer', peerId, peerName: contact?.name || discovery.peers.get(peerId)?.name || '', url: route.url, password: password || contactPassword(peerId) });
  signal.use(route.url);
  s.win = makeWindow({ width: 1280, height: 800, minWidth: 640, minHeight: 420, title: `Fenec Display · ${s.peerName || fmtId(peerId)}` }, `view/${s.sid}`);
  s.win.once('ready-to-show', () => s.win.show());
  s.win.on('focus', () => checkClipboardSoon(100));
  s.win.on('closed', () => {
    s.win = null;
    endSession(s.sid, 'local');
  });
  // Alt+F4 e companhia vão para o computador acessado, não fecham a janela.
  s.win.webContents.on('before-input-event', (e, inp) => {
    if (s.state !== 'connected' || !s.capture) return;
    if (inp.alt && inp.key === 'F4') {
      e.preventDefault();
      toWindow(s, { type: 'combo', codes: ['AltLeft', 'F4'] });
    }
  });
  relayTo(s, { k: 'request', v: 1, name: settings.data.name, os: process.platform });
  const c = contacts.data.find((x) => x.id === peerId);
  if (c) {
    c.lastConnected = Date.now();
    contacts.save();
    send(win, 'contacts', publicContacts());
  }
  broadcastSessions();
  return { ok: true, sid: s.sid };
}

function onViewerMessage(s, data) {
  switch (data.k) {
    case 'challenge': {
      const first = !s.challenge;
      s.challenge = { nonce: String(data.nonce || ''), salt: data.salt ? String(data.salt) : null, unattended: !!data.unattended };
      if (data.name) s.peerName = String(data.name).slice(0, 64);
      s.peerOs = data.os;
      if (s.peerName && s.win) s.win.setTitle(`Fenec Display · ${s.peerName}`);
      // Desafio novo depois de senha errada: só guarda; a próxima tentativa é da pessoa.
      if (!first) break;
      const pw = s.challenge.unattended && s.password ? s.password : null;
      relayTo(s, { k: 'auth', proof: pw ? auth.makeProof(pw, s.challenge.salt, s.challenge.nonce) : null });
      s.state = pw ? 'authenticating' : 'waiting';
      toWindow(s, { type: 'state', state: s.state, peerName: s.peerName, peerId: s.peerId, peerOs: s.peerOs, unattended: s.challenge.unattended });
      break;
    }
    case 'waiting':
      s.state = 'waiting';
      toWindow(s, { type: 'state', state: 'waiting', peerName: s.peerName, peerId: s.peerId, unattended: s.challenge?.unattended });
      break;
    case 'wrong-password':
      s.password = null;
      s.rememberPassword = false;
      toWindow(s, { type: 'wrong-password' });
      break;
    case 'accepted':
      s.state = 'connected';
      s.connectedAt = Date.now();
      s.perms = data.perms || {};
      toWindow(s, { type: 'accepted', perms: s.perms, peerName: s.peerName, peerId: s.peerId, peerOs: s.peerOs, iceServers: iceServers() });
      clipBaseline();
      if (s.rememberPassword && s.password) saveContactPassword(s.peerId, s.peerName, s.password);
      break;
    case 'denied':
      s.state = 'denied';
      toWindow(s, { type: 'state', state: 'denied', reason: data.reason || 'rejected' });
      break;
    case 'perms':
      s.perms = data.perms || {};
      toWindow(s, { type: 'perms', perms: s.perms });
      break;
    case 'bye':
      endSession(s.sid, 'remote');
      break;
    default:
      if (data.k === 'sdp' || data.k === 'ice') toWindow(s, { type: 'signal', data });
  }
  broadcastSessions();
}

function saveContactPassword(id, name, pw) {
  let c = contacts.data.find((x) => x.id === id);
  if (!c) {
    c = { id, name: name || '', addedAt: Date.now() };
    contacts.data.push(c);
  }
  c.password = sealPassword(pw);
  contacts.save();
  send(win, 'contacts', publicContacts());
}

// ------------------------------------------- lado de quem é acessado (host)
function onRequest(url, from, name, sid, data) {
  const deny = (reason) => signal.relay(url, from, sid, { k: 'denied', reason });
  if (!isId(String(from))) return;
  if (settings.data.access === 'off') return deny('disabled');
  if (settings.data.aclEnabled && !settings.data.acl.includes(from)) return deny('acl');
  if (throttle.blocked(from)) return deny('blocked');
  const s = {
    sid,
    role: 'host',
    peerId: from,
    peerName: String(data.name || name || '').slice(0, 64),
    peerOs: data.os,
    url,
    state: 'challenge',
    nonce: auth.nonce(),
    started: Date.now(),
    perms: null,
  };
  sessions.set(sid, s);
  signal.use(url);
  const secret = settings.data.unattended;
  relayTo(s, { k: 'challenge', nonce: s.nonce, salt: secret?.salt || null, unattended: !!secret, name: settings.data.name, os: process.platform });
  // Sem resposta em 60 s, o pedido expira.
  s.expire = setTimeout(() => s.state !== 'connected' && endSession(sid, 'timeout'), 60000);
  broadcastSessions();
}

function onHostMessage(s, data) {
  switch (data.k) {
    case 'auth': {
      if (s.state === 'connected') return;
      if (data.proof) {
        if (throttle.blocked(s.peerId)) return relayTo(s, { k: 'denied', reason: 'blocked' });
        if (auth.checkProof(settings.data.unattended, s.nonce, data.proof)) {
          throttle.ok(s.peerId);
          s.by = 'password';
          return accept(s, { ...settings.data.unattendedPerms });
        }
        throttle.fail(s.peerId);
        // Um desafio novo a cada tentativa: a resposta antiga não serve mais.
        s.nonce = auth.nonce();
        relayTo(s, { k: 'challenge', nonce: s.nonce, salt: settings.data.unattended?.salt || null, unattended: !!settings.data.unattended, name: settings.data.name, os: process.platform });
        relayTo(s, { k: 'wrong-password' });
        if (s.win) return;
      }
      if (!s.win) openHostWindow(s, 'ask');
      s.state = 'asking';
      relayTo(s, { k: 'waiting' });
      break;
    }
    case 'bye':
      endSession(s.sid, 'remote');
      break;
    default:
      if (s.state === 'connected' && (data.k === 'sdp' || data.k === 'ice')) toWindow(s, { type: 'signal', data });
  }
  broadcastSessions();
}

function accept(s, perms) {
  clearTimeout(s.expire);
  s.state = 'connected';
  s.connectedAt = Date.now();
  s.perms = perms;
  relayTo(s, { k: 'accepted', perms });
  if (!s.win) openHostWindow(s, 'connected');
  else toWindow(s, { type: 'accepted', perms, by: s.by || 'ask' });
  if (perms.control) input.start();
  clipBaseline();
  if (settings.data.notifications && Notification.isSupported())
    new Notification({ title: 'Sessão iniciada', body: `${s.peerName || fmtId(s.peerId)} está acessando este computador.`, icon: ICON, silent: true }).show();
  broadcastSessions();
}

function openHostWindow(s, mode) {
  s.ready = false;
  const area = screen.getPrimaryDisplay().workArea;
  const W = 380;
  const H = 540;
  s.mode = mode;
  s.win = makeWindow(
    {
      width: W,
      height: H,
      x: Math.round(area.x + area.width - W - 16),
      y: Math.round(area.y + area.height - H - 16),
      resizable: false,
      maximizable: false,
      fullscreenable: false,
      alwaysOnTop: true,
      title: 'Fenec Display · Acesso',
      titleBarOverlay: false,
      frame: false,
      webPreferences: { backgroundThrottling: false },
    },
    `host/${s.sid}`,
  );
  s.win.setAlwaysOnTop(true, 'floating');
  // Não pode roubar o foco de quem está trabalhando: aparece sem ativar.
  s.win.once('ready-to-show', () => s.win.showInactive());
  s.win.on('closed', () => {
    s.win = null;
    if (sessions.has(s.sid)) {
      if (s.state === 'connected') endSession(s.sid, 'local');
      else {
        relayTo(s, { k: 'denied', reason: 'rejected' });
        endSession(s.sid, 'denied');
      }
    }
  });
  if (mode === 'ask' && settings.data.notifications && Notification.isSupported())
    new Notification({ title: 'Pedido de acesso', body: `${s.peerName || fmtId(s.peerId)} quer acessar este computador.`, icon: ICON }).show();
}

function iceServers() {
  const list = [];
  for (const u of String(settings.data.stun || '').split(/[\s,]+/).filter(Boolean)) list.push({ urls: u });
  if (settings.data.turnUrl) list.push({ urls: settings.data.turnUrl, username: settings.data.turnUser, credential: settings.data.turnPass });
  return list;
}

/** Ponto 0..1 do vídeo → coordenadas do sistema no monitor transmitido. */
function toScreen(s, nx, ny) {
  const displays = screen.getAllDisplays();
  const d = displays.find((x) => String(x.id) === String(s.displayId)) || screen.getPrimaryDisplay();
  const b = d.bounds;
  const x = b.x + Math.max(0, Math.min(1, nx)) * (b.width - 1);
  const y = b.y + Math.max(0, Math.min(1, ny)) * (b.height - 1);
  if (process.platform === 'win32') return screen.dipToScreenPoint({ x, y });
  if (process.platform === 'darwin') return { x, y };
  return { x: x * d.scaleFactor, y: y * d.scaleFactor };
}

// ---------------------------------------------------------------- área de transferência
// Enquanto houver sessão com a área de transferência liberada, avisamos as janelas quando muda.
// A leitura é assíncrona (Electron 44+): conferimos a cada segundo e, para não esperar, também logo
// depois de um Ctrl+C/Ctrl+X remoto, de um clique (o "Copiar" de um menu) e quando a janela da
// sessão volta ao foco.
let lastClip = '';
let clipTimer = null;
let clipBusy = false;
const clipWanted = () => [...sessions.values()].some((s) => s.state === 'connected' && s.win && (s.role === 'viewer' || s.perms?.clipboard));
const readClip = async () => String((await clipboard.readText()) ?? '');

async function checkClipboard() {
  if (clipBusy || !clipWanted()) return;
  clipBusy = true;
  try {
    const now = await readClip();
    if (now === lastClip) return;
    lastClip = now;
    for (const s of sessions.values()) if (s.state === 'connected' && (s.role === 'viewer' || s.perms?.clipboard)) toWindow(s, { type: 'clipboard', text: now.slice(0, 1_000_000) });
  } catch {
    // Área de transferência ocupada por outro programa: tenta na próxima.
  } finally {
    clipBusy = false;
  }
}
function checkClipboardSoon(ms = 350) {
  clearTimeout(clipTimer);
  clipTimer = setTimeout(checkClipboard, ms);
}
setInterval(checkClipboard, 1000);
const clipBaseline = () =>
  readClip()
    .then((t) => (lastClip = t))
    .catch(() => {});

// ---------------------------------------------------------------- IPC
const sessionOf = (e, sid) => {
  const s = sessions.get(sid);
  return s && s.win && !s.win.isDestroyed() && s.win.webContents === e.sender ? s : null;
};

function publicSettings() {
  const { key, unattended, turnPass, ...rest } = settings.data;
  return { ...rest, hasPassword: !!unattended, turnPass: turnPass ? '••••••' : '' };
}
function publicContacts() {
  return contacts.data.map(({ password, ...c }) => ({ ...c, hasPassword: !!password }));
}

ipcMain.handle('app:init', () => ({
  id: MY_ID,
  settings: publicSettings(),
  version: app.getVersion(),
  platform: process.platform,
  dark: nativeTheme.shouldUseDarkColors,
  contacts: publicContacts(),
  history: history.data,
  peers: discovery.list(),
  net: netStatus(),
  sessions: [...sessions.values()].map((s) => ({ sid: s.sid, role: s.role, peerId: s.peerId, peerName: s.peerName, state: s.state, started: s.started })),
}));

ipcMain.handle('settings:set', (_e, patch) => {
  const allowed = Object.keys(settings.data).filter((k) => !['key', 'unattended'].includes(k));
  for (const [k, v] of Object.entries(patch || {})) {
    if (!allowed.includes(k)) continue;
    if (k === 'turnPass' && v === '••••••') continue;
    settings.data[k] = v;
  }
  settings.save();
  if ('theme' in patch) {
    nativeTheme.themeSource = settings.data.theme;
    const c = overlayColors();
    for (const w of BrowserWindow.getAllWindows()) {
      w.setBackgroundColor(c.color);
      if (process.platform !== 'darwin') {
        try {
          w.setTitleBarOverlay(c);
        } catch {}
      }
    }
  }
  if ('name' in patch) {
    signal.rename(settings.data.name);
    for (const ep of [...signal.endpoints.values()].filter((e) => e.keep)) ep.ws?.close(); // reconecta com o nome novo
    discovery.announce(null, false);
  }
  if ('server' in patch) applyServer();
  if ('discovery' in patch) applyDiscovery();
  if ('openAtLogin' in patch) app.setLoginItemSettings({ openAtLogin: !!settings.data.openAtLogin, args: ['--hidden'] });
  return publicSettings();
});

ipcMain.handle('password:set', (_e, pw) => {
  if (pw && String(pw).length < 6) throw new Error('Use pelo menos 6 caracteres.');
  settings.data.unattended = pw ? auth.makeSecret(String(pw)) : null;
  settings.save();
  return publicSettings();
});

ipcMain.handle('contacts:save', (_e, c) => {
  const id = String(c.id || '').replace(/\s+/g, '');
  if (!isId(id)) throw new Error('Número inválido');
  let cur = contacts.data.find((x) => x.id === (c.previousId || id));
  if (!cur) {
    cur = { id, addedAt: Date.now() };
    contacts.data.push(cur);
  }
  cur.id = id;
  cur.name = String(c.name || '').slice(0, 64);
  cur.note = String(c.note || '').slice(0, 300);
  if (c.password === null) delete cur.password;
  else if (c.password) cur.password = sealPassword(String(c.password));
  contacts.save();
  return publicContacts();
});
ipcMain.handle('contacts:remove', (_e, id) => {
  contacts.data = contacts.data.filter((c) => c.id !== id);
  contacts.save();
  return publicContacts();
});
ipcMain.handle('history:clear', () => {
  history.data = [];
  history.save();
  return [];
});

ipcMain.handle('connect', (_e, args) => connect(args || {}));
ipcMain.handle('net:test', async (_e, raw) => {
  const url = normalizeServer(raw);
  if (!url) return { ok: false, error: 'Endereço inválido' };
  return new Promise((resolve) => {
    const WebSocket = require('ws');
    const ws = new WebSocket(url, { handshakeTimeout: 5000 });
    const done = (r) => {
      try {
        ws.terminate();
      } catch {}
      resolve(r);
    };
    ws.on('open', () => done({ ok: true, url }));
    ws.on('error', (err) => done({ ok: false, error: err.code || err.message }));
  });
});

// --- sessão: comuns às duas pontas
ipcMain.handle('session:info', (e, sid) => {
  const s = sessions.get(sid);
  if (!s) return null;
  if (!s.win || s.win.webContents !== e.sender) return null;
  if (!s.ready) {
    s.ready = true;
    // Depois da resposta: a janela já está escutando os eventos.
    setTimeout(() => {
      for (const ev of (s.queue || []).splice(0)) send(s.win, 'session:event', ev);
    }, 0);
  }
  return {
    sid,
    role: s.role,
    mode: s.mode,
    state: s.state,
    peerId: s.peerId,
    peerName: s.peerName,
    peerOs: s.peerOs,
    perms: s.perms,
    askPerms: settings.data.askPerms,
    me: { id: MY_ID, name: settings.data.name, os: process.platform },
    quality: settings.data.quality,
    viewMode: settings.data.viewMode,
    audio: settings.data.audio,
    swapCmdCtrl: settings.data.swapCmdCtrl,
    iceServers: iceServers(),
    challenge: s.challenge ? { unattended: s.challenge.unattended } : null,
    dark: isDark(),
    theme: settings.data.theme,
    platform: process.platform,
  };
});
ipcMain.on('session:signal', (e, sid, data) => {
  const s = sessionOf(e, sid);
  if (s && s.state === 'connected' && data && (data.k === 'sdp' || data.k === 'ice')) relayTo(s, data);
});
ipcMain.handle('session:close', (e, sid) => {
  const s = sessionOf(e, sid);
  if (s) endSession(sid, 'local');
});
ipcMain.handle('session:capture', (e, sid, on) => {
  const s = sessionOf(e, sid);
  if (s) s.capture = !!on;
});

// --- quem acessa
ipcMain.handle('viewer:password', (e, sid, pw, remember) => {
  const s = sessionOf(e, sid);
  if (!s || s.role !== 'viewer' || !s.challenge) return false;
  s.password = String(pw);
  s.rememberPassword = !!remember;
  relayTo(s, { k: 'auth', proof: auth.makeProof(s.password, s.challenge.salt, s.challenge.nonce) });
  return true;
});
ipcMain.handle('viewer:retry', (e, sid) => {
  const s = sessionOf(e, sid);
  if (!s || s.role !== 'viewer') return null;
  // Uma sessão nova na mesma janela.
  // Mesmo servidor e mesmo computador da primeira tentativa.
  sessions.delete(s.sid);
  signal.release(s.url);
  s.sid = crypto.randomBytes(12).toString('hex');
  s.state = 'connecting';
  s.challenge = null;
  s.connectedAt = null;
  sessions.set(s.sid, s);
  signal.use(s.url);
  relayTo(s, { k: 'request', v: 1, name: settings.data.name, os: process.platform });
  broadcastSessions();
  return { sid: s.sid };
});
ipcMain.handle('viewer:save-contact', (e, sid, name) => {
  const s = sessionOf(e, sid);
  if (!s || !isId(s.peerId)) return false;
  let c = contacts.data.find((x) => x.id === s.peerId);
  if (!c) {
    c = { id: s.peerId, addedAt: Date.now() };
    contacts.data.push(c);
  }
  c.name = String(name || s.peerName || '').slice(0, 64);
  contacts.save();
  send(win, 'contacts', publicContacts());
  return true;
});

// --- quem é acessado
ipcMain.handle('host:decide', (e, sid, ok, perms) => {
  const s = sessionOf(e, sid);
  if (!s || s.role !== 'host' || s.state === 'connected') return;
  if (!ok) {
    relayTo(s, { k: 'denied', reason: 'rejected' });
    return endSession(sid, 'denied');
  }
  s.by = 'ask';
  accept(s, { control: !!perms?.control, clipboard: !!perms?.clipboard, files: !!perms?.files, audio: !!perms?.audio });
});
ipcMain.handle('host:perms', (e, sid, perms) => {
  const s = sessionOf(e, sid);
  if (!s || s.role !== 'host' || s.state !== 'connected') return;
  s.perms = { control: !!perms.control, clipboard: !!perms.clipboard, files: !!perms.files, audio: !!perms.audio };
  if (!s.perms.control) input.releaseAll();
  else input.start();
  relayTo(s, { k: 'perms', perms: s.perms });
  return s.perms;
});
ipcMain.handle('host:sources', async () => {
  if (process.platform === 'darwin' && systemPreferences.getMediaAccessStatus('screen') !== 'granted') {
    // Pede a permissão de Gravação de Tela (o macOS mostra o aviso na primeira captura).
  }
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } });
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay().id;
  return sources.map((src, i) => {
    const d = displays.find((x) => String(x.id) === String(src.display_id)) || (sources.length === 1 ? screen.getPrimaryDisplay() : displays[i]);
    return {
      id: src.id,
      name: src.name,
      displayId: d ? String(d.id) : src.display_id,
      width: d ? Math.round(d.size.width * d.scaleFactor) : 0,
      height: d ? Math.round(d.size.height * d.scaleFactor) : 0,
      primary: d ? d.id === primary : i === 0,
    };
  });
});
ipcMain.handle('host:display', (e, sid, displayId) => {
  const s = sessionOf(e, sid);
  if (s && s.role === 'host') s.displayId = String(displayId);
});
ipcMain.on('host:input', (e, sid, ev) => {
  const s = sessionOf(e, sid);
  if (!s || s.role !== 'host' || s.state !== 'connected' || !s.perms?.control || !ev) return;
  switch (ev.t) {
    case 'move': {
      const p = toScreen(s, Number(ev.x), Number(ev.y));
      return input.move(p.x, p.y);
    }
    case 'down':
    case 'up':
      if (ev.x != null) {
        const p = toScreen(s, Number(ev.x), Number(ev.y));
        input.move(p.x, p.y);
      }
      if (ev.t === 'up') checkClipboardSoon(500);
      return input.button(Number(ev.b) || 0, ev.t === 'down');
    case 'wheel':
      return input.wheel(Number(ev.dx) || 0, Number(ev.dy) || 0);
    case 'key':
      if (!ev.down && /^(KeyC|KeyX|Insert)$/.test(String(ev.code))) checkClipboardSoon();
      return input.key(String(ev.code), !!ev.down);
    case 'combo': {
      const codes = (Array.isArray(ev.codes) ? ev.codes : []).map(String).slice(0, 5);
      codes.forEach((c) => input.key(c, true));
      [...codes].reverse().forEach((c) => input.key(c, false));
      return;
    }
    case 'release':
      return input.releaseAll();
  }
});
ipcMain.handle('host:input-status', () => ({ error: input.error, platform: process.platform, accessibility: process.platform === 'darwin' ? systemPreferences.isTrustedAccessibilityClient(false) : true }));
ipcMain.handle('host:ask-accessibility', () => process.platform === 'darwin' && systemPreferences.isTrustedAccessibilityClient(true));

// --- área de transferência
ipcMain.handle('clipboard:set', async (e, sid, text) => {
  const s = sessionOf(e, sid);
  if (!s || s.state !== 'connected') return;
  if (s.role === 'host' && !s.perms?.clipboard) return;
  const t = String(text).slice(0, 1_000_000);
  lastClip = t;
  await clipboard.writeText(t);
});
ipcMain.handle('clipboard:read', () => readClip());
ipcMain.handle('clipboard:write', async (_e, text) => {
  await clipboard.writeText(String(text));
});

// --- arquivos
const filesAllowed = (e, sid) => {
  const s = sessionOf(e, sid);
  if (!s || s.state !== 'connected') return false;
  return s.role === 'viewer' || !!s.perms?.files;
};
const guard = (fn) => async (e, sid, ...args) => {
  if (!filesAllowed(e, sid)) throw new Error('Arquivos não liberados nesta sessão');
  return fn(...args);
};
ipcMain.handle('fs:list', guard((dir) => files.list(dir)));
ipcMain.handle('fs:open-read', guard((p) => handles.openRead(String(p))));
ipcMain.handle('fs:read', guard((h, size) => handles.read(h, size)));
ipcMain.handle('fs:open-write', guard((dir, name) => handles.openWrite(dir ? String(dir) : settings.data.filesFolder, String(name))));
ipcMain.handle('fs:write', guard((h, data) => handles.write(h, Buffer.from(data))));
ipcMain.handle('fs:close', guard((h, ok) => handles.close(h, ok)));
ipcMain.handle('fs:pick', async (e) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(w, { properties: ['openFile', 'multiSelections'] });
  return r.canceled ? [] : r.filePaths;
});
ipcMain.handle('fs:stat', async (_e, p) => {
  const st = await fs.promises.stat(String(p));
  return { size: st.size, dir: st.isDirectory(), name: path.basename(String(p)) };
});

// --- gravação e captura de tela (quem acessa)
ipcMain.handle('rec:open', async (e, sid, name) => {
  const s = sessionOf(e, sid);
  if (!s) throw new Error('Sessão inválida');
  return handles.openWrite(settings.data.recordFolder, name);
});
ipcMain.handle('rec:write', (e, sid, h, data) => sessionOf(e, sid) && handles.write(h, Buffer.from(data)));
ipcMain.handle('rec:close', (e, sid, h) => sessionOf(e, sid) && handles.close(h, true));

// --- utilidades
ipcMain.handle('dialog:folder', async (e) => {
  const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('shell:open', (_e, p) => shell.openPath(String(p)));
ipcMain.handle('shell:reveal', (_e, p) => shell.showItemInFolder(String(p)));
ipcMain.handle('shell:external', (_e, url) => /^https?:\/\//.test(url) && shell.openExternal(url));
ipcMain.handle('window:close', (e) => BrowserWindow.fromWebContents(e.sender)?.close());
ipcMain.handle('window:minimize', (e) => BrowserWindow.fromWebContents(e.sender)?.minimize());
ipcMain.handle('window:fullscreen', (e, on) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (!w) return false;
  w.setFullScreen(on == null ? !w.isFullScreen() : !!on);
  return w.isFullScreen();
});
ipcMain.handle('window:resize', (e, h) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (!w) return;
  const [width] = w.getSize();
  const area = screen.getDisplayMatching(w.getBounds()).workArea;
  const height = Math.max(200, Math.min(Math.round(h), area.height - 32));
  w.setBounds({ x: area.x + area.width - width - 16, y: area.y + area.height - height - 16, width, height });
});
ipcMain.handle('app:show', () => showMain());

nativeTheme.on('updated', () => {
  for (const w of BrowserWindow.getAllWindows()) send(w, 'theme', nativeTheme.shouldUseDarkColors);
});

// ---------------------------------------------------------------- partida
app.on('second-instance', showMain);
app.on('activate', showMain);
app.on('before-quit', () => (quitting = true));
app.on('window-all-closed', () => {
  if (!settings.data.runInBackground || quitting) app.quit();
});
app.on('will-quit', () => {
  input.stop();
  handles.closeAll();
  discovery.stop();
  signal.closeAll();
  relay?.close();
});

app.whenReady().then(async () => {
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  createMain();
  createTray();
  await startRelay().catch((err) => console.error('Servidor local indisponível:', err.message));
  applyServer();
  applyDiscovery();
  broadcastNet();
});
