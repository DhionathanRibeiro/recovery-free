// Ponte com o motor de recuperação (Python).
//
// No app, o pywebview expõe `window.pywebview.api` com os métodos de gui/bridge.py; cada chamada
// devolve uma Promise. O caminho inverso (progresso, arquivos encontrados…) chega como eventos:
// o Python chama `window.__rf(evento)`, que repassa para quem assinou com `on()`.
// Sem pywebview (navegador comum ou o site), entra a demonstração de mock.ts.

export type DeviceKind = 'removable' | 'disk' | 'volume' | 'image'

export type Device = {
  path: string
  name: string
  size: number
  kind: DeviceKind
  fs: string
  mount: string
  parent: string
}

export type Category = 'image' | 'raw' | 'video' | 'audio' | 'document' | 'archive' | 'other'
export type Status = 'existing' | 'deleted' | 'carved'
export type Chance = 'boa' | 'média' | 'baixa'

export type FileItem = {
  id: number
  name: string
  path: string
  size: number
  status: Status
  source: string
  mtime: number | null
  category: Category
  chance: Chance
  note: string
}

export type Info = {
  version: string
  platform: 'win32' | 'darwin' | 'linux' | 'web'
  admin: boolean
  can_elevate: boolean
  demo?: boolean
}

export type Preview =
  | { kind: 'image'; src: string; width?: number; height?: number }
  | { kind: 'text'; text: string }
  | { kind: 'none'; reason: string }

export type Diagnosis = {
  path: string
  name: string
  size: number
  kind: string | null
  label: string
  healthy: boolean
  problems: string[]
  needs_reference: boolean
  supported: boolean
}

export type RepairResult = { ok: boolean; output: string | null; actions: string[]; extra_outputs: string[] }

export type ScanDone = { cancelled: boolean; seconds: number; bad_sectors: number; volumes: string[]; count: number; error?: string }
export type RecoverDone = { ok: number; failed: number; bytes: number; errors: string[]; dest: string; cancelled: boolean; error?: string }
export type ImageDone = { copied: number; total: number; bad_sectors: number; complete: boolean; dest: string; error?: string }

export type RfEvent =
  | { type: 'scan:stage'; text: string }
  | { type: 'scan:progress'; frac: number; text: string }
  | { type: 'scan:found'; files: FileItem[] }
  | { type: 'scan:done'; result: ScanDone }
  | { type: 'recover:progress'; frac: number; text: string }
  | { type: 'recover:done'; result: RecoverDone }
  | { type: 'repair:progress'; index: number; frac: number }
  | { type: 'repair:item'; index: number; result: RepairResult }
  | { type: 'repair:done' }
  | { type: 'image:progress'; frac: number; text: string; speed: number; eta: number; bad: number }
  | { type: 'image:done'; result: ImageDone }
  | { type: 'drop'; paths: string[] }

export interface Api {
  info(): Promise<Info>
  devices(): Promise<Device[]>
  pick_image(): Promise<Device | null>
  start_scan(path: string, deep: boolean, groups: Category[] | null): Promise<{ ok: boolean; error?: string }>
  cancel(task: 'scan' | 'recover' | 'image'): Promise<void>
  preview(id: number): Promise<Preview>
  thumb(id: number): Promise<string | null>
  pick_folder(): Promise<string | null>
  same_device(dest: string): Promise<boolean>
  start_recover(ids: number[], dest: string, keep: boolean): Promise<{ ok: boolean; error?: string }>
  open_path(path: string): Promise<void>
  reveal(path: string): Promise<void>
  pick_files(): Promise<string[]>
  pick_reference(): Promise<string | null>
  diagnose(paths: string[]): Promise<Diagnosis[]>
  start_repair(items: { path: string; ref: string | null }[], out_dir: string | null): Promise<{ ok: boolean; error?: string }>
  pick_image_dest(name: string): Promise<string | null>
  start_image(source: string, dest: string): Promise<{ ok: boolean; error?: string }>
  restart_admin(): Promise<void>
  open_url(url: string): Promise<void>
}

declare global {
  interface Window {
    pywebview?: { api: Api }
    __rf?: (e: RfEvent) => void
  }
  const __DEMO__: boolean
}

const listeners = new Set<(e: RfEvent) => void>()
export function on(fn: (e: RfEvent) => void) {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
export function emit(e: RfEvent) {
  for (const fn of listeners) fn(e)
}
window.__rf = emit

let resolved: Api | null = null

/** Espera o pywebview ficar pronto (ou, fora dele, usa a demonstração). */
export async function connect(): Promise<Api> {
  if (resolved) return resolved
  if (!__DEMO__) {
    // O objeto `pywebview.api` aparece antes dos métodos: só vale quando `info` já existe.
    const ready = () => (typeof window.pywebview?.api?.info === 'function' ? window.pywebview.api : null)
    const real = await new Promise<Api | null>((res) => {
      if (ready()) return res(ready())
      const t0 = Date.now()
      // Navegador comum (desenvolvimento): sem pywebview, cai na demonstração.
      const limit = import.meta.env.DEV ? 600 : 15000
      const poll = () => {
        const a = ready()
        if (a || Date.now() - t0 > limit) return res(a)
        setTimeout(poll, 50)
      }
      window.addEventListener('pywebviewready', () => ready() && res(ready()), { once: true })
      poll()
    })
    if (real) return (resolved = real)
  }
  const { createMock } = await import('./mock')
  return (resolved = createMock(emit))
}

export function api(): Api {
  if (!resolved) throw new Error('API ainda não conectada')
  return resolved
}
