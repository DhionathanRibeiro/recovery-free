// Janela de quem é acessado: o pedido de acesso (aceitar/recusar e o que liberar) e, depois,
// o painel da sessão: quem está conectado, há quanto tempo, permissões ao vivo, chat, arquivos
// e o botão de desconectar. É aqui que a tela é capturada e transmitida.
import { useCallback, useEffect, useRef, useState } from 'react'

import { GlassStyles } from '@/components/liquid-glass/glass-layer'
import { fenec, fmtId, OS_NAME, type Perms, type SessionInfo, type Source } from '../api'
import { Icon } from '../icons'
import { FoxLogo } from '../components/FoxLogo'
import { Mascot } from '../components/Mascot'
import { PermToggles } from '../components/PermToggles'
import { Chat, TransferList, type ChatMsg } from '../components/SessionPanels'
import { Button, ProgressBar, Segmented } from '../ui'
import { applyQuality, sendCtl, type Ctl, type Monitor } from '../rtc'
import { TransferHub, type Transfer } from '../transfers'
import { fmtDuration } from '../format'

const ASK_SECONDS = 60

export function Host({ sid }: { sid: string }) {
  const [info, setInfo] = useState<SessionInfo | null>(null)
  const [phase, setPhase] = useState<'ask' | 'live' | 'ended'>('ask')
  const [askPerms, setAskPerms] = useState<Perms>({ control: true, clipboard: true, files: true, audio: true })
  const [perms, setPermsState] = useState<Perms | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [warn, setWarn] = useState<string | null>(null)
  const [chat, setChat] = useState<ChatMsg[]>([])
  const [unread, setUnread] = useState(0)
  const [transfers, setTransfers] = useState<Transfer[]>([])
  const [tab, setTab] = useState<'perms' | 'chat' | 'files'>('perms')
  const [since, setSince] = useState(Date.now())
  const [now, setNow] = useState(Date.now())
  const [rtc, setRtc] = useState<RTCPeerConnectionState>('new')
  const [endWhy, setEndWhy] = useState('')

  const pc = useRef<RTCPeerConnection | null>(null)
  const ctl = useRef<RTCDataChannel | null>(null)
  const file = useRef<RTCDataChannel | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const videoSender = useRef<RTCRtpSender | null>(null)
  const audioTrack = useRef<MediaStreamTrack | null>(null)
  const sources = useRef<Source[]>([])
  const active = useRef(0)
  const permsRef = useRef<Perms | null>(null)
  const pendingIce = useRef<RTCIceCandidateInit[]>([])
  const started = useRef(false)
  const tabRef = useRef(tab)
  tabRef.current = tab
  const hub = useRef<TransferHub | null>(null)

  if (!hub.current)
    hub.current = new TransferHub(
      sid,
      () => ctl.current,
      () => file.current,
      setTransfers,
      () => !!permsRef.current?.files,
    )

  const setPerms = (p: Perms) => {
    permsRef.current = p
    setPermsState(p)
    if (audioTrack.current) audioTrack.current.enabled = p.audio
  }

  const monitors = (): Monitor[] =>
    sources.current.map((s, i) => ({ index: i, label: s.primary ? `Tela ${i + 1} (principal)` : `Tela ${i + 1}`, width: s.width, height: s.height, primary: s.primary }))

  const capture = async (src: Source, withAudio: boolean) => {
    const video = { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: src.id, maxWidth: src.width || 3840, maxHeight: src.height || 2160, maxFrameRate: 30 } }
    if (withAudio) {
      try {
        return await navigator.mediaDevices.getUserMedia({ audio: { mandatory: { chromeMediaSource: 'desktop' } }, video } as unknown as MediaStreamConstraints)
      } catch {
        // Sem som do sistema (macOS/Linux): só a imagem.
      }
    }
    return navigator.mediaDevices.getUserMedia({ audio: false, video } as unknown as MediaStreamConstraints)
  }

  const onCtl = useCallback(
    (msg: Ctl) => {
      const p = permsRef.current
      switch (msg.t) {
        case 'move':
        case 'down':
        case 'up':
        case 'wheel':
        case 'key':
        case 'combo':
        case 'release':
          if (p?.control) fenec.session.input(sid, msg)
          return
        case 'clip':
          if (p?.clipboard) fenec.session.setClipboard(sid, msg.text)
          return
        case 'chat':
          setChat((c) => [...c, { from: 'peer', text: String(msg.text).slice(0, 4000), at: Date.now() }])
          if (tabRef.current !== 'chat') setUnread((n) => n + 1)
          return
        case 'quality':
          applyQuality(videoSender.current, msg.q)
          return
        case 'monitor':
          switchMonitor(msg.index)
          return
        case 'fs':
          hub.current?.onCtl(msg)
          return
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sid],
  )

  const switchMonitor = async (index: number) => {
    const src = sources.current[index]
    if (!src || index === active.current || !videoSender.current) return
    try {
      const next = await capture(src, false)
      const track = next.getVideoTracks()[0]
      const old = videoSender.current.track
      await videoSender.current.replaceTrack(track)
      old?.stop()
      active.current = index
      await fenec.session.setDisplay(sid, src.displayId)
      sendCtl(ctl.current, { t: 'monitors', monitors: monitors(), active: index })
    } catch (err) {
      setWarn(`Não foi possível trocar de tela: ${(err as Error).message}`)
    }
  }

  const start = useCallback(
    async (inf: SessionInfo, p: Perms) => {
      if (started.current) return
      started.current = true
      setPhase('live')
      setSince(Date.now())
      const conn = new RTCPeerConnection({ iceServers: inf.iceServers })
      pc.current = conn
      const c = conn.createDataChannel('ctl', { ordered: true })
      const f = conn.createDataChannel('file', { ordered: true })
      f.binaryType = 'arraybuffer'
      ctl.current = c
      file.current = f
      c.onopen = () => sendCtl(c, { t: 'hello', name: inf.me.name, os: inf.me.os, monitors: monitors(), active: active.current, perms: permsRef.current! })
      c.onmessage = (e) => {
        try {
          onCtl(JSON.parse(e.data))
        } catch {}
      }
      f.onmessage = (e) => hub.current?.onBinary(e.data)
      conn.onicecandidate = (e) => e.candidate && fenec.session.signal(sid, { k: 'ice', c: e.candidate.toJSON() })
      conn.onconnectionstatechange = () => {
        setRtc(conn.connectionState)
        if (conn.connectionState === 'failed') setError('Não deu para abrir o caminho entre os computadores. Configure um servidor TURN em Ajustes › Rede se as redes forem muito fechadas.')
      }
      try {
        sources.current = await fenec.session.sources()
        if (!sources.current.length) throw new Error('Nenhuma tela encontrada')
        active.current = Math.max(0, sources.current.findIndex((s) => s.primary))
        const src = sources.current[active.current]
        const s = await capture(src, inf.platform === 'win32')
        stream.current = s
        const vt = s.getVideoTracks()[0]
        videoSender.current = conn.addTrack(vt, s)
        const at = s.getAudioTracks()[0]
        if (at) {
          at.enabled = p.audio
          audioTrack.current = at
          conn.addTrack(at, s)
        }
        await fenec.session.setDisplay(sid, src.displayId)
        const offer = await conn.createOffer()
        await conn.setLocalDescription(offer)
        fenec.session.signal(sid, { k: 'sdp', sdp: { type: conn.localDescription!.type, sdp: conn.localDescription!.sdp } })
      } catch (err) {
        const m = (err as Error).message || String(err)
        setError(inf.platform === 'darwin' ? `Não foi possível capturar a tela. Libere o Fenec Display em Ajustes do Sistema › Privacidade e Segurança › Gravação de Tela e reabra o app. (${m})` : `Não foi possível capturar a tela: ${m}`)
      }
      if (p.control) {
        const st = await fenec.session.inputStatus()
        if (st.error) setWarn(st.error)
        else if (!st.accessibility) setWarn('Para o mouse e o teclado funcionarem, libere o Fenec Display em Ajustes do Sistema › Privacidade e Segurança › Acessibilidade.')
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sid, onCtl],
  )

  useEffect(() => {
    let alive = true
    fenec.session.info(sid).then((inf) => {
      if (!alive || !inf) return
      setInfo(inf)
      document.documentElement.dataset.theme = inf.dark ? 'dark' : 'light'
      setAskPerms(inf.askPerms)
      if (inf.mode === 'connected' || inf.state === 'connected') {
        setPerms(inf.perms!)
        start(inf, inf.perms!)
      }
    })
    const off = fenec.session.onEvent(async (ev) => {
      if (ev.type === 'accepted') {
        setPerms(ev.perms)
        const inf = await fenec.session.info(sid)
        if (inf) start(inf, ev.perms)
      } else if (ev.type === 'signal') {
        const conn = pc.current
        if (!conn) return
        const d = ev.data as { k: string; sdp?: RTCSessionDescriptionInit; c?: RTCIceCandidateInit }
        if (d.k === 'sdp' && d.sdp) {
          await conn.setRemoteDescription(d.sdp)
          for (const c of pendingIce.current.splice(0)) conn.addIceCandidate(c).catch(() => {})
          applyQuality(videoSender.current, (await fenec.session.info(sid))?.quality ?? 'balanced')
        } else if (d.k === 'ice' && d.c) {
          if (conn.remoteDescription) conn.addIceCandidate(d.c).catch(() => {})
          else pendingIce.current.push(d.c)
        }
      } else if (ev.type === 'clipboard') {
        if (permsRef.current?.clipboard) sendCtl(ctl.current, { t: 'clip', text: ev.text })
      } else if (ev.type === 'ended') {
        setEndWhy(ev.why)
        setPhase('ended')
        cleanup()
      }
    })
    return () => {
      alive = false
      off()
      cleanup()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sid])

  const cleanup = () => {
    stream.current?.getTracks().forEach((t) => t.stop())
    videoSender.current?.track?.stop()
    pc.current?.close()
    pc.current = null
    hub.current?.dispose()
  }

  // Relógio da sessão e prazo do pedido.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const left = Math.max(0, ASK_SECONDS - Math.floor((now - since) / 1000))
  useEffect(() => {
    if (phase === 'ask' && info && left === 0) fenec.session.decide(sid, false)
  }, [left, phase, info, sid])

  if (!info) return <div className="h-screen bg-[var(--bg)]" />
  const peer = info.peerName || fmtId(info.peerId)

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--bg)]">
      <GlassStyles />
      <header className="drag flex h-11 shrink-0 items-center gap-2 pr-2 pl-4">
        <FoxLogo size={18} listening={phase === 'live'} />
        <span className="flex-1 text-[12.5px] font-semibold text-[var(--fg-2)]">Fenec Display</span>
        {phase === 'live' && (
          <span className="mr-1 inline-flex items-center gap-1.5 rounded-full bg-red-500/15 px-2.5 py-0.5 text-[11.5px] font-semibold text-red-500 tabular-nums">
            <span className="size-1.5 animate-pulse rounded-full bg-red-500" /> {fmtDuration((now - since) / 1000)}
          </span>
        )}
        <button type="button" aria-label="Minimizar" onClick={() => fenec.window.minimize()} className="no-drag grid size-7 place-items-center rounded-full text-[var(--fg-3)] hover:bg-[var(--fill)] hover:text-[var(--fg)]">
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
            <path d="M2 6h8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      {phase === 'ask' && (
        <div className="fade flex flex-1 flex-col px-6 pb-6 text-center">
          <div className="relative mx-auto mt-2 mb-4 grid place-items-center">
            <span className="ripple" />
            <span className="ripple ripple-2" />
            <Mascot size={92} mood="alert" />
          </div>
          <p className="text-[12.5px] font-medium text-[var(--accent-text)]">Pedido de acesso</p>
          <h1 className="mt-1 truncate text-[21px] font-semibold tracking-[-0.02em]">{peer}</h1>
          <p className="mt-0.5 text-[12.5px] text-[var(--fg-3)]">
            <span className="font-mono tabular-nums">{fmtId(info.peerId)}</span>
            {info.peerOs && ` · ${OS_NAME[info.peerOs] ?? info.peerOs}`}
          </p>
          <p className="mt-3 text-[13.5px] text-[var(--fg-2)]">quer ver e usar este computador.</p>

          <div className="mt-5 text-left">
            <div className="mb-2 text-[12px] font-medium text-[var(--fg-3)]">Permitir que use</div>
            <PermToggles value={askPerms} onChange={setAskPerms} />
          </div>

          <div className="mt-auto">
            <div className="mb-3 flex items-center gap-2 text-[11.5px] text-[var(--fg-3)]">
              <div className="flex-1">
                <ProgressBar value={(left / ASK_SECONDS) * 100} segments={20} />
              </div>
              <span className="w-8 text-right tabular-nums">{left}s</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button size="lg" onClick={() => fenec.session.decide(sid, false)}>
                Recusar
              </Button>
              <Button size="lg" kind="prominent" onClick={() => fenec.session.decide(sid, true, askPerms)}>
                Aceitar
              </Button>
            </div>
          </div>
        </div>
      )}

      {phase === 'live' && perms && (
        <div className="fade flex min-h-0 flex-1 flex-col px-4 pb-4">
          <div className="mb-3 flex items-center gap-3 rounded-2xl bg-[var(--surface)] p-3 shadow-[0_0_0_0.5px_var(--line)]">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <Icon name="user" size={19} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px] font-semibold">{peer}</div>
              <div className="text-[12px] text-[var(--fg-3)]">
                {rtc === 'connected' ? 'Está vendo esta tela' : rtc === 'failed' ? 'Conexão falhou' : 'Conectando…'} · <span className="font-mono tabular-nums">{fmtId(info.peerId)}</span>
              </div>
            </div>
          </div>

          {error && <Notice tone="error" text={error} />}
          {warn && (
            <Notice tone="warn" text={warn}>
              {info.platform === 'darwin' && warn.includes('Acessibilidade') && (
                <button type="button" className="mt-1 font-semibold underline" onClick={() => fenec.session.askAccessibility()}>
                  Abrir permissão
                </button>
              )}
            </Notice>
          )}

          <div className="mb-3">
            <Segmented<typeof tab>
              label="Painel"
              size="sm"
              value={tab}
              onChange={(t) => {
                setTab(t)
                if (t === 'chat') setUnread(0)
              }}
              options={[
                { value: 'perms', label: 'Permissões' },
                { value: 'chat', label: unread ? `Chat (${unread})` : 'Chat' },
                { value: 'files', label: 'Arquivos' },
              ]}
            />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {tab === 'perms' && (
              <div>
                <p className="mb-2.5 text-[12.5px] text-[var(--fg-3)]">Mude a qualquer momento: vale na hora.</p>
                <PermToggles value={perms} onChange={async (p) => setPerms((await fenec.session.setPerms(sid, p)) ?? p)} />
              </div>
            )}
            {tab === 'chat' && (
              <Chat
                compact
                peerName={peer}
                messages={chat}
                onSend={(text) => {
                  sendCtl(ctl.current, { t: 'chat', text, at: Date.now() })
                  setChat((c) => [...c, { from: 'me', text, at: Date.now() }])
                }}
              />
            )}
            {tab === 'files' &&
              (transfers.length ? (
                <TransferList items={transfers} onCancel={(tid) => hub.current?.cancel(tid)} />
              ) : (
                <p className="py-6 text-center text-[12.5px] text-[var(--fg-3)]">{perms.files ? 'Os arquivos enviados e recebidos aparecem aqui.' : 'Arquivos não estão liberados nesta sessão.'}</p>
              ))}
          </div>

          <button
            type="button"
            onClick={() => fenec.session.close(sid)}
            className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-red-500 text-[14px] font-semibold text-white transition hover:brightness-110 active:scale-[0.98]"
          >
            <Icon name="power" size={16} /> Desconectar
          </button>
        </div>
      )}

      {phase === 'ended' && (
        <div className="fade flex flex-1 flex-col items-center justify-center px-6 pb-10 text-center">
          <Mascot size={86} mood="idle" />
          <h1 className="mt-4 text-[18px] font-semibold">{endWhy === 'denied' || endWhy === 'timeout' ? 'Pedido recusado' : 'Sessão encerrada'}</h1>
          <p className="mt-1 text-[13px] text-[var(--fg-3)]">{endWhy === 'remote' ? `${peer} desconectou.` : 'Ninguém mais está vendo esta tela.'}</p>
        </div>
      )}
    </div>
  )
}

function Notice({ tone, text, children }: { tone: 'error' | 'warn'; text: string; children?: React.ReactNode }) {
  return (
    <div className={`mb-3 rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-snug ${tone === 'error' ? 'bg-red-500/12 text-red-600 dark:text-red-400' : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'}`}>
      {text}
      {children && <div>{children}</div>}
    </div>
  )
}
