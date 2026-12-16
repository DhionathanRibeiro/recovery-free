const { contextBridge, ipcRenderer, webUtils } = require('electron');

const on = (channel) => (cb) => {
  const listener = (_e, payload) => cb(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

contextBridge.exposeInMainWorld('fenec', {
  // janela principal
  init: () => ipcRenderer.invoke('app:init'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  setPassword: (pw) => ipcRenderer.invoke('password:set', pw),
  saveContact: (c) => ipcRenderer.invoke('contacts:save', c),
  removeContact: (id) => ipcRenderer.invoke('contacts:remove', id),
  clearHistory: () => ipcRenderer.invoke('history:clear'),
  connect: (target, password) => ipcRenderer.invoke('connect', { target, password }),
  testServer: (url) => ipcRenderer.invoke('net:test', url),
  pickFolder: () => ipcRenderer.invoke('dialog:folder'),
  readClipboard: () => ipcRenderer.invoke('clipboard:read'),
  writeClipboard: (t) => ipcRenderer.invoke('clipboard:write', t),
  open: (p) => ipcRenderer.invoke('shell:open', p),
  reveal: (p) => ipcRenderer.invoke('shell:reveal', p),
  external: (url) => ipcRenderer.invoke('shell:external', url),
  showApp: () => ipcRenderer.invoke('app:show'),
  onSettings: on('settings'),
  onPeers: on('peers'),
  onNet: on('net'),
  onContacts: on('contacts'),
  onHistory: on('history'),
  onPresence: on('presence'),
  onSessions: on('sessions'),
  onNotice: on('notice'),
  onTheme: on('theme'),

  // janelas de sessão (as duas pontas)
  session: {
    info: (sid) => ipcRenderer.invoke('session:info', sid),
    signal: (sid, data) => ipcRenderer.send('session:signal', sid, data),
    close: (sid) => ipcRenderer.invoke('session:close', sid),
    capture: (sid, on) => ipcRenderer.invoke('session:capture', sid, on),
    onEvent: on('session:event'),
    setClipboard: (sid, text) => ipcRenderer.invoke('clipboard:set', sid, text),
    // quem acessa
    password: (sid, pw, remember) => ipcRenderer.invoke('viewer:password', sid, pw, remember),
    retry: (sid) => ipcRenderer.invoke('viewer:retry', sid),
    saveContact: (sid, name) => ipcRenderer.invoke('viewer:save-contact', sid, name),
    recOpen: (sid, name) => ipcRenderer.invoke('rec:open', sid, name),
    recWrite: (sid, h, data) => ipcRenderer.invoke('rec:write', sid, h, data),
    recClose: (sid, h) => ipcRenderer.invoke('rec:close', sid, h),
    // quem é acessado
    decide: (sid, ok, perms) => ipcRenderer.invoke('host:decide', sid, ok, perms),
    setPerms: (sid, perms) => ipcRenderer.invoke('host:perms', sid, perms),
    sources: () => ipcRenderer.invoke('host:sources'),
    setDisplay: (sid, displayId) => ipcRenderer.invoke('host:display', sid, displayId),
    input: (sid, ev) => ipcRenderer.send('host:input', sid, ev),
    inputStatus: () => ipcRenderer.invoke('host:input-status'),
    askAccessibility: () => ipcRenderer.invoke('host:ask-accessibility'),
    // arquivos
    fsList: (sid, dir) => ipcRenderer.invoke('fs:list', sid, dir),
    fsOpenRead: (sid, p) => ipcRenderer.invoke('fs:open-read', sid, p),
    fsRead: (sid, h, size) => ipcRenderer.invoke('fs:read', sid, h, size),
    fsOpenWrite: (sid, dir, name) => ipcRenderer.invoke('fs:open-write', sid, dir, name),
    fsWrite: (sid, h, data) => ipcRenderer.invoke('fs:write', sid, h, data),
    fsClose: (sid, h, ok) => ipcRenderer.invoke('fs:close', sid, h, ok),
    fsPick: () => ipcRenderer.invoke('fs:pick'),
    fsStat: (p) => ipcRenderer.invoke('fs:stat', p),
    pathOf: (file) => webUtils.getPathForFile(file),
  },

  window: {
    close: () => ipcRenderer.invoke('window:close'),
    minimize: () => ipcRenderer.invoke('window:minimize'),
    fullscreen: (on) => ipcRenderer.invoke('window:fullscreen', on),
    resize: (h) => ipcRenderer.invoke('window:resize', h),
  },
});
