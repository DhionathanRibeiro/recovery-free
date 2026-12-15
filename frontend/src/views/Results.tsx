// 3) Escolher os arquivos e 4) salvar.
// A lista pode ter centenas de milhares de itens: só o que aparece na tela é desenhado,
// e as miniaturas são pedidas ao motor aos poucos, quando o cartão entra na tela.
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { doSave, newScan, openSave, pickDest, setChecked } from '../actions'
import { api, type FileItem, type Preview } from '../api'
import { FoxLogo } from '../components/FoxLogo'
import { Steps } from '../components/Steps'
import { fmtBytes, fmtDate, fmtDuration, plural } from '../format'
import { CATEGORY_ICON, CATEGORY_LABEL, CATEGORY_TINT, Icon, type IconName } from '../icons'
import { ALL_GROUPS, set, useStore } from '../store'
import { Button, IconButton, Kbd, Notice, ProgressBar, Sheet, Switch, Tabs } from '../ui'

type Filter = { kind: 'all' } | { kind: 'status'; v: string } | { kind: 'cat'; v: string } | { kind: 'folder'; v: string }
type Sort = 'name' | 'size' | 'date' | 'status'
const CAT_ORDER = Object.fromEntries(ALL_GROUPS.map((g, i) => [g, i])) as Record<string, number>

const STATUS: Record<string, { label: string; short: string; color: string; icon: IconName }> = {
  deleted: { label: 'Apagados', short: 'Apagado', color: 'var(--danger)', icon: 'trash' },
  existing: { label: 'Ainda no dispositivo', short: 'Existente', color: 'var(--ok)', icon: 'check' },
  carved: { label: 'Achados por assinatura', short: 'Assinatura', color: '#b98cff', icon: 'sparkles' },
}
const CHANCE: Record<string, { color: string; pct: number; label: string }> = {
  boa: { color: 'var(--ok)', pct: 92, label: 'Boa chance de abrir perfeito' },
  média: { color: 'var(--warn)', pct: 55, label: 'Pode vir com partes danificadas' },
  baixa: { color: 'var(--danger)', pct: 22, label: 'Provavelmente danificado' },
}

export function Results() {
  const files = useStore((s) => s.files)
  const version = useStore((s) => s.filesVersion)
  const checked = useStore((s) => s.checked)
  const done = useStore((s) => s.scan.done)
  const selected = useStore((s) => s.selected)
  const saveOpen = useStore((s) => s.save.open)

  const [filter, setFilter] = useState<Filter>({ kind: 'all' })
  const [query, setQuery] = useState('')
  const q = useDeferredValue(query.trim().toLowerCase())
  const [sort, setSort] = useState<Sort>('status')
  const [mode, setMode] = useState<'grid' | 'list'>(() => (localStorage.getItem('rf-view') as 'grid' | 'list') || 'grid')
  const [focus, setFocus] = useState<number | null>(null)
  const search = useRef<HTMLInputElement>(null)

  useEffect(() => localStorage.setItem('rf-view', mode), [mode])

  const visible = useMemo(() => {
    let out = files.filter((f) => {
      if (q && !f.name.toLowerCase().includes(q) && !f.path.toLowerCase().includes(q)) return false
      if (filter.kind === 'status') return f.status === filter.v
      if (filter.kind === 'cat') return f.category === filter.v
      if (filter.kind === 'folder') return f.path === filter.v || f.path.startsWith(filter.v + '/')
      return true
    })
    const order = { deleted: 0, existing: 1, carved: 2 } as Record<string, number>
    const cmp: Record<Sort, (a: FileItem, b: FileItem) => number> = {
      name: (a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true }),
      size: (a, b) => b.size - a.size,
      date: (a, b) => (b.mtime ?? 0) - (a.mtime ?? 0),
      status: (a, b) => order[a.status] - order[b.status] || CAT_ORDER[a.category] - CAT_ORDER[b.category] || a.name.localeCompare(b.name, 'pt-BR', { numeric: true }),
    }
    out = out.slice().sort(cmp[sort])
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, version, q, filter, sort])

  const selSize = useMemo(() => {
    let n = 0
    for (const f of files) if (checked.has(f.id)) n += f.size
    return n
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checked, version])

  const allVisibleOn = visible.length > 0 && visible.every((f) => checked.has(f.id))
  const focused = focus != null ? files.find((f) => f.id === focus) ?? null : null

  // Atalhos: Ctrl+F busca, Ctrl+A marca o que está visível, Espaço marca o arquivo em foco, setas navegam.
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const inInput = (e.target as HTMLElement).tagName === 'INPUT'
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        search.current?.focus()
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && !inInput) {
        e.preventDefault()
        setChecked(visible.map((f) => f.id), !allVisibleOn)
      } else if (e.key === ' ' && !inInput && focus != null) {
        e.preventDefault()
        setChecked([focus], !checked.has(focus))
      } else if (e.key === 'Escape' && inInput) {
        setQuery('')
        ;(e.target as HTMLElement).blur()
      } else if (!inInput && ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key) && visible.length) {
        e.preventDefault()
        const i = Math.max(0, visible.findIndex((f) => f.id === focus))
        const cols = mode === 'grid' ? Number(document.querySelector<HTMLElement>('[data-cols]')?.dataset.cols || 1) : 1
        const step = { ArrowDown: cols, ArrowUp: -cols, ArrowLeft: -1, ArrowRight: 1 }[e.key]!
        const next = visible[Math.max(0, Math.min(visible.length - 1, focus == null ? 0 : i + step))]
        setFocus(next.id)
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [visible, allVisibleOn, focus, checked, mode])

  if (!files.length) return <NoResults deep={!!done} cancelled={!!done?.cancelled} />

  return (
    <div className="absolute inset-0 flex flex-col">
      <div className="flex shrink-0 items-center gap-4 px-6 pt-1 pb-3">
        <Steps current={saveOpen ? 3 : 2} />
        <span className="ml-auto truncate text-[12.5px] text-[var(--fg-3)]">
          {plural(files.length, 'arquivo', 'arquivos')} em {selected?.name}
          {done && ` · ${fmtDuration(done.seconds)}`}
          {done?.cancelled && ' · busca interrompida'}
        </span>
        <Button size="sm" kind="secondary" icon="refresh" onClick={newScan}>
          Nova busca
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 gap-4 px-6">
        <Sidebar files={files} version={version} filter={filter} setFilter={setFilter} />

        <section className="flex min-w-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center gap-2.5 pb-3">
            <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-full bg-[var(--fill)] px-3.5 transition-shadow focus-within:shadow-[0_0_0_3px_rgba(255,138,61,0.25)]">
              <Icon name="search" size={15} className="shrink-0 text-[var(--fg-3)]" />
              <input
                ref={search}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar arquivos…"
                className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-[var(--fg-3)]"
              />
              {query ? <IconButton icon="x" label="Limpar busca" size={22} onClick={() => setQuery('')} /> : <Kbd>Ctrl F</Kbd>}
            </label>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              aria-label="Ordenar"
              className="h-9 cursor-pointer rounded-full bg-[var(--fill)] px-3.5 text-[13px] font-medium outline-none"
            >
              <option value="status">Apagados primeiro</option>
              <option value="name">Nome</option>
              <option value="size">Maiores primeiro</option>
              <option value="date">Mais recentes</option>
            </select>
            <Tabs
              size="md"
              label="Modo de exibição"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'grid', label: '', icon: 'grid', hint: 'Grade com miniaturas' },
                { value: 'list', label: '', icon: 'list', hint: 'Lista detalhada' },
              ]}
            />
            <Button size="md" kind={allVisibleOn ? 'secondary' : 'plain'} icon={allVisibleOn ? 'x' : 'check'} onClick={() => setChecked(visible.map((f) => f.id), !allVisibleOn)} title="Ctrl+A">
              {allVisibleOn ? 'Desmarcar' : 'Marcar'} {visible.length === files.length ? 'todos' : `os ${visible.length.toLocaleString('pt-BR')}`}
            </Button>
          </div>

          {visible.length === 0 ? (
            <div className="grid flex-1 place-items-center text-[var(--fg-3)]">Nada aqui com esse filtro.</div>
          ) : mode === 'grid' ? (
            <Grid items={visible} focus={focus} setFocus={setFocus} />
          ) : (
            <List items={visible} focus={focus} setFocus={setFocus} />
          )}
        </section>

        <PreviewPanel file={focused} />
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-5 z-30 flex justify-center px-6">
        <div className={`glass pointer-events-auto flex items-center gap-4 rounded-full py-2 pr-2 pl-5 transition-all duration-500 ${checked.size ? '' : 'opacity-90'}`}>
          {checked.size ? (
            <span className="flex items-center gap-2 tabular-nums">
              <span className="grid h-6 min-w-6 place-items-center rounded-full bg-fenec px-1.5 text-[12px] font-bold text-white dark:text-fenec-ink">{checked.size.toLocaleString('pt-BR')}</span>
              <span className="font-semibold">{checked.size === 1 ? 'arquivo marcado' : 'arquivos marcados'}</span>
              <span className="text-[var(--fg-3)]">· {fmtBytes(selSize)}</span>
            </span>
          ) : (
            <span className="text-[var(--fg-3)]">Marque os arquivos que quer de volta</span>
          )}
          <Button kind="prominent" size="lg" iconEnd="arrowRight" disabled={!checked.size} onClick={openSave}>
            Recuperar
          </Button>
        </div>
      </div>

      <SaveSheet />
    </div>
  )
}

// ------------------------------------------------------------------ filtros
function Sidebar({ files, version, filter, setFilter }: { files: FileItem[]; version: number; filter: Filter; setFilter: (f: Filter) => void }) {
  const stats = useMemo(() => {
    const status: Record<string, number> = {}
    const cat: Record<string, number> = {}
    const folders = new Map<string, number>()
    for (const f of files) {
      status[f.status] = (status[f.status] || 0) + 1
      cat[f.category] = (cat[f.category] || 0) + 1
      if (f.path) {
        const top = f.path.split('/')[0]
        folders.set(top, (folders.get(top) || 0) + 1)
      }
    }
    return { status, cat, folders: [...folders].sort((a, b) => b[1] - a[1]).slice(0, 40) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version])
  const is = (f: Filter) => JSON.stringify(f) === JSON.stringify(filter)
  const Row = ({ f, icon, color, label, n }: { f: Filter; icon: IconName; color?: string; label: ReactNode; n: number }) => (
    <button
      onClick={() => setFilter(f)}
      className={`flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 text-left text-[13px] transition-colors ${is(f) ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]' : 'text-[var(--fg-2)] hover:bg-[var(--fill)] hover:text-[var(--fg)]'}`}
    >
      <Icon name={icon} size={15} style={{ color: is(f) ? undefined : color }} className="shrink-0" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="text-[11.5px] tabular-nums opacity-70">{n.toLocaleString('pt-BR')}</span>
    </button>
  )
  return (
    <aside className="flex w-[232px] shrink-0 flex-col gap-4 overflow-y-auto pb-28 max-[1000px]:hidden">
      <div className="flex flex-col gap-0.5">
        <Row f={{ kind: 'all' }} icon="layers" label="Tudo" n={files.length} />
      </div>
      <div>
        <div className="mb-1 px-3 text-[11px] font-bold tracking-[0.06em] text-[var(--fg-3)] uppercase">Situação</div>
        {Object.keys(STATUS)
          .filter((s) => stats.status[s])
          .map((s) => (
            <Row key={s} f={{ kind: 'status', v: s }} icon={STATUS[s].icon} color={STATUS[s].color} label={STATUS[s].label} n={stats.status[s]} />
          ))}
      </div>
      <div>
        <div className="mb-1 px-3 text-[11px] font-bold tracking-[0.06em] text-[var(--fg-3)] uppercase">Tipo</div>
        {ALL_GROUPS.filter((c) => stats.cat[c]).map((c) => (
          <Row key={c} f={{ kind: 'cat', v: c }} icon={CATEGORY_ICON[c]} color={CATEGORY_TINT[c]} label={CATEGORY_LABEL[c]} n={stats.cat[c]} />
        ))}
      </div>
      {stats.folders.length > 0 && (
        <div>
          <div className="mb-1 px-3 text-[11px] font-bold tracking-[0.06em] text-[var(--fg-3)] uppercase">Pastas</div>
          {stats.folders.map(([name, n]) => (
            <Row key={name} f={{ kind: 'folder', v: name }} icon="folder" label={name} n={n} />
          ))}
        </div>
      )}
    </aside>
  )
}

// ------------------------------------------------------------------ rolagem virtual
function useViewport() {
  const ref = useRef<HTMLDivElement>(null)
  const [vp, setVp] = useState({ top: 0, h: 600, w: 800 })
  useLayoutEffect(() => {
    const el = ref.current!
    const upd = () => setVp({ top: el.scrollTop, h: el.clientHeight, w: el.clientWidth })
    upd()
    const ro = new ResizeObserver(upd)
    ro.observe(el)
    el.addEventListener('scroll', upd, { passive: true })
    return () => {
      ro.disconnect()
      el.removeEventListener('scroll', upd)
    }
  }, [])
  return { ref, ...vp }
}

const CARD_W = 168
const CARD_H = 206
const GAP = 12

function Grid({ items, focus, setFocus }: { items: FileItem[]; focus: number | null; setFocus: (id: number) => void }) {
  const { ref, top, h, w } = useViewport()
  const checked = useStore((s) => s.checked)
  const cols = Math.max(1, Math.floor((w + GAP) / (CARD_W + GAP)))
  const rowH = CARD_H + GAP
  const rows = Math.ceil(items.length / cols)
  const first = Math.max(0, Math.floor(top / rowH) - 2)
  const last = Math.min(rows, Math.ceil((top + h) / rowH) + 2)
  const cardW = (w - GAP * (cols - 1)) / cols

  // mantém o item em foco visível ao navegar pelo teclado
  useEffect(() => {
    if (focus == null || !ref.current) return
    const i = items.findIndex((f) => f.id === focus)
    if (i < 0) return
    const y = Math.floor(i / cols) * rowH
    const el = ref.current
    if (y < el.scrollTop) el.scrollTop = y
    else if (y + rowH > el.scrollTop + el.clientHeight) el.scrollTop = y + rowH - el.clientHeight + 100
  }, [focus]) // eslint-disable-line react-hooks/exhaustive-deps

  const cells = []
  for (let r = first; r < last; r++)
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c
      if (i >= items.length) break
      const f = items[i]
      cells.push(
        <FileCard key={f.id} f={f} on={checked.has(f.id)} focused={focus === f.id} style={{ position: 'absolute', top: r * rowH, left: c * (cardW + GAP), width: cardW, height: CARD_H }} onFocus={() => setFocus(f.id)} />,
      )
    }
  return (
    <div ref={ref} data-cols={cols} className="relative min-h-0 flex-1 overflow-y-auto pb-28">
      <div style={{ height: rows * rowH }} className="relative">
        {cells}
      </div>
    </div>
  )
}

function Check({ on, onClick }: { on: boolean; onClick: (e: React.MouseEvent) => void }) {
  return (
    <span
      role="checkbox"
      aria-checked={on}
      onClick={onClick}
      className={`grid size-[22px] shrink-0 cursor-pointer place-items-center rounded-full border-2 transition-all duration-200 ${on ? 'scale-100 border-fenec bg-fenec text-white' : 'border-white/80 bg-black/20 backdrop-blur-sm hover:scale-110'}`}
    >
      {on && <Icon name="check" size={12} strokeWidth={3.2} />}
    </span>
  )
}

function FileCard({ f, on, focused, style, onFocus }: { f: FileItem; on: boolean; focused: boolean; style: React.CSSProperties; onFocus: () => void }) {
  const thumb = useThumb(f)
  const toggle = (e: React.MouseEvent) => {
    e.stopPropagation()
    setChecked([f.id], !on)
  }
  return (
    <div
      style={style}
      onClick={onFocus}
      onDoubleClick={toggle}
      className={`group flex cursor-pointer flex-col overflow-hidden rounded-[18px] border bg-[var(--surface)] transition-[box-shadow,border-color,transform] duration-200 ${
        on ? 'border-fenec shadow-[0_0_0_3px_rgba(255,138,61,0.22)]' : focused ? 'border-[var(--fg-3)]' : 'border-[var(--line)] hover:shadow-[0_10px_26px_rgba(0,0,0,0.1)]'
      }`}
    >
      <div className="relative h-[128px] shrink-0 overflow-hidden" style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${CATEGORY_TINT[f.category]} 22%, var(--surface-2)), var(--surface-2))` }}>
        {thumb ? (
          <img src={thumb} alt="" draggable={false} className="fade h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <div className="grid h-full place-items-center">
            <Icon name={CATEGORY_ICON[f.category]} size={38} style={{ color: CATEGORY_TINT[f.category] }} strokeWidth={1.4} />
            <span className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-md bg-black/10 px-1.5 text-[10px] font-bold text-[var(--fg-2)] uppercase dark:bg-white/10">{f.name.split('.').pop()}</span>
          </div>
        )}
        <span className="absolute top-2 left-2">
          <Check on={on} onClick={toggle} />
        </span>
        <span className="absolute top-2 right-2 rounded-full px-2 py-0.5 text-[10.5px] font-bold text-white backdrop-blur-md" style={{ background: `color-mix(in srgb, ${STATUS[f.status].color} 80%, transparent)` }}>
          {STATUS[f.status].short}
        </span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 px-3">
        <span className="truncate text-[12.5px] font-semibold" title={f.name}>
          {f.name}
        </span>
        <span className="flex items-center gap-1.5 text-[11.5px] text-[var(--fg-3)] tabular-nums">
          <span className="size-1.5 rounded-full" style={{ background: CHANCE[f.chance]?.color }} title={CHANCE[f.chance]?.label} />
          {fmtBytes(f.size)}
        </span>
      </div>
    </div>
  )
}

const ROW_H = 46

function List({ items, focus, setFocus }: { items: FileItem[]; focus: number | null; setFocus: (id: number) => void }) {
  const { ref, top, h } = useViewport()
  const checked = useStore((s) => s.checked)
  const first = Math.max(0, Math.floor(top / ROW_H) - 5)
  const last = Math.min(items.length, Math.ceil((top + h) / ROW_H) + 5)
  useEffect(() => {
    if (focus == null || !ref.current) return
    const i = items.findIndex((f) => f.id === focus)
    const el = ref.current
    const y = i * ROW_H
    if (y < el.scrollTop) el.scrollTop = y
    else if (y + ROW_H > el.scrollTop + el.clientHeight) el.scrollTop = y + ROW_H - el.clientHeight + 100
  }, [focus]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="card flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="grid shrink-0 grid-cols-[34px_1fr_90px_110px_130px] items-center gap-3 border-b border-[var(--line)] px-4 py-2.5 text-[11px] font-bold tracking-[0.05em] text-[var(--fg-3)] uppercase">
        <span />
        <span>Nome</span>
        <span className="text-right">Tamanho</span>
        <span>Situação</span>
        <span>Data</span>
      </div>
      <div ref={ref} className="relative min-h-0 flex-1 overflow-y-auto">
        <div style={{ height: items.length * ROW_H + 110 }} className="relative">
          {items.slice(first, last).map((f, k) => {
            const i = first + k
            const on = checked.has(f.id)
            return (
              <div
                key={f.id}
                onClick={() => setFocus(f.id)}
                onDoubleClick={() => setChecked([f.id], !on)}
                style={{ top: i * ROW_H, height: ROW_H }}
                className={`absolute inset-x-0 grid cursor-pointer grid-cols-[34px_1fr_90px_110px_130px] items-center gap-3 px-4 text-[13px] transition-colors ${focus === f.id ? 'bg-[var(--accent-soft)]' : on ? 'bg-[color-mix(in_srgb,var(--color-fenec)_6%,transparent)]' : 'hover:bg-[var(--fill)]'}`}
              >
                <span
                  role="checkbox"
                  aria-checked={on}
                  onClick={(e) => (e.stopPropagation(), setChecked([f.id], !on))}
                  className={`grid size-[20px] place-items-center rounded-md border-2 transition-all ${on ? 'border-fenec bg-fenec text-white' : 'border-[var(--fill-2)] hover:border-fenec'}`}
                >
                  {on && <Icon name="check" size={12} strokeWidth={3.2} />}
                </span>
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon name={CATEGORY_ICON[f.category]} size={16} style={{ color: CATEGORY_TINT[f.category] }} className="shrink-0" />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{f.name}</span>
                    {f.path && <span className="block truncate text-[11px] text-[var(--fg-3)]">{f.path}</span>}
                  </span>
                </span>
                <span className="text-right text-[var(--fg-2)] tabular-nums">{fmtBytes(f.size)}</span>
                <span className="flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: STATUS[f.status].color }}>
                  <span className="size-1.5 rounded-full" style={{ background: STATUS[f.status].color }} />
                  {STATUS[f.status].short}
                </span>
                <span className="truncate text-[12px] text-[var(--fg-3)]">{f.mtime ? fmtDate(f.mtime) : '—'}</span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ miniaturas e prévia
const thumbCache = new Map<number, string | null>()
const queue: { f: FileItem; done: (v: string | null) => void }[] = []
let inFlight = 0
function pump() {
  while (inFlight < 3 && queue.length) {
    const { f, done } = queue.pop()! // o mais recente primeiro: é o que está na tela agora
    inFlight++
    api()
      .thumb(f.id)
      .catch(() => null)
      .then((v) => {
        thumbCache.set(f.id, v)
        done(v)
        inFlight--
        pump()
      })
  }
}
export function clearThumbs() {
  thumbCache.clear()
}

function useThumb(f: FileItem) {
  const can = f.category === 'image' || f.category === 'raw' || f.category === 'video'
  const [src, setSrc] = useState<string | null>(() => thumbCache.get(f.id) ?? null)
  useEffect(() => {
    if (!can || thumbCache.has(f.id)) return
    let alive = true
    const job = { f, done: (v: string | null) => alive && setSrc(v) }
    queue.push(job)
    pump()
    return () => {
      alive = false
      const i = queue.indexOf(job)
      if (i >= 0) queue.splice(i, 1)
    }
  }, [f.id]) // eslint-disable-line react-hooks/exhaustive-deps
  return src
}

function PreviewPanel({ file }: { file: FileItem | null }) {
  const [pv, setPv] = useState<Preview | null>(null)
  const checked = useStore((s) => s.checked)
  useEffect(() => {
    setPv(null)
    if (!file) return
    let alive = true
    api()
      .preview(file.id)
      .then((p) => alive && setPv(p))
      .catch((e) => alive && setPv({ kind: 'none', reason: String(e) }))
    return () => {
      alive = false
    }
  }, [file?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!file)
    return (
      <aside className="flex w-[300px] shrink-0 flex-col items-center justify-center gap-3 pb-28 text-center max-[1240px]:hidden">
        <Icon name="eye" size={30} className="text-[var(--fg-3)]" />
        <p className="max-w-[220px] text-[13px] text-[var(--fg-3)]">
          Clique num arquivo para ver a prévia. <br />
          Clique duas vezes (ou <Kbd>Espaço</Kbd>) para marcar.
        </p>
      </aside>
    )
  const on = checked.has(file.id)
  const ch = CHANCE[file.chance] ?? CHANCE.média
  return (
    <aside key={file.id} className="fade flex w-[300px] shrink-0 flex-col gap-3 overflow-y-auto pb-28 max-[1240px]:hidden">
      <div className="card grid aspect-[4/3] place-items-center overflow-hidden" style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${CATEGORY_TINT[file.category]} 18%, var(--surface)), var(--surface))` }}>
        {!pv ? (
          <div className="sk h-full w-full rounded-none" />
        ) : pv.kind === 'image' ? (
          <img src={pv.src} alt={file.name} className="fade h-full w-full object-contain" />
        ) : pv.kind === 'text' ? (
          <pre className="selectable h-full w-full overflow-auto p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-[var(--fg-2)]">{pv.text}</pre>
        ) : (
          <div className="flex flex-col items-center gap-2 px-6 text-center">
            <Icon name={CATEGORY_ICON[file.category]} size={40} style={{ color: CATEGORY_TINT[file.category] }} strokeWidth={1.4} />
            <span className="text-[12px] text-[var(--fg-3)]">{pv.reason}</span>
          </div>
        )}
      </div>
      <div className="card flex flex-col gap-3 p-4">
        <div className="selectable text-[14px] leading-snug font-semibold break-all">{file.name}</div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[12.5px]">
          <dt className="text-[var(--fg-3)]">Tamanho</dt>
          <dd className="tabular-nums">{fmtBytes(file.size)}</dd>
          <dt className="text-[var(--fg-3)]">Data</dt>
          <dd>{fmtDate(file.mtime)}</dd>
          <dt className="text-[var(--fg-3)]">Situação</dt>
          <dd style={{ color: STATUS[file.status].color }} className="font-semibold">
            {STATUS[file.status].short}
          </dd>
          <dt className="text-[var(--fg-3)]">Origem</dt>
          <dd>{file.source}</dd>
          {file.path && (
            <>
              <dt className="text-[var(--fg-3)]">Pasta</dt>
              <dd className="selectable break-all">{file.path}</dd>
            </>
          )}
        </dl>
        <div>
          <div className="mb-1.5 flex justify-between text-[12px]">
            <span className="text-[var(--fg-3)]">Chance de recuperar</span>
            <span className="font-semibold" style={{ color: ch.color }}>
              {file.chance}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--fill)]">
            <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${ch.pct}%`, background: ch.color }} />
          </div>
          <div className="mt-1.5 text-[11.5px] text-[var(--fg-3)]">{ch.label}</div>
        </div>
        {file.note && <div className="rounded-xl bg-[var(--fill)] px-3 py-2 text-[12px] text-[var(--fg-2)]">{file.note}</div>}
        <Button kind={on ? 'secondary' : 'prominent'} icon={on ? 'x' : 'check'} onClick={() => setChecked([file.id], !on)}>
          {on ? 'Desmarcar' : 'Marcar para recuperar'}
        </Button>
      </div>
    </aside>
  )
}

// ------------------------------------------------------------------ nada encontrado
function NoResults({ deep, cancelled }: { deep: boolean; cancelled: boolean }) {
  const wasDeep = useStore((s) => s.deep)
  return (
    <div className="absolute inset-0 grid place-items-center px-8">
      <div className="rise flex max-w-[460px] flex-col items-center gap-4 text-center">
        <FoxLogo size={84} className="opacity-80 grayscale-[40%]" />
        <h2 className="text-[24px] font-bold tracking-tight">Não encontrei nada desta vez</h2>
        <p className="text-[14px] text-[var(--fg-2)]">
          {cancelled
            ? 'A busca foi interrompida antes de achar arquivos. Tente de novo e deixe terminar.'
            : !wasDeep
              ? 'A verificação rápida só lê o sistema de arquivos. Ligue a verificação profunda: ela procura arquivo por arquivo, mesmo em cartões formatados ou corrompidos.'
              : 'Se o cartão foi sobrescrito com muitos dados novos, os arquivos antigos podem ter sido apagados de vez. Confira se escolheu o dispositivo certo.'}
        </p>
        <div className="flex gap-2">
          {deep && !wasDeep && (
            <Button
              kind="prominent"
              icon="zap"
              onClick={() => {
                set({ deep: true })
                newScan()
              }}
            >
              Ligar verificação profunda
            </Button>
          )}
          <Button kind="secondary" icon="arrowLeft" onClick={newScan}>
            Escolher outro local
          </Button>
        </div>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ 4. salvar
function SaveSheet() {
  const save = useStore((s) => s.save)
  const n = useStore((s) => s.checked.size)
  const close = useCallback(() => !save.running && set((s) => ({ save: { ...s.save, open: false } })), [save.running])
  const d = save.done
  return (
    <Sheet open={save.open} onClose={close} label="Salvar arquivos">
      {d && !d.error ? (
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="relative grid size-24 place-items-center">
            <span className="absolute inset-0 rounded-full bg-[var(--accent-soft)]" />
            <FoxLogo size={64} />
          </div>
          <div>
            <h2 className="text-[24px] font-bold tracking-tight">{d.cancelled ? 'Salvamento interrompido' : 'Pronto! Seus arquivos voltaram.'}</h2>
            <p className="mt-1.5 text-[14px] text-[var(--fg-2)]">
              {plural(d.ok, 'arquivo salvo', 'arquivos salvos')} ({fmtBytes(d.bytes)}) em
              <br />
              <span className="selectable font-medium text-[var(--fg)]">{d.dest}</span>
            </p>
          </div>
          {d.failed > 0 && (
            <Notice tone="warn" title={`${plural(d.failed, 'arquivo não pôde ser salvo', 'arquivos não puderam ser salvos')}`}>
              {d.errors.slice(0, 3).join(' · ')}
            </Notice>
          )}
          <Notice tone="info" icon="wrench">
            Algum arquivo não abre? Use a aba <b>Reparar</b>: ela tenta consertar fotos, vídeos, PDFs e documentos do Office.
          </Notice>
          <div className="mt-1 flex gap-2">
            <Button kind="secondary" onClick={close}>
              Concluir
            </Button>
            <Button kind="prominent" icon="folderOpen" onClick={() => api().open_path(d.dest)} data-autofocus>
              Abrir pasta
            </Button>
          </div>
        </div>
      ) : save.running ? (
        <div className="flex flex-col items-center gap-5 py-2 text-center">
          <FoxLogo size={64} listening />
          <div>
            <h2 className="text-[20px] font-bold tracking-tight">Salvando {plural(n, 'arquivo', 'arquivos')}…</h2>
            <p className="mt-1 truncate text-[13px] text-[var(--fg-3)]">{save.text}</p>
          </div>
          <div className="w-full">
            <ProgressBar value={save.frac * 100} segments={36} height={8} />
            <div className="mt-2 text-right text-[12px] font-semibold tabular-nums">{Math.floor(save.frac * 100)}%</div>
          </div>
          <Button kind="plain" icon="stop" onClick={() => api().cancel('recover')}>
            Parar
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <div>
            <h2 className="text-[22px] font-bold tracking-tight">Onde salvar?</h2>
            <p className="mt-1 text-[13.5px] text-[var(--fg-2)]">{plural(n, 'arquivo será copiado', 'arquivos serão copiados')} para a pasta que você escolher.</p>
          </div>
          <button
            onClick={pickDest}
            data-autofocus
            className={`flex cursor-pointer items-center gap-4 rounded-[20px] border-2 px-4 py-4 text-left transition-all ${save.dest ? (save.sameDevice ? 'border-[var(--danger)]' : 'border-fenec') : 'border-dashed border-[var(--fill-2)] hover:border-fenec'}`}
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <Icon name="folderOpen" size={21} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{save.dest ? 'Pasta de destino' : 'Escolher pasta…'}</span>
              <span className="block truncate text-[12.5px] text-[var(--fg-3)]">{save.dest || 'De preferência no HD do computador ou em outro pendrive'}</span>
            </span>
            {save.dest && <span className="text-[12px] font-semibold text-[var(--accent-text)]">Trocar</span>}
          </button>
          {save.sameDevice ? (
            <Notice tone="danger" title="Esta pasta está no mesmo dispositivo que você está recuperando">
              Gravar lá pode apagar de vez justamente os arquivos que você quer salvar. Escolha outro disco.
            </Notice>
          ) : (
            <Notice tone="info" icon="shield">
              Nunca salve no mesmo cartão ou disco de onde os arquivos vieram.
            </Notice>
          )}
          <Switch checked={save.keep} onChange={(v) => set((s) => ({ save: { ...s.save, keep: v } }))} label="Manter as pastas originais" description="Recria a estrutura de pastas (ex.: DCIM/100CANON). Desligado, tudo vai para uma pasta só." />
          <div className="flex justify-end gap-2">
            <Button kind="plain" onClick={close}>
              Cancelar
            </Button>
            <Button kind={save.sameDevice ? 'danger' : 'prominent'} size="lg" icon="download" disabled={!save.dest} onClick={doSave}>
              {save.sameDevice ? 'Salvar mesmo assim' : 'Salvar arquivos'}
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  )
}
