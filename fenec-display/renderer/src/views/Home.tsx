import { useEffect, useRef, useState, type ReactNode } from 'react'

import { GlassCard } from '@/components/liquid-glass/glass-card'
import { GlassButton } from '@/components/liquid-glass/glass-button'
import { fenec, fmtId, OS_NAME } from '../api'
import { useApp } from '../App'
import { Icon, type IconName } from '../icons'
import { Mascot, type MascotHandle, type Mood } from '../components/Mascot'
import { IconButton } from '../ui'

// Só dígitos viram "123 456 789"; um IP ou nome fica como foi digitado.
const formatTarget = (raw: string) => {
  const digits = raw.replace(/\s+/g, '')
  return /^\d{1,9}$/.test(digits) ? digits.replace(/(\d{3})(?=\d)/g, '$1 ') : raw
}
const isFullId = (t: string) => /^[1-9]\d{8}$/.test(t.replace(/\s+/g, ''))
const looksLikeAddress = (t: string) => /[.:]/.test(t) || /^[a-z][\w-]*$/i.test(t.trim())

// ---------------------------------------------------------------- tela inicial
// O mesmo deserto do Fenec Download: a raposa sentada na duna, olhando o mouse. Aqui ela segura
// o número deste computador e espera o número do outro.
export function Home() {
  const { id, peers, contacts, history, online, sessions, connect, net, settings, go } = useApp()
  const [text, setText] = useState('')
  const [focused, setFocused] = useState(false)
  const [sleeping, setSleeping] = useState(false)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const fox = useRef<MascotHandle>(null)

  useEffect(() => {
    input.current?.focus()
  }, [])

  // Dorme depois de 45 s sem ninguém mexer; acorda levantando as orelhas.
  useEffect(() => {
    let timer = 0
    const wake = () => {
      setSleeping((was) => {
        if (was) fox.current?.play('perk')
        return false
      })
      clearTimeout(timer)
      timer = window.setTimeout(() => setSleeping(true), 45000)
    }
    wake()
    window.addEventListener('pointermove', wake, { passive: true })
    window.addEventListener('keydown', wake)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointermove', wake)
      window.removeEventListener('keydown', wake)
    }
  }, [])

  const incoming = sessions.filter((s) => s.role === 'host' && s.state === 'connected')
  const ready = isFullId(text) || (text.trim().length > 2 && looksLikeAddress(text) && !/^\d[\d\s]*$/.test(text))

  const go2 = async (target = text) => {
    if (!target.trim() || busy) return
    setBusy(true)
    fox.current?.play('perk')
    const ok = await connect(target.replace(/\s+/g, ''))
    setBusy(false)
    if (ok) setText('')
  }

  const copyId = () => {
    fenec.writeClipboard(id)
    setCopied(true)
    fox.current?.play('happy')
    setTimeout(() => setCopied(false), 1600)
  }

  const mood: Mood = sleeping ? 'sleep' : busy ? 'listening' : incoming.length ? 'alert' : copied ? 'happy' : focused || text ? 'alert' : 'idle'

  const line = sleeping
    ? 'zZz… me chame com um número.'
    : incoming.length
      ? `${incoming[0].peerName || fmtId(incoming[0].peerId)} está vendo esta tela.`
      : copied
        ? 'Copiado! Mande para quem vai te ajudar.'
        : busy
          ? 'Farejando o caminho…'
          : 'Qual computador vamos visitar?'

  // Sugestões: quem está por perto, contatos e os últimos acessados.
  const recentOut = history.filter((h) => h.dir === 'out')
  const suggestions: Chip[] = []
  const seen = new Set<string>()
  for (const p of peers) {
    seen.add(p.id)
    suggestions.push({ id: p.id, label: p.name || fmtId(p.id), icon: 'wifi', hint: `Na sua rede · ${OS_NAME[p.os] ?? p.os}`, online: true })
  }
  for (const c of contacts) {
    if (seen.has(c.id)) continue
    seen.add(c.id)
    suggestions.push({ id: c.id, label: c.name || fmtId(c.id), icon: 'star', hint: fmtId(c.id), online: online.has(c.id) })
  }
  for (const h of recentOut) {
    if (seen.has(h.id)) continue
    seen.add(h.id)
    suggestions.push({ id: h.id, label: h.name || fmtId(h.id), icon: 'history', hint: fmtId(h.id), online: online.has(h.id) })
  }

  const lan = net.endpoints.find((e) => e.local)
  const internet = net.endpoints.find((e) => !e.local)

  return (
    <section className="relative overflow-hidden" style={{ height: 'calc(100vh - 48px)', minHeight: 600 }}>
      <Desert />

      <div className="relative z-10 mx-auto flex h-full max-w-[720px] flex-col items-center px-8 pt-[5vh] text-center">
        <h1 key={line} className="speak mb-5 text-[clamp(26px,3.4vw,38px)] leading-tight font-semibold tracking-[-0.03em]">
          {line}
        </h1>

        {/* O número deste computador: o que a pessoa do outro lado precisa digitar. */}
        <div className="mb-5 flex items-center gap-3 rounded-full bg-[var(--surface)]/80 py-1.5 pr-1.5 pl-5 shadow-[0_0_0_0.5px_var(--line),0_8px_30px_rgba(0,0,0,0.08)] backdrop-blur-md">
          <span className="text-left leading-tight">
            <span className="block text-[11px] font-medium text-[var(--fg-3)]">Este computador</span>
            <span className="block font-mono text-[22px] font-semibold tracking-[0.04em] tabular-nums">{fmtId(id)}</span>
          </span>
          <GlassButton size="sm" onClick={copyId} icon={<Icon name={copied ? 'check' : 'copy'} size={15} className="shrink-0" />} iconPosition="start" className="!h-9 !px-3.5 !text-[13px] !font-medium">
            {copied ? 'Copiado' : 'Copiar'}
          </GlassButton>
        </div>

        <form
          className="w-full"
          onSubmit={(e) => {
            e.preventDefault()
            go2()
          }}
        >
          <GlassCard className="flex h-[60px] items-center gap-2 rounded-[30px] pr-2 pl-5 text-left">
            <Icon name="monitor" size={19} className="shrink-0 text-[var(--fg-3)]" />
            <input
              ref={input}
              value={text}
              onChange={(e) => setText(formatTarget(e.target.value))}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData('text').trim()
                if (isFullId(pasted)) {
                  e.preventDefault()
                  setText(formatTarget(pasted.replace(/\s+/g, '')))
                }
              }}
              spellCheck={false}
              inputMode="numeric"
              placeholder="Número do outro computador ou IP"
              aria-label="Número do outro computador ou endereço IP"
              className="h-full min-w-0 flex-1 bg-transparent font-medium tracking-wide outline-none placeholder:font-normal placeholder:tracking-normal placeholder:text-[var(--fg-3)] text-[17px]"
            />
            {text ? (
              <IconButton icon="x" label="Limpar" onClick={() => setText('')} />
            ) : (
              <button
                type="button"
                onClick={async () => {
                  const t = (await fenec.readClipboard()).trim()
                  if (t) setText(formatTarget(t.replace(/\s+/g, '').length <= 9 ? t.replace(/\s+/g, '') : t))
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium text-[var(--fg-2)] hover:bg-[var(--fill)] hover:text-[var(--fg)]"
              >
                <Icon name="clipboard" size={15} /> Colar
              </button>
            )}
            <GlassButton type="submit" material="tinted" aria-label="Conectar" disabled={!ready || busy} className="h-11 !px-5 bg-fenec text-white !text-[14px] !font-semibold dark:text-fenec-ink">
              {busy ? 'Conectando…' : 'Conectar'}
            </GlassButton>
          </GlassCard>
        </form>

        <div className="mt-4 flex min-h-[36px] max-w-full flex-wrap justify-center gap-2">
          {suggestions.slice(0, 6).map((c) => (
            <SuggestionChip key={c.id} chip={c} onClick={() => go2(c.id)} />
          ))}
        </div>

        <div className="relative mt-auto mb-[9vh]">
          <Mascot ref={fox} size={176} mood={mood} className="fox-sit text-[var(--fg-3)]" />
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-5 z-10 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 px-8 text-[12px] text-[var(--fg-3)]">
        <Status on={lan?.state === 'online'} label={lan?.state === 'online' ? `Rede local${net.addresses[0] ? ` · ${net.addresses[0]}` : ''}` : 'Rede local desligada'} />
        {internet ? (
          <Status on={internet.state === 'online'} label={internet.state === 'online' ? 'Internet · conectado ao servidor' : internet.state === 'connecting' ? 'Internet · conectando…' : 'Internet · servidor fora do ar'} />
        ) : (
          <button type="button" onClick={() => go('settings')} className="underline-offset-2 hover:text-[var(--fg)] hover:underline">
            Configurar acesso pela internet
          </button>
        )}
        <span className="inline-flex items-center gap-1.5">
          <Icon name={settings.access === 'off' ? 'lock' : settings.hasPassword ? 'key' : 'shield'} size={13} />
          {settings.access === 'off' ? 'Não aceita conexões' : settings.hasPassword ? 'Acesso com senha ou aceite' : 'Acesso só com o seu aceite'}
        </span>
        <span className="hidden md:inline">
          <Kbd>Enter</Kbd> conecta
        </span>
      </div>
    </section>
  )
}

type Chip = { id: string; label: string; icon: IconName; hint: string; online: boolean }

function SuggestionChip({ chip, onClick }: { chip: Chip; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={`Conectar a ${chip.label} (${fmtId(chip.id)})`}
      className="clip-chip inline-flex max-w-[240px] items-center gap-2 rounded-full bg-[var(--surface)]/80 py-1.5 pr-3.5 pl-2 text-left shadow-[0_0_0_0.5px_var(--line)] backdrop-blur-md transition hover:bg-[var(--surface)] hover:shadow-[0_0_0_1px_var(--color-fenec)]"
    >
      <span className="relative grid size-6 shrink-0 place-items-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)]">
        <Icon name={chip.icon} size={13} />
        {chip.online && <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-[var(--surface)] bg-green-500" />}
      </span>
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-[12.5px] font-medium">{chip.label}</span>
        <span className="block truncate text-[11px] text-[var(--fg-3)]">{chip.hint}</span>
      </span>
    </button>
  )
}

function Status({ on, label }: { on: boolean; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`size-1.5 rounded-full ${on ? 'bg-green-500' : 'bg-[var(--fg-3)]'}`} />
      {label}
    </span>
  )
}

function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-md bg-[var(--fill)] px-1.5 py-0.5 font-sans text-[11px] font-medium text-[var(--fg-2)]">{children}</kbd>
}

// O deserto: três dunas que andam devagar, um sol que respira e poeira subindo.
export function Desert() {
  return (
    <div aria-hidden className="desert pointer-events-none absolute inset-0">
      <div className="desert-sun" />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <span key={i} className="dust" style={{ left: `${8 + i * 12}%`, animationDelay: `${-i * 2.3}s`, animationDuration: `${14 + (i % 3) * 5}s` }} />
      ))}
      {[0, 1, 2].map((i) => (
        <div key={i} className={`dune dune-${i}`}>
          <svg viewBox="0 0 2000 200" preserveAspectRatio="none" className="h-full w-full">
            <path d={DUNES[i]} />
          </svg>
        </div>
      ))}
    </div>
  )
}
const DUNES = [
  'M0 120 C180 60 320 50 500 100 S820 150 1000 120 C1180 60 1320 50 1500 100 S1820 150 2000 120 V200 H0Z',
  'M0 110 C220 150 380 40 560 70 S860 140 1000 110 C1220 150 1380 40 1560 70 S1860 140 2000 110 V200 H0Z',
  'M0 140 C160 100 340 90 520 120 S840 160 1000 140 C1160 100 1340 90 1520 120 S1840 160 2000 140 V200 H0Z',
]

