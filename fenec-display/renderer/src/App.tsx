import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { GlassStyles } from '@/components/liquid-glass/glass-layer'
import { GlassButton } from '@/components/liquid-glass/glass-button'
import { GlassTabs } from '@/components/liquid-glass/glass-tabs'
import { createToaster, GlassToaster } from '@/components/liquid-glass/glass-toast'
import { fenec, fmtId, friendlyError, type Contact, type HistoryItem, type InitData, type Net, type Peer, type SessionRow, type Settings } from './api'
import { Icon, type IconName } from './icons'
import { FoxLogo, type FoxLogoHandle } from './components/FoxLogo'
import { Home } from './views/Home'
import { Contacts } from './views/Contacts'
import { Recent } from './views/Recent'
import { SettingsView } from './views/Settings'

export const notify = createToaster()

export type View = 'home' | 'contacts' | 'recent' | 'settings'

type Ctx = {
  id: string
  settings: Settings
  save: (patch: Partial<Settings>) => Promise<void>
  setSettings: (s: Settings) => void
  contacts: Contact[]
  setContacts: (c: Contact[]) => void
  history: HistoryItem[]
  setHistory: (h: HistoryItem[]) => void
  peers: Peer[]
  net: Net
  online: Set<string>
  sessions: SessionRow[]
  version: string
  platform: string
  dark: boolean
  view: View
  go: (v: View) => void
  connect: (target: string, password?: string) => Promise<boolean>
}

const AppCtx = createContext<Ctx>(null!)
export const useApp = () => useContext(AppCtx)

const NAV: { view: View; icon: IconName; label: string }[] = [
  { view: 'home', icon: 'monitor', label: 'Conectar' },
  { view: 'contacts', icon: 'users', label: 'Contatos' },
  { view: 'recent', icon: 'history', label: 'Recentes' },
  { view: 'settings', icon: 'settings', label: 'Ajustes' },
]

export function App() {
  const [data, setData] = useState<InitData | null>(null)
  const [settings, setSettings] = useState<Settings>(null!)
  const [contacts, setContacts] = useState<Contact[]>([])
  const [history, setHistory] = useState<HistoryItem[]>([])
  const [peers, setPeers] = useState<Peer[]>([])
  const [net, setNet] = useState<Net>({ endpoints: [], port: null, addresses: [] })
  const [online, setOnline] = useState<Set<string>>(new Set())
  const [sessions, setSessions] = useState<SessionRow[]>([])
  const [systemDark, setSystemDark] = useState(true)
  const [view, setView] = useState<View>('home')
  const [splash, setSplash] = useState<'in' | 'out' | 'gone'>('in')
  const bootAt = useRef(performance.now())
  const headerFox = useRef<FoxLogoHandle>(null)

  const dark = settings ? settings.theme === 'dark' || (settings.theme === 'system' && systemDark) : true

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])

  useEffect(() => {
    fenec.init().then((d) => {
      setData(d)
      setSettings(d.settings)
      setContacts(d.contacts)
      setHistory(d.history)
      setPeers(d.peers)
      setNet(d.net)
      setSessions(d.sessions)
      setSystemDark(d.dark)
    })
    const offs = [
      fenec.onSettings(setSettings),
      fenec.onPeers(setPeers),
      fenec.onNet(setNet),
      fenec.onContacts(setContacts),
      fenec.onHistory(setHistory),
      fenec.onPresence((ids) => setOnline(new Set(ids))),
      fenec.onSessions(setSessions),
      fenec.onTheme(setSystemDark),
      fenec.onNotice((n) => (n.kind === 'error' ? notify.error(n.title, { description: n.text }) : notify(n.title, { description: n.text }))),
    ]
    return () => offs.forEach((off) => off())
  }, [])

  // A raposa do canto mexe as orelhas quando alguém conecta.
  const connectedCount = sessions.filter((s) => s.state === 'connected').length
  const prevCount = useRef(0)
  useEffect(() => {
    if (connectedCount > prevCount.current) headerFox.current?.play('happy')
    prevCount.current = connectedCount
  }, [connectedCount])

  const save = useCallback(async (patch: Partial<Settings>) => {
    setSettings(await fenec.setSettings(patch))
  }, [])

  const connect = useCallback(async (target: string, password?: string) => {
    const t = target.trim()
    if (!t) return false
    try {
      const r = await fenec.connect(t, password)
      if (!r.ok) {
        notify.error('Não foi possível conectar', { description: r.error, duration: 9000 })
        return false
      }
      headerFox.current?.play('perk')
      return true
    } catch (err) {
      notify.error('Não foi possível conectar', { description: friendlyError(err) })
      return false
    }
  }, [])

  // Atalhos: Ctrl/⌘ + 1–4 trocam de tela.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key >= '1' && e.key <= '4') {
        e.preventDefault()
        setView(NAV[Number(e.key) - 1].view)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!data) return
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const wait = Math.max(0, (reduce ? 300 : 1150) - (performance.now() - bootAt.current))
    const a = setTimeout(() => setSplash('out'), wait)
    const b = setTimeout(() => setSplash('gone'), wait + (reduce ? 200 : 650))
    return () => {
      clearTimeout(a)
      clearTimeout(b)
    }
  }, [data])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [view])

  const ctx = useMemo<Ctx | null>(
    () =>
      data && settings
        ? {
            id: data.id,
            settings,
            save,
            setSettings,
            contacts,
            setContacts,
            history,
            setHistory,
            peers,
            net,
            online,
            sessions,
            version: data.version,
            platform: data.platform,
            dark,
            view,
            go: setView,
            connect,
          }
        : null,
    [data, settings, save, contacts, history, peers, net, online, sessions, dark, view, connect],
  )

  if (!ctx) return <Splash leaving={false} />

  return (
    <AppCtx.Provider value={ctx}>
      <GlassStyles />
      <Backdrop />

      <div className="relative">
        <header
          className={`drag fixed inset-x-0 top-0 z-40 flex h-12 items-center gap-2.5 ${ctx.platform === 'darwin' ? 'pl-[92px]' : 'pl-5'}`}
          style={{ background: 'linear-gradient(var(--bg) 55%, color-mix(in srgb, var(--bg) 0%, transparent))' }}
        >
          <FoxLogo ref={headerFox} size={22} listening={connectedCount > 0} />
          <span className="text-[13px] font-semibold tracking-tight text-[var(--fg-2)]">Fenec Display</span>
          <SessionsPill sessions={sessions} />
          <div className="no-drag absolute left-1/2 flex -translate-x-1/2 items-center gap-2">
            <GlassTabs<View>
              aria-label="Navegação"
              size="sm"
              value={view}
              onValueChange={setView}
              highlightClassName="bg-white dark:bg-[#5a5a5e]"
              className="!bg-[var(--fill)]"
              options={NAV.map((n) => ({ value: n.view, icon: <Icon name={n.icon} size={14} />, label: n.label }))}
            />
            <GlassButton size="sm" aria-label={dark ? 'Tema claro' : 'Tema escuro'} title={dark ? 'Tema claro' : 'Tema escuro'} onClick={() => save({ theme: dark ? 'light' : 'dark' })} className="w-7 !px-0">
              <Icon name={dark ? 'sun' : 'moon'} size={14} className="shrink-0" />
            </GlassButton>
          </div>
        </header>

        <main className={`min-h-screen pt-12 ${splash !== 'in' ? 'app-enter' : ''}`}>
          <div key={view} className={`fade ${view === 'home' ? '' : 'px-10 pt-4 pb-28'}`}>
            {view === 'home' && <Home />}
            {view === 'contacts' && <Contacts />}
            {view === 'recent' && <Recent />}
            {view === 'settings' && <SettingsView />}
          </div>
        </main>
      </div>

      <GlassToaster toaster={notify} gather={false} side="bottom" align="end" title="Avisos" labels={{ less: 'Mostrar menos', clear: 'Limpar' }} />

      {splash !== 'gone' && <Splash leaving={splash === 'out'} />}
    </AppCtx.Provider>
  )
}

// Sessões em andamento, ao lado do nome: quem está acessando este computador e quem eu estou acessando.
function SessionsPill({ sessions }: { sessions: SessionRow[] }) {
  const live = sessions.filter((s) => s.state === 'connected')
  if (!live.length) return null
  const incoming = live.filter((s) => s.role === 'host')
  const label = incoming.length
    ? `${incoming[0].peerName || fmtId(incoming[0].peerId)} está acessando este computador`
    : `${live.length} ${live.length > 1 ? 'sessões abertas' : 'sessão aberta'}`
  return (
    <span className={`island-detail no-drag ml-1 inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-medium ${incoming.length ? 'bg-red-500/15 text-red-500' : 'bg-[var(--accent-soft)] text-[var(--accent-text)]'}`}>
      <span className={`size-1.5 rounded-full ${incoming.length ? 'bg-red-500' : 'bg-fenec'} animate-pulse`} />
      <span className="max-w-[260px] truncate">{label}</span>
    </span>
  )
}

function Splash({ leaving }: { leaving: boolean }) {
  const fox = useRef<FoxLogoHandle>(null)
  useEffect(() => {
    const t = setTimeout(() => fox.current?.play('twitch'), 620)
    return () => clearTimeout(t)
  }, [])
  return (
    <div aria-hidden className={`splash ${leaving ? 'splash-out' : ''}`}>
      <div className="splash-glow" />
      <div className="splash-inner">
        <FoxLogo ref={fox} size={92} className="splash-logo" />
        <div className="splash-name">Fenec Display</div>
      </div>
    </div>
  )
}

export function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[var(--bg)]">
      <div
        className="absolute -bottom-[40%] -left-[20%] size-[60vmax] rounded-full opacity-50 dark:opacity-30"
        style={{ background: 'radial-gradient(closest-side, rgba(255,138,61,0.35), rgba(255,138,61,0) 72%)' }}
      />
    </div>
  )
}

export function Empty({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="py-[12vh] text-center text-[var(--fg-3)]">
      <div
        className="mx-auto mb-5 size-[72px] bg-[var(--fg)] opacity-15"
        style={{ WebkitMask: 'url(assets/logo-mono.svg) center / contain no-repeat', mask: 'url(assets/logo-mono.svg) center / contain no-repeat' }}
      />
      <h3 className="mb-1 text-base font-semibold text-[var(--fg)]">{title}</h3>
      <p className="mb-5">{text}</p>
      {children}
    </div>
  )
}

export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">{title}</h1>
        {sub && <p className="mt-1 text-[var(--fg-3)]">{sub}</p>}
      </div>
      {children}
    </div>
  )
}
