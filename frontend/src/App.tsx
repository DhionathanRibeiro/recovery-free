import { useEffect, useRef, useState } from 'react'

import { loadDevices, onCelebrate, wireEvents } from './actions'
import { connect } from './api'
import { FoxLogo, type FoxLogoHandle } from './components/FoxLogo'
import { Island } from './components/Island'
import type { IconName } from './icons'
import { set, setTheme, useStore, type View } from './store'
import { burstConfetti, IconButton, Tabs, Toaster } from './ui'
import { Help } from './views/Help'
import { Imaging } from './views/Imaging'
import { Recover } from './views/Recover'
import { Repair } from './views/Repair'

const NAV: { view: View; label: string; icon: IconName; key: string }[] = [
  { view: 'recover', label: 'Recuperar', icon: 'recover', key: '1' },
  { view: 'repair', label: 'Reparar', icon: 'wrench', key: '2' },
  { view: 'image', label: 'Imagem do disco', icon: 'disc', key: '3' },
  { view: 'help', label: 'Ajuda', icon: 'help', key: '4' },
]

export function App() {
  const [ready, setReady] = useState(false)
  const [splash, setSplash] = useState<'in' | 'out' | 'gone'>('in')
  const view = useStore((s) => s.view)
  const theme = useStore((s) => s.theme)
  const busy = useStore((s) => s.scan.running || s.save.running || s.repair.running || s.imaging.running)
  const fox = useRef<FoxLogoHandle>(null)

  useEffect(() => {
    const off = wireEvents()
    onCelebrate(() => {
      fox.current?.play('happy')
      burstConfetti()
    })
    const t0 = performance.now()
    connect().then(async (a) => {
      set({ info: await a.info() })
      loadDevices()
      setReady(true)
      // avisa o Python que a interface carregou (se não chegar, ele explica o problema à pessoa)
      ;(window as unknown as { __rfReady: boolean }).__rfReady = true
      // o logo fica pelo menos um instante na tela, depois sai com elegância
      const wait = Math.max(0, 1100 - (performance.now() - t0))
      setTimeout(() => setSplash('out'), wait)
      setTimeout(() => setSplash('gone'), wait + 600)
    })
    return off
  }, [])

  // Soltar um arquivo em qualquer lugar não pode fazer a janela "navegar" para ele:
  // o Python recebe o caminho e a interface abre o Reparo.
  useEffect(() => {
    const stop = (e: DragEvent) => e.preventDefault()
    window.addEventListener('dragover', stop)
    window.addEventListener('drop', stop)
    return () => {
      window.removeEventListener('dragover', stop)
      window.removeEventListener('drop', stop)
    }
  }, [])

  // Atalhos: Ctrl+1…4 trocam de aba.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      const n = NAV.find((x) => x.key === e.key)
      if (n) {
        e.preventDefault()
        set({ view: n.view })
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  return (
    <>
      <Backdrop />
      {ready && (
        <div className={`flex h-full flex-col ${splash !== 'in' ? 'app-enter' : ''}`}>
          <header className="relative z-40 flex h-14 shrink-0 items-center gap-2.5 px-5">
            <button className="flex cursor-pointer items-center gap-2.5" onClick={() => fox.current?.play('twitch')} aria-label="Fenec Recovery">
              <FoxLogo ref={fox} size={24} idle listening={busy} />
              <span className="text-[14px] font-bold tracking-tight">
                Fenec <span className="text-fenec">Recovery</span>
              </span>
            </button>
            <Island />
            <nav className="absolute left-1/2 -translate-x-1/2">
              <Tabs
                label="Navegação"
                value={view}
                onChange={(v) => set({ view: v })}
                options={NAV.map((n) => ({ value: n.view, label: <span className="max-[820px]:hidden">{n.label}</span>, icon: n.icon, hint: `${n.label} (Ctrl+${n.key})` }))}
              />
            </nav>
            <div className="ml-auto flex items-center gap-1">
              <IconButton icon={theme === 'dark' ? 'sun' : 'moon'} label={theme === 'dark' ? 'Tema claro' : 'Tema escuro'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
            </div>
          </header>
          <main className="relative min-h-0 flex-1">
            <div key={view} className="fade absolute inset-0">
              {view === 'recover' && <Recover />}
              {view === 'repair' && <Repair />}
              {view === 'image' && <Imaging />}
              {view === 'help' && <Help />}
            </div>
          </main>
        </div>
      )}
      <Toaster />
      {splash !== 'gone' && <Splash leaving={splash === 'out'} />}
    </>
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
        <FoxLogo ref={fox} size={96} className="splash-logo" />
        <div className="splash-name">
          Fenec <span className="text-fenec">Recovery</span>
        </div>
      </div>
    </div>
  )
}

// Fundo: um brilho suave e parado, para o vidro ter cor por trás.
function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[var(--bg)]">
      <div className="absolute -bottom-[40%] -left-[20%] size-[60vmax] rounded-full opacity-50 dark:opacity-30" style={{ background: 'radial-gradient(closest-side, rgba(255,138,61,0.35), rgba(255,138,61,0) 72%)' }} />
      <div className="absolute -top-[30%] -right-[20%] size-[50vmax] rounded-full opacity-30 dark:opacity-20" style={{ background: 'radial-gradient(closest-side, rgba(255,179,107,0.3), rgba(255,179,107,0) 72%)' }} />
    </div>
  )
}
