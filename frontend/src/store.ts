// Estado do app num só lugar, fora dos componentes: trocar de aba nunca perde uma verificação,
// uma seleção ou um reparo em andamento. Os componentes leem com useStore(seletor).
import { useSyncExternalStore } from 'react'

import type { Category, Device, Diagnosis, FileItem, ImageDone, Info, RecoverDone, RepairResult, ScanDone } from './api'

export type View = 'recover' | 'repair' | 'image' | 'help'
export type RecoverStage = 'pick' | 'scan' | 'results'

export const ALL_GROUPS: Category[] = ['image', 'raw', 'video', 'audio', 'document', 'archive', 'other']

export type RepairItem = {
  path: string
  diag: Diagnosis | null
  ref: string | null
  state: 'checking' | 'ready' | 'working' | 'done' | 'failed'
  frac: number
  result: RepairResult | null
}

export type Toast = { id: number; tone: 'ok' | 'warn' | 'error' | 'info'; title: string; text?: string; action?: { label: string; run: () => void } }

export type State = {
  info: Info | null
  view: View
  theme: 'dark' | 'light'

  devices: Device[] | null
  devicesError: string | null
  selected: Device | null
  deep: boolean
  groups: Category[]

  stage: RecoverStage
  scan: {
    running: boolean
    stopping: boolean
    stageText: string
    frac: number
    text: string
    startedAt: number
    counts: Record<string, number>
    recent: FileItem[]
    done: ScanDone | null
  }
  /** Lista mutável (pode ter centenas de milhares de itens); filesVersion avisa que mudou. */
  files: FileItem[]
  filesVersion: number
  checked: Set<number>

  save: {
    open: boolean
    dest: string
    keep: boolean
    sameDevice: boolean
    running: boolean
    frac: number
    text: string
    done: RecoverDone | null
  }

  repair: { items: RepairItem[]; outDir: string | null; running: boolean }

  imaging: {
    source: Device | null
    dest: string
    running: boolean
    frac: number
    text: string
    speed: number
    eta: number
    bad: number
    done: ImageDone | null
  }

  toasts: Toast[]
}

const emptyCounts = () => Object.fromEntries(ALL_GROUPS.map((g) => [g, 0])) as Record<string, number>

let state: State = {
  info: null,
  view: 'recover',
  theme: (document.documentElement.dataset.theme as 'dark' | 'light') || 'dark',
  devices: null,
  devicesError: null,
  selected: null,
  deep: true,
  groups: [...ALL_GROUPS],
  stage: 'pick',
  scan: { running: false, stopping: false, stageText: '', frac: 0, text: '', startedAt: 0, counts: emptyCounts(), recent: [], done: null },
  files: [],
  filesVersion: 0,
  checked: new Set(),
  save: { open: false, dest: '', keep: true, sameDevice: false, running: false, frac: 0, text: '', done: null },
  repair: { items: [], outDir: null, running: false },
  imaging: { source: null, dest: '', running: false, frac: 0, text: '', speed: 0, eta: 0, bad: 0, done: null },
  toasts: [],
}

const subs = new Set<() => void>()

export function get(): State {
  return state
}

export function set(patch: Partial<State> | ((s: State) => Partial<State>)) {
  const p = typeof patch === 'function' ? patch(state) : patch
  state = { ...state, ...p }
  for (const fn of subs) fn()
}

export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore(
    (fn) => (subs.add(fn), () => void subs.delete(fn)),
    () => sel(state),
  )
}

export function resetScan() {
  set({
    scan: { running: false, stopping: false, stageText: '', frac: 0, text: '', startedAt: 0, counts: emptyCounts(), recent: [], done: null },
    files: [],
    filesVersion: state.filesVersion + 1,
    checked: new Set(),
  })
}

let toastId = 0
export function toast(t: Omit<Toast, 'id'>, ms = 5200) {
  const id = ++toastId
  set((s) => ({ toasts: [...s.toasts.slice(-3), { ...t, id }] }))
  if (ms) setTimeout(() => dismiss(id), ms)
  return id
}
export function dismiss(id: number) {
  set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
}

export function setTheme(theme: 'dark' | 'light') {
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem('rf-theme', theme)
  } catch {
    /* modo privado: tudo bem */
  }
  set({ theme })
}
