// Ponte com o processo principal (preload.js), com tipos.

export type Perms = { control: boolean; clipboard: boolean; files: boolean; audio: boolean }
export type Quality = 'quality' | 'balanced' | 'speed'
export type ViewMode = 'fit' | 'original' | 'stretch'

export type Settings = {
  name: string
  theme: 'system' | 'light' | 'dark'
  access: 'ask' | 'off'
  hasPassword: boolean
  unattendedPerms: Perms
  askPerms: Perms
  aclEnabled: boolean
  acl: string[]
  server: string
  lanServer: boolean
  localPort: number
  discovery: boolean
  stun: string
  turnUrl: string
  turnUser: string
  turnPass: string
  quality: Quality
  viewMode: ViewMode
  audio: boolean
  swapCmdCtrl: boolean
  recordFolder: string
  filesFolder: string
  runInBackground: boolean
  openAtLogin: boolean
  notifications: boolean
}

export type Contact = { id: string; name: string; note?: string; hasPassword: boolean; addedAt: number; lastConnected?: number }
export type HistoryItem = { sid: string; dir: 'in' | 'out'; id: string; name: string; start: number; end: number; by?: 'password' | 'ask' | null }
export type Peer = { id: string; name: string; os: string; ip: string; port: number; seen: number }
export type Endpoint = { url: string; state: 'idle' | 'connecting' | 'online' | 'offline' | 'error'; error: string | null; local: boolean }
export type Net = { endpoints: Endpoint[]; port: number | null; addresses: string[] }
export type SessionRow = { sid: string; role: 'host' | 'viewer'; peerId: string; peerName: string; state: string; started: number }

export type InitData = {
  id: string
  settings: Settings
  version: string
  platform: string
  dark: boolean
  contacts: Contact[]
  history: HistoryItem[]
  peers: Peer[]
  net: Net
  sessions: SessionRow[]
}

export type SessionInfo = {
  sid: string
  role: 'host' | 'viewer'
  mode?: 'ask' | 'connected'
  state: string
  peerId: string
  peerName: string
  peerOs?: string
  perms: Perms | null
  askPerms: Perms
  me: { id: string; name: string; os: string }
  quality: Quality
  viewMode: ViewMode
  audio: boolean
  swapCmdCtrl: boolean
  iceServers: RTCIceServer[]
  challenge: { unattended: boolean } | null
  dark: boolean
  theme: Settings['theme']
  platform: string
}

export type SessionEvent =
  | { type: 'state'; state: string; peerName?: string; peerId?: string; peerOs?: string; unattended?: boolean; reason?: string }
  | { type: 'accepted'; perms: Perms; peerName?: string; peerId?: string; peerOs?: string; iceServers?: RTCIceServer[]; by?: string }
  | { type: 'perms'; perms: Perms }
  | { type: 'signal'; data: { k: 'sdp' | 'ice'; [key: string]: unknown } }
  | { type: 'wrong-password' }
  | { type: 'ended'; why: string }
  | { type: 'clipboard'; text: string }
  | { type: 'combo'; codes: string[] }

export type Listing = {
  path: string
  parent: string | null
  home: string
  roots: string[]
  sep: string
  items: { name: string; path: string; dir: boolean; size: number; mtime: number }[]
}

export type Source = { id: string; name: string; displayId: string; width: number; height: number; primary: boolean }

type Off = () => void
type Fenec = {
  init(): Promise<InitData>
  setSettings(patch: Partial<Settings>): Promise<Settings>
  setPassword(pw: string | null): Promise<Settings>
  saveContact(c: { id: string; name: string; note?: string; password?: string | null; previousId?: string }): Promise<Contact[]>
  removeContact(id: string): Promise<Contact[]>
  clearHistory(): Promise<HistoryItem[]>
  connect(target: string, password?: string): Promise<{ ok: boolean; sid?: string; error?: string }>
  testServer(url: string): Promise<{ ok: boolean; url?: string; error?: string }>
  pickFolder(): Promise<string | null>
  readClipboard(): Promise<string>
  writeClipboard(t: string): Promise<void>
  open(p: string): Promise<void>
  reveal(p: string): Promise<void>
  external(url: string): Promise<void>
  showApp(): Promise<void>
  onSettings(cb: (s: Settings) => void): Off
  onPeers(cb: (p: Peer[]) => void): Off
  onNet(cb: (n: Net) => void): Off
  onContacts(cb: (c: Contact[]) => void): Off
  onHistory(cb: (h: HistoryItem[]) => void): Off
  onPresence(cb: (ids: string[]) => void): Off
  onSessions(cb: (s: SessionRow[]) => void): Off
  onNotice(cb: (n: { kind: 'error' | 'info'; title: string; text: string }) => void): Off
  onTheme(cb: (dark: boolean) => void): Off
  session: {
    info(sid: string): Promise<SessionInfo | null>
    signal(sid: string, data: unknown): void
    close(sid: string): Promise<void>
    capture(sid: string, on: boolean): Promise<void>
    onEvent(cb: (ev: SessionEvent) => void): Off
    setClipboard(sid: string, text: string): Promise<void>
    password(sid: string, pw: string, remember: boolean): Promise<boolean>
    retry(sid: string): Promise<{ sid?: string; error?: string } | null>
    saveContact(sid: string, name: string): Promise<boolean>
    recOpen(sid: string, name: string): Promise<{ handle: number; path: string }>
    recWrite(sid: string, h: number, data: ArrayBuffer): Promise<number>
    recClose(sid: string, h: number): Promise<string>
    decide(sid: string, ok: boolean, perms?: Perms): Promise<void>
    setPerms(sid: string, perms: Perms): Promise<Perms>
    sources(): Promise<Source[]>
    setDisplay(sid: string, displayId: string): Promise<void>
    input(sid: string, ev: unknown): void
    inputStatus(): Promise<{ error: string | null; platform: string; accessibility: boolean }>
    askAccessibility(): Promise<boolean>
    fsList(sid: string, dir?: string | null): Promise<Listing>
    fsOpenRead(sid: string, p: string): Promise<{ handle: number; size: number; name: string }>
    fsRead(sid: string, h: number, size?: number): Promise<Uint8Array>
    fsOpenWrite(sid: string, dir: string | null, name: string): Promise<{ handle: number; path: string }>
    fsWrite(sid: string, h: number, data: ArrayBuffer | Uint8Array): Promise<number>
    fsClose(sid: string, h: number, ok: boolean): Promise<string | null>
    fsPick(): Promise<string[]>
    fsStat(p: string): Promise<{ size: number; dir: boolean; name: string }>
    pathOf(file: File): string
  }
  window: {
    close(): Promise<void>
    minimize(): Promise<void>
    fullscreen(on?: boolean): Promise<boolean>
    resize(h: number): Promise<void>
  }
}

declare global {
  interface Window {
    fenec: Fenec
  }
}

export const fenec: Fenec = window.fenec

/** 123456789 → "123 456 789" */
export const fmtId = (id: string) => (/^\d{9}$/.test(id) ? id.replace(/(\d{3})(?=\d)/g, '$1 ') : id)

export const OS_NAME: Record<string, string> = { win32: 'Windows', darwin: 'macOS', linux: 'Linux' }

export const DENIED: Record<string, string> = {
  rejected: 'A pessoa do outro lado recusou o acesso.',
  disabled: 'Esse computador não está aceitando conexões.',
  acl: 'Este computador não está na lista de permitidos do outro lado.',
  blocked: 'Muitas senhas erradas. Tente de novo em alguns minutos.',
  password: 'Senha incorreta.',
  timeout: 'Ninguém respondeu ao pedido a tempo.',
}

export function friendlyError(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err)
  return msg.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}
