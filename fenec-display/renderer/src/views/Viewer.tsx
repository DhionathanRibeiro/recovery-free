// Janela de quem acessa: a tela do outro computador, com barra de ferramentas de vidro.
//
// Antes de conectar: a raposa no deserto contando o que está acontecendo (procurando, esperando
// o aceite, pedindo a senha). Conectado: imagem, som, mouse, teclado, área de transferência,
// arquivos, chat, monitores, qualidade, captura de tela e gravação.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

import { GlassStyles } from '@/components/liquid-glass/glass-layer'
import { GlassButton } from '@/components/liquid-glass/glass-button'
import { GlassCard } from '@/components/liquid-glass/glass-card'
import { DENIED, fenec, fmtId, OS_NAME, type Listing, type Perms, type Quality, type SessionInfo, type ViewMode } from '../api'
import { Icon, type IconName } from '../icons'
import { FoxLogo } from '../components/FoxLogo'
import { Mascot, type Mood } from '../components/Mascot'
import { Chat, TransferList, type ChatMsg } from '../components/SessionPanels'
import { Desert } from './Home'
import { Button, IconButton } from '../ui'
import { ROUTE_LABEL, sendCtl, statsReader, type Ctl, type Monitor, type Stats } from '../rtc'
import { TransferHub, type Transfer } from '../transfers'
import { fmtBytes, fmtDate, fmtDuration } from '../format'

// Por cima da tela remota nada é de vidro: o vidro se redesenha a cada quadro do que está atrás,
// e atrás dele há um vídeo. Menus e avisos aqui são superfícies sólidas.
type ToastItem = { id: number; kind: 'info' | 'success' | 'error'; title: string; description?: string; action?: { label: string; onAction: () => void } }
type ToastOpts = { description?: string; action?: ToastItem['action'] }
let pushToast: (t: Omit<ToastItem, 'id'>) => void = () => {}
const toast = Object.assign((title: string, o: ToastOpts = {}) => pushToast({ kind: 'info', title, ...o }), {
  success: (title: string, o: ToastOpts = {}) => pushToast({ kind: 'success', title, ...o }),
  error: (title: string, o: ToastOpts = {}) => pushToast({ kind: 'error', title, ...o }),
})

type Phase = 'connecting' | 'waiting' | 'authenticating' | 'connected' | 'denied' | 'offline' | 'unreachable' | 'ended' | 'failed'

// Atalhos que o sistema daqui não deixa chegar pelo teclado (ou que é melhor mandar de propósito).
const COMBOS: { label: string; codes: string[]; os?: string[] }[] = [
  { label: 'Gerenciador de Tarefas (Ctrl + Shift + Esc)', codes: ['ControlLeft', 'ShiftLeft', 'Escape'], os: ['win32'] },
  { label: 'Tecla Windows', codes: ['MetaLeft'], os: ['win32', 'linux'] },
  { label: 'Alternar janelas (Alt + Tab)', codes: ['AltLeft', 'Tab'], os: ['win32', 'linux'] },
  { label: 'Mostrar a área de trabalho (Win + D)', codes: ['MetaLeft', 'KeyD'], os: ['win32'] },
  { label: 'Executar (Win + R)', codes: ['MetaLeft', 'KeyR'], os: ['win32'] },
  { label: 'Bloquear (Win + L)', codes: ['MetaLeft', 'KeyL'], os: ['win32'] },
  { label: 'Explorador de arquivos (Win + E)', codes: ['MetaLeft', 'KeyE'], os: ['win32'] },
  { label: 'Fechar janela (Alt + F4)', codes: ['AltLeft', 'F4'], os: ['win32', 'linux'] },
  { label: 'Print Screen', codes: ['PrintScreen'], os: ['win32', 'linux'] },
  { label: 'Spotlight (⌘ + Espaço)', codes: ['MetaLeft', 'Space'], os: ['darwin'] },
  { label: 'Alternar apps (⌘ + Tab)', codes: ['MetaLeft', 'Tab'], os: ['darwin'] },
  { label: 'Forçar encerrar (⌘ + ⌥ + Esc)', codes: ['MetaLeft', 'AltLeft', 'Escape'], os: ['darwin'] },
  { label: 'Bloquear tela (⌃ + ⌘ + Q)', codes: ['ControlLeft', 'MetaLeft', 'KeyQ'], os: ['darwin'] },
  { label: 'Fechar app (⌘ + Q)', codes: ['MetaLeft', 'KeyQ'], os: ['darwin'] },
]

export function Viewer({ sid: initialSid }: { sid: string }) {
  const [sid, setSid] = useState(initialSid)
  const [info, setInfo] = useState<SessionInfo | null>(null)
  const [phase, setPhase] = useState<Phase>('connecting')
  const [reason, setReason] = useState('')
  const [unattended, setUnattended] = useState(false)
  const [wrongPw, setWrongPw] = useState(false)
  const [peer, setPeer] = useState({ id: '', name: '', os: '' })
  const [perms, setPerms] = useState<Perms | null>(null)
  const [hasVideo, setHasVideo] = useState(false)
  const [monitors, setMonitors] = useState<Monitor[]>([])
  const [activeMonitor, setActiveMonitor] = useState(0)
  const [viewMode, setViewMode] = useState<ViewMode>('fit')
  const [quality, setQuality] = useState<Quality>('balanced')
  const [viewOnly, setViewOnly] = useState(false)
  const [syncClip, setSyncClip] = useState(true)
  const [muted, setMuted] = useState(false)
  const [stats, setStats] = useState<Stats | null>(null)
  const [panel, setPanel] = useState<'files' | 'chat' | null>(null)
  const [chat, setChat] = useState<ChatMsg[]>([])
  const [unread, setUnread] = useState(0)
  const [transfers, setTransfers] = useState<Transfer[]>([])
  const [recording, setRecording] = useState<{ since: number } | null>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [toolbar, setToolbar] = useState(true)
  const [dragging, setDragging] = useState(false)
  const [connectedAt, setConnectedAt] = useState(0)
  const [, tick] = useState(0)

  const sidRef = useRef(sid)
  sidRef.current = sid
  const pc = useRef<RTCPeerConnection | null>(null)
  const ctl = useRef<RTCDataChannel | null>(null)
  const file = useRef<RTCDataChannel | null>(null)
  const video = useRef<HTMLVideoElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const remoteStream = useRef<MediaStream | null>(null)
  const pendingIce = useRef<RTCIceCandidateInit[]>([])
  const iceServers = useRef<RTCIceServer[]>([])
  const pointer = useRef<{ x: number; y: number } | null>(null)
  const raf = useRef(0)
  const over = useRef(false)
  const recorder = useRef<{ rec: MediaRecorder; handle: number; chain: Promise<unknown> } | null>(null)
  const state = useRef({ viewOnly, viewMode, perms, panel, syncClip, phase, quality, swap: false })
  state.current = { ...state.current, viewOnly, viewMode, perms, panel, syncClip, phase, quality }
  const hub = useRef<TransferHub | null>(null)
  if (!hub.current)
    hub.current = new TransferHub(
      initialSid,
      () => ctl.current,
      () => file.current,
      setTransfers,
      () => false,
    )
  // A sessão pode recomeçar com outro id (tentar de novo): o hub acompanha.
  ;(hub.current as unknown as { sid: string }).sid = sid

  const send = (msg: Ctl) => sendCtl(ctl.current, msg)

  // ------------------------------------------------------------ conexão
  const closePeer = () => {
    try {
      recorder.current?.rec.stop()
    } catch {}
    pc.current?.close()
    pc.current = null
    ctl.current = null
    file.current = null
    pendingIce.current = []
    remoteStream.current = null
    setHasVideo(false)
    setStats(null)
  }

  const makePeer = () => {
    if (pc.current) return pc.current
    const conn = new RTCPeerConnection({ iceServers: iceServers.current })
    pc.current = conn
    conn.ontrack = (e) => {
      const s = e.streams[0] ?? new MediaStream([e.track])
      remoteStream.current = s
      if (video.current && video.current.srcObject !== s) {
        video.current.srcObject = s
        video.current.play().catch(() => {})
      }
    }
    conn.ondatachannel = (e) => {
      const dc = e.channel
      if (dc.label === 'ctl') {
        ctl.current = dc
        dc.onmessage = (m) => {
          try {
            onCtl(JSON.parse(m.data))
          } catch {}
        }
      } else if (dc.label === 'file') {
        dc.binaryType = 'arraybuffer'
        file.current = dc
        dc.onmessage = (m) => hub.current?.onBinary(m.data)
      }
    }
    conn.onicecandidate = (e) => e.candidate && fenec.session.signal(sidRef.current, { k: 'ice', c: e.candidate.toJSON() })
    conn.onconnectionstatechange = () => {
      if (conn.connectionState === 'failed') {
        setPhase('failed')
        setReason('Não deu para abrir o caminho entre os computadores. Se as redes forem muito fechadas, configure um servidor TURN em Ajustes › Rede.')
      }
    }
    return conn
  }

  const onCtl = (msg: Ctl) => {
    switch (msg.t) {
      case 'hello':
        setMonitors(msg.monitors)
        setActiveMonitor(msg.active)
        setPerms(msg.perms)
        send({ t: 'quality', q: state.current.quality })
        return
      case 'monitors':
        setMonitors(msg.monitors)
        setActiveMonitor(msg.active)
        return
      case 'clip':
        if (state.current.syncClip) fenec.session.setClipboard(sidRef.current, msg.text)
        return
      case 'chat':
        setChat((c) => [...c, { from: 'peer', text: String(msg.text).slice(0, 4000), at: Date.now() }])
        if (state.current.panel !== 'chat') {
          setUnread((n) => n + 1)
          toast('Nova mensagem', { description: String(msg.text).slice(0, 140), action: { label: 'Abrir', onAction: () => openPanel('chat') } })
        }
        return
      case 'fs':
        hub.current?.onCtl(msg)
        return
    }
  }

  useEffect(() => {
    let alive = true
    fenec.session.info(initialSid).then((inf) => {
      if (!alive || !inf) return
      setInfo(inf)
      document.documentElement.dataset.theme = inf.dark ? 'dark' : 'light'
      setPeer({ id: inf.peerId, name: inf.peerName, os: inf.peerOs ?? '' })
      setViewMode(inf.viewMode)
      setQuality(inf.quality)
      setMuted(!inf.audio)
      iceServers.current = inf.iceServers
      if (inf.challenge) setUnattended(inf.challenge.unattended)
    })
    const off = fenec.session.onEvent(async (ev) => {
      switch (ev.type) {
        case 'state':
          if (ev.peerName || ev.peerId) setPeer((p) => ({ id: ev.peerId || p.id, name: ev.peerName || p.name, os: ev.peerOs || p.os }))
          if (ev.unattended != null) setUnattended(ev.unattended)
          setPhase(ev.state as Phase)
          if (ev.reason) setReason(DENIED[ev.reason] ?? ev.reason)
          return
        case 'wrong-password':
          setWrongPw(true)
          setPhase('waiting')
          return
        case 'accepted':
          setPeer((p) => ({ id: ev.peerId || p.id, name: ev.peerName || p.name, os: ev.peerOs || p.os }))
          setPerms(ev.perms)
          if (ev.iceServers) iceServers.current = ev.iceServers
          setConnectedAt(Date.now())
          setPhase('connected')
          makePeer()
          return
        case 'perms':
          setPerms(ev.perms)
          toast('Permissões alteradas', { description: describePerms(ev.perms) })
          return
        case 'signal': {
          const conn = makePeer()
          const d = ev.data as { k: string; sdp?: RTCSessionDescriptionInit; c?: RTCIceCandidateInit }
          if (d.k === 'sdp' && d.sdp) {
            await conn.setRemoteDescription(d.sdp)
            for (const c of pendingIce.current.splice(0)) conn.addIceCandidate(c).catch(() => {})
            const answer = await conn.createAnswer()
            await conn.setLocalDescription(answer)
            fenec.session.signal(sidRef.current, { k: 'sdp', sdp: { type: conn.localDescription!.type, sdp: conn.localDescription!.sdp } })
          } else if (d.k === 'ice' && d.c) {
            if (conn.remoteDescription) conn.addIceCandidate(d.c).catch(() => {})
            else pendingIce.current.push(d.c)
          }
          return
        }
        case 'clipboard':
          if (state.current.syncClip && state.current.perms?.clipboard) send({ t: 'clip', text: ev.text })
          return
        case 'combo':
          if (!state.current.viewOnly && state.current.perms?.control) send({ t: 'combo', codes: ev.codes })
          return
        case 'ended':
          closePeer()
          setPhase((p) => (p === 'connected' ? 'ended' : p === 'connecting' || p === 'waiting' || p === 'authenticating' ? 'denied' : p))
          if (ev.why === 'remote') setReason('O outro lado encerrou a sessão.')
          return
      }
    })
    return () => {
      alive = false
      off()
      closePeer()
      hub.current?.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Estatísticas a cada segundo.
  useEffect(() => {
    if (phase !== 'connected') return
    let read: (() => Promise<Stats>) | null = null
    const t = setInterval(async () => {
      tick((n) => n + 1)
      if (!pc.current) return
      read ??= statsReader(pc.current)
      try {
        setStats(await read())
      } catch {}
    }, 1000)
    return () => clearInterval(t)
  }, [phase])

  useEffect(() => {
    if (video.current) video.current.muted = muted
  }, [muted, hasVideo])

  // O Alt+F4 só vai para o outro lado enquanto o controle está ativo.
  useEffect(() => {
    fenec.session.capture(sid, phase === 'connected' && !viewOnly && !!perms?.control)
  }, [sid, phase, viewOnly, perms])

  const swap = info ? info.platform === 'darwin' && peer.os && peer.os !== 'darwin' && info.swapCmdCtrl : false
  state.current.swap = !!swap

  // ------------------------------------------------------------ mouse e teclado
  const canControl = () => state.current.phase === 'connected' && !state.current.viewOnly && !!state.current.perms?.control

  /** Posição do ponteiro em 0..1 dentro da imagem (descontando as faixas do "ajustar"). */
  const norm = (clientX: number, clientY: number) => {
    const v = video.current
    if (!v || !v.videoWidth) return null
    const r = v.getBoundingClientRect()
    let x = clientX - r.left
    let y = clientY - r.top
    let w = r.width
    let h = r.height
    if (state.current.viewMode === 'fit') {
      const s = Math.min(r.width / v.videoWidth, r.height / v.videoHeight)
      w = v.videoWidth * s
      h = v.videoHeight * s
      x -= (r.width - w) / 2
      y -= (r.height - h) / 2
    }
    return { x: x / w, y: y / h, inside: x >= 0 && y >= 0 && x <= w && y <= h }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (!canControl()) return
    const p = norm(e.clientX, e.clientY)
    if (!p || !p.inside) return
    pointer.current = p
    if (!raf.current)
      raf.current = requestAnimationFrame(() => {
        raf.current = 0
        if (pointer.current) send({ t: 'move', x: pointer.current.x, y: pointer.current.y })
      })
  }
  const onPointerButton = (e: React.PointerEvent, down: boolean) => {
    if (!canControl()) return
    const p = norm(e.clientX, e.clientY)
    if (!p) return
    if (down) {
      if (!p.inside) return
      ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
      stage.current?.focus()
    }
    e.preventDefault()
    send({ t: down ? 'down' : 'up', x: Math.max(0, Math.min(1, p.x)), y: Math.max(0, Math.min(1, p.y)), b: e.button })
  }

  useEffect(() => {
    const el = stage.current
    if (!el) return
    const wheel = (e: WheelEvent) => {
      if (!canControl()) return
      e.preventDefault()
      const k = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1
      send({ t: 'wheel', dx: e.deltaX * k, dy: e.deltaY * k })
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasVideo, phase])

  useEffect(() => {
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
    const map = (code: string) => (state.current.swap ? ({ MetaLeft: 'ControlLeft', MetaRight: 'ControlRight', ControlLeft: 'MetaLeft', ControlRight: 'MetaRight' } as Record<string, string>)[code] ?? code : code)
    const key = (down: boolean) => (e: KeyboardEvent) => {
      if (!canControl() || typing(e.target) || !over.current) return
      if (!e.code) return
      e.preventDefault()
      e.stopPropagation()
      send({ t: 'key', code: map(e.code), down })
    }
    const kd = key(true)
    const ku = key(false)
    // Saiu da janela no meio de um Ctrl/Alt: solta tudo do outro lado.
    const blur = () => canControl() && send({ t: 'release' })
    window.addEventListener('keydown', kd, true)
    window.addEventListener('keyup', ku, true)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', kd, true)
      window.removeEventListener('keyup', ku, true)
      window.removeEventListener('blur', blur)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ------------------------------------------------------------ arrastar arquivos para a tela
  useEffect(() => {
    let depth = 0
    const enter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return
      e.preventDefault()
      if (++depth === 1) setDragging(true)
    }
    const leave = () => {
      if (--depth <= 0) {
        depth = 0
        setDragging(false)
      }
    }
    const overE = (e: DragEvent) => e.preventDefault()
    const drop = (e: DragEvent) => {
      e.preventDefault()
      depth = 0
      setDragging(false)
      const list = [...(e.dataTransfer?.files ?? [])]
      if (!list.length) return
      if (!state.current.perms?.files) return toast.error('Arquivos não liberados', { description: 'Peça para o outro lado liberar "Arquivos".' })
      openPanel('files')
      for (const f of list) {
        const p = fenec.session.pathOf(f)
        if (p) hub.current?.upload(p, remoteDir.current).catch((err) => toast.error('Falha ao enviar', { description: err.message }))
      }
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragover', overE)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('dragover', overE)
      window.removeEventListener('drop', drop)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Em tela cheia a barra some e volta quando o mouse chega no topo.
  useEffect(() => {
    if (!fullscreen) return setToolbar(true)
    let t = window.setTimeout(() => setToolbar(false), 2500)
    const move = (e: PointerEvent) => {
      if (e.clientY < 12) {
        setToolbar(true)
        clearTimeout(t)
        t = window.setTimeout(() => setToolbar(false), 3500)
      }
    }
    window.addEventListener('pointermove', move)
    return () => {
      clearTimeout(t)
      window.removeEventListener('pointermove', move)
    }
  }, [fullscreen])

  // ------------------------------------------------------------ ações
  const remoteDir = useRef<string | null>(null)
  const openPanel = (p: 'files' | 'chat') => {
    setPanel((cur) => (cur === p ? null : p))
    if (p === 'chat') setUnread(0)
  }

  const screenshot = async () => {
    const v = video.current
    if (!v || !v.videoWidth) return
    const c = document.createElement('canvas')
    c.width = v.videoWidth
    c.height = v.videoHeight
    c.getContext('2d')!.drawImage(v, 0, 0)
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'))
    if (!blob) return
    const { handle } = await fenec.session.recOpen(sid, `Captura ${stamp()}.png`)
    await fenec.session.recWrite(sid, handle, await blob.arrayBuffer())
    const path = await fenec.session.recClose(sid, handle)
    toast.success('Captura salva', { description: path, action: { label: 'Mostrar', onAction: () => fenec.reveal(path) } })
  }

  const toggleRecording = async () => {
    if (recorder.current) {
      recorder.current.rec.stop()
      return
    }
    const s = remoteStream.current
    if (!s) return
    const type = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t))
    const rec = new MediaRecorder(s, { mimeType: type, videoBitsPerSecond: 6_000_000 })
    const { handle } = await fenec.session.recOpen(sid, `Sessão ${peer.name || fmtId(peer.id)} ${stamp()}.webm`)
    const entry = { rec, handle, chain: Promise.resolve() as Promise<unknown> }
    recorder.current = entry
    rec.ondataavailable = (e) => {
      if (!e.data.size) return
      entry.chain = entry.chain.then(async () => fenec.session.recWrite(sidRef.current, handle, await e.data.arrayBuffer()))
    }
    rec.onstop = () => {
      recorder.current = null
      setRecording(null)
      entry.chain
        .then(() => fenec.session.recClose(sidRef.current, handle))
        .then((path) => toast.success('Gravação salva', { description: path, action: { label: 'Mostrar', onAction: () => fenec.reveal(path) } }))
        .catch(() => {})
    }
    rec.start(1000)
    setRecording({ since: Date.now() })
  }

  const disconnect = () => {
    if (recorder.current) recorder.current.rec.stop()
    fenec.session.close(sid)
    closePeer()
    setPhase('ended')
    setReason('')
  }

  const retry = async () => {
    setWrongPw(false)
    setReason('')
    setPhase('connecting')
    const r = await fenec.session.retry(sid)
    if (r?.sid) setSid(r.sid)
    else if (r?.error) {
      setPhase('unreachable')
      setReason(r.error)
    }
  }

  const peerLabel = peer.name || fmtId(peer.id) || 'outro computador'

  // ------------------------------------------------------------ tela
  if (phase !== 'connected')
    return (
      <Lobby
        phase={phase}
        reason={reason}
        peer={peer}
        unattended={unattended}
        wrongPw={wrongPw}
        platform={info?.platform ?? ''}
        onPassword={(pw, remember) => {
          setWrongPw(false)
          setPhase('authenticating')
          fenec.session.password(sid, pw, remember)
        }}
        onCancel={() => fenec.window.close()}
        onRetry={retry}
        onSave={() => fenec.session.saveContact(sid, peer.name).then(() => toast.success('Salvo nos contatos'))}
        duration={connectedAt ? Date.now() - connectedAt : 0}
      />
    )

  const can = perms?.control && !viewOnly
  const mac = info?.platform === 'darwin'

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-black text-[var(--fg)]">
      <GlassStyles />

      {/* Barra de ferramentas: é também a barra de título (arrasta a janela). */}
      <header
        className={`drag absolute inset-x-0 top-0 z-30 flex h-12 items-center gap-1.5 transition-transform duration-300 ${toolbar ? '' : '-translate-y-full'} ${mac ? (fullscreen ? 'pl-4' : 'pl-[86px]') : 'pl-3'} ${mac || fullscreen ? 'pr-3' : 'pr-[150px]'}`}
        style={{ background: 'linear-gradient(var(--bg) 60%, color-mix(in srgb, var(--bg) 85%, transparent))', boxShadow: '0 1px 0 var(--line)' }}
      >
        <FoxLogo size={20} listening={!!recording} />
        <div className="mr-1 min-w-0 leading-tight">
          <div className="truncate text-[12.5px] font-semibold">{peerLabel}</div>
          <div className="truncate text-[10.5px] text-[var(--fg-3)] tabular-nums">
            {fmtId(peer.id)} · {fmtDuration((Date.now() - connectedAt) / 1000)}
          </div>
        </div>
        <StatsPill stats={stats} />

        <div className="no-drag ml-auto flex items-center gap-1">
          <Tool icon={can ? 'mouse' : 'eye'} label={viewOnly ? 'Só visualizar (clique para controlar)' : perms?.control ? 'Controlando (clique para só visualizar)' : 'Controle não liberado pelo outro lado'} active={!viewOnly && !!perms?.control} disabled={!perms?.control} onClick={() => setViewOnly((v) => !v)} />

          <Menu icon="monitor" label="Exibição e qualidade">
            {(close) => (
              <>
                <MenuLabel>Tamanho</MenuLabel>
                {(
                  [
                    ['fit', 'Ajustar à janela'],
                    ['original', 'Tamanho original'],
                    ['stretch', 'Esticar'],
                  ] as [ViewMode, string][]
                ).map(([v, l]) => (
                  <MenuItem key={v} checked={viewMode === v} onClick={() => (setViewMode(v), close())}>
                    {l}
                  </MenuItem>
                ))}
                <MenuSep />
                <MenuLabel>Qualidade</MenuLabel>
                {(
                  [
                    ['quality', 'Melhor qualidade'],
                    ['balanced', 'Equilibrada'],
                    ['speed', 'Mais rápida'],
                  ] as [Quality, string][]
                ).map(([v, l]) => (
                  <MenuItem
                    key={v}
                    checked={quality === v}
                    onClick={() => {
                      setQuality(v)
                      send({ t: 'quality', q: v })
                      close()
                    }}
                  >
                    {l}
                  </MenuItem>
                ))}
                {monitors.length > 1 && (
                  <>
                    <MenuSep />
                    <MenuLabel>Monitor</MenuLabel>
                    {monitors.map((m) => (
                      <MenuItem key={m.index} checked={activeMonitor === m.index} onClick={() => (send({ t: 'monitor', index: m.index }), close())}>
                        {m.label} · {m.width}×{m.height}
                      </MenuItem>
                    ))}
                  </>
                )}
              </>
            )}
          </Menu>

          <Menu icon="keyboard" label="Enviar atalho de teclado" disabled={!can}>
            {(close) => (
              <>
                <MenuLabel>Enviar atalho</MenuLabel>
                {COMBOS.filter((c) => !c.os || !peer.os || c.os.includes(peer.os)).map((c) => (
                  <MenuItem key={c.label} onClick={() => (send({ t: 'combo', codes: c.codes }), close())}>
                    {c.label}
                  </MenuItem>
                ))}
              </>
            )}
          </Menu>

          <Tool icon="clipboard" label={syncClip ? 'Área de transferência sincronizada' : 'Área de transferência desligada'} active={syncClip && !!perms?.clipboard} disabled={!perms?.clipboard} onClick={() => setSyncClip((v) => !v)} />
          <Tool icon="volume" label={muted ? 'Som desligado' : 'Som ligado'} active={!muted} disabled={!perms?.audio} onClick={() => setMuted((m) => !m)} />
          <Sep />
          <Tool icon="folder" label="Arquivos" active={panel === 'files'} disabled={!perms?.files} onClick={() => openPanel('files')} />
          <Tool icon="message" label="Chat" active={panel === 'chat'} badge={unread} onClick={() => openPanel('chat')} />
          <Sep />
          <Tool icon="camera" label="Capturar a tela" onClick={screenshot} />
          <Tool icon={recording ? 'stop' : 'record'} label={recording ? 'Parar gravação' : 'Gravar a sessão'} active={!!recording} danger={!!recording} onClick={toggleRecording} />
          <Tool icon={fullscreen ? 'minimize' : 'maximize'} label={fullscreen ? 'Sair da tela cheia' : 'Tela cheia'} onClick={async () => setFullscreen(await fenec.window.fullscreen())} />
          <button
            type="button"
            onClick={disconnect}
            className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-full bg-red-500 px-3.5 text-[12.5px] font-semibold text-white transition hover:brightness-110 active:scale-[0.97]"
          >
            <Icon name="power" size={14} /> Desconectar
          </button>
        </div>
      </header>

      {recording && (
        <div className="pointer-events-none absolute top-14 left-1/2 z-20 -translate-x-1/2 rounded-full bg-red-500 px-3 py-1 text-[11.5px] font-semibold text-white tabular-nums shadow-lg">
          ● Gravando · {fmtDuration((Date.now() - recording.since) / 1000)}
        </div>
      )}

      <div className={`relative flex min-h-0 flex-1 ${toolbar ? 'pt-12' : ''}`}>
        {/* A tela remota */}
        <div
          ref={stage}
          tabIndex={0}
          onPointerEnter={() => (over.current = true)}
          onPointerLeave={() => (over.current = false)}
          onFocus={() => (over.current = true)}
          onPointerMove={onPointerMove}
          onPointerDown={(e) => onPointerButton(e, true)}
          onPointerUp={(e) => onPointerButton(e, false)}
          onContextMenu={(e) => e.preventDefault()}
          onAuxClick={(e) => e.preventDefault()}
          className={`relative min-w-0 flex-1 outline-none ${viewMode === 'original' ? 'overflow-auto' : 'overflow-hidden'}`}
        >
          <video
            ref={video}
            autoPlay
            playsInline
            onLoadedMetadata={() => setHasVideo(true)}
            onResize={() => tick((n) => n + 1)}
            className={viewMode === 'original' ? 'block max-w-none' : 'block size-full'}
            style={
              viewMode === 'original'
                ? { width: (video.current?.videoWidth ?? 0) / devicePixelRatio || undefined, height: (video.current?.videoHeight ?? 0) / devicePixelRatio || undefined }
                : { objectFit: viewMode === 'stretch' ? 'fill' : 'contain' }
            }
          />
          {!hasVideo && (
            <div className="absolute inset-0 grid place-items-center bg-[var(--bg)]">
              <div className="text-center">
                <div className="relative mx-auto mb-4 grid w-fit place-items-center">
                  <span className="ripple" />
                  <span className="ripple ripple-2" />
                  <Mascot size={84} mood="listening" />
                </div>
                <p className="text-[14px] font-medium">Recebendo a tela de {peerLabel}…</p>
              </div>
            </div>
          )}
        </div>

        {/* Painéis laterais */}
        {panel && (
          <aside className="fade relative z-10 flex w-[340px] shrink-0 flex-col border-l border-[var(--line)] bg-[var(--bg)]">
            <div className="flex h-11 shrink-0 items-center justify-between pr-2 pl-4">
              <h2 className="text-[13.5px] font-semibold">{panel === 'chat' ? 'Chat' : 'Arquivos'}</h2>
              <IconButton icon="x" label="Fechar painel" onClick={() => setPanel(null)} />
            </div>
            {panel === 'chat' ? (
              <Chat
                peerName={peerLabel}
                messages={chat}
                onSend={(text) => {
                  send({ t: 'chat', text, at: Date.now() })
                  setChat((c) => [...c, { from: 'me', text, at: Date.now() }])
                }}
              />
            ) : (
              <FilesPanel hub={hub.current!} transfers={transfers} onDir={(d) => (remoteDir.current = d)} peerLabel={peerLabel} />
            )}
          </aside>
        )}
      </div>

      <div
        className={`pointer-events-none fixed inset-3 z-50 grid place-items-center rounded-[28px] border-2 border-dashed border-fenec bg-[var(--bg)]/80 text-lg font-semibold text-[var(--accent-text)] backdrop-blur-md transition-opacity ${dragging ? 'opacity-100' : 'opacity-0'}`}
      >
        Solte para enviar a {peerLabel}
      </div>

      <Toasts />
    </div>
  )
}

function Toasts() {
  const [items, setItems] = useState<ToastItem[]>([])
  useEffect(() => {
    let next = 1
    pushToast = (t) => {
      const id = next++
      setItems((list) => [...list.slice(-3), { ...t, id }])
      setTimeout(() => setItems((list) => list.filter((x) => x.id !== id)), t.action ? 9000 : 5000)
    }
    return () => {
      pushToast = () => {}
    }
  }, [])
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[340px] flex-col gap-2">
      {items.map((t) => (
        <div key={t.id} className="rise pointer-events-auto flex items-start gap-3 rounded-2xl bg-[var(--surface)] p-3.5 shadow-[0_0_0_0.5px_var(--line),0_12px_40px_rgba(0,0,0,0.25)]">
          <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full ${t.kind === 'error' ? 'bg-red-500/15 text-red-500' : t.kind === 'success' ? 'bg-green-500/15 text-green-600' : 'bg-[var(--accent-soft)] text-[var(--accent-text)]'}`}>
            <Icon name={t.kind === 'error' ? 'alert' : t.kind === 'success' ? 'check' : 'message'} size={13} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold">{t.title}</div>
            {t.description && <div className="mt-0.5 line-clamp-3 text-[12px] break-words text-[var(--fg-3)]">{t.description}</div>}
          </div>
          {t.action && (
            <button type="button" onClick={() => (t.action!.onAction(), setItems((l) => l.filter((x) => x.id !== t.id)))} className="shrink-0 rounded-full bg-[var(--fill)] px-3 py-1 text-[12px] font-semibold hover:bg-[var(--fill-2)]">
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}

function Menu({ icon, label, disabled, children }: { icon: IconName; label: string; disabled?: boolean; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('keydown', key)
    }
  }, [open])
  return (
    <div ref={ref} className="relative">
      <Tool icon={icon} label={label} disabled={disabled} active={open} onClick={() => setOpen((o) => !o)} />
      {open && (
        <div role="menu" className="quick-in absolute top-10 right-0 z-40 max-h-[70vh] min-w-[240px] overflow-y-auto rounded-[20px] bg-[var(--surface)] p-1.5 text-[13px] shadow-[0_0_0_0.5px_var(--line),0_16px_50px_rgba(0,0,0,0.3)]">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}
const MenuLabel = ({ children }: { children: ReactNode }) => <div className="px-3 pt-2 pb-1 text-[11px] font-semibold text-[var(--fg-3)]">{children}</div>
const MenuSep = () => <div className="mx-2 my-1 h-px bg-[var(--line)]" />
function MenuItem({ children, onClick, checked }: { children: ReactNode; onClick: () => void; checked?: boolean }) {
  return (
    <button type="button" role="menuitem" onClick={onClick} className="flex h-9 w-full items-center gap-2 rounded-xl px-3 text-left font-medium whitespace-nowrap hover:bg-[var(--fill)]">
      <span className="grid w-4 shrink-0 place-items-center text-[var(--accent-text)]">{checked && <Icon name="check" size={14} />}</span>
      {children}
    </button>
  )
}

const stamp = () => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}`
}

function describePerms(p: Perms) {
  const on = [p.control && 'mouse e teclado', p.clipboard && 'área de transferência', p.files && 'arquivos', p.audio && 'som'].filter(Boolean)
  return on.length ? `Liberado: ${on.join(', ')}.` : 'Agora você só pode ver a tela.'
}

function Tool({ icon, label, onClick, active, disabled, danger, badge }: { icon: IconName; label: string; onClick: () => void; active?: boolean; disabled?: boolean; danger?: boolean; badge?: number }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`relative grid size-8 place-items-center rounded-full transition-colors outline-none focus-visible:ring-2 focus-visible:ring-fenec/60 disabled:opacity-35 ${
        danger ? 'bg-red-500 text-white' : active ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]' : 'text-[var(--fg-2)] hover:bg-[var(--fill)] hover:text-[var(--fg)]'
      }`}
    >
      <Icon name={icon} size={16} />
      {!!badge && <span className="absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-fenec px-1 text-[10px] font-bold text-white tabular-nums">{badge}</span>}
    </button>
  )
}

const Sep = () => <span className="mx-0.5 h-5 w-px bg-[var(--line)]" />

function StatsPill({ stats }: { stats: Stats | null }) {
  if (!stats) return null
  const good = stats.rtt == null || stats.rtt < 80
  return (
    <span
      className="no-drag hidden items-center gap-2 rounded-full bg-[var(--fill)] px-2.5 py-1 text-[11px] font-medium text-[var(--fg-2)] tabular-nums lg:inline-flex"
      title={`${stats.width}×${stats.height}${stats.kbps != null ? ` · ${(stats.kbps / 1000).toFixed(1).replace('.', ',')} Mbit/s` : ''}`}
    >
      <span className={`size-1.5 rounded-full ${good ? 'bg-green-500' : stats.rtt! < 200 ? 'bg-amber-500' : 'bg-red-500'}`} />
      {stats.route && <span>{ROUTE_LABEL[stats.route]}</span>}
      {stats.rtt != null && <span>{stats.rtt} ms</span>}
      {stats.fps != null && <span>{Math.round(stats.fps)} fps</span>}
    </span>
  )
}

// ------------------------------------------------------------ gerenciador de arquivos
function FilesPanel({ hub, transfers, onDir, peerLabel }: { hub: TransferHub; transfers: Transfer[]; onDir: (d: string | null) => void; peerLabel: string }) {
  const [listing, setListing] = useState<Listing | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const open = useCallback(
    async (path?: string | null) => {
      setLoading(true)
      try {
        const l = await hub.list(path)
        setListing(l)
        setError(null)
        onDir(l.path)
      } catch (err) {
        setError((err as Error).message)
      } finally {
        setLoading(false)
      }
    },
    [hub, onDir],
  )

  useEffect(() => {
    open(null)
  }, [open])

  const crumbs = listing ? listing.path.split(/[\\/]/).filter(Boolean) : []

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-1 px-3 pb-2">
        <IconButton icon="arrowUp" label="Pasta acima" onClick={() => listing?.parent && open(listing.parent)} />
        <IconButton icon="home" label="Pasta pessoal" onClick={() => open(listing?.home ?? null)} />
        <IconButton icon="refresh" label="Atualizar" onClick={() => open(listing?.path ?? null)} />
        <div className="ml-auto">
          <Button
            size="sm"
            icon="upload"
            onClick={async () => {
              const paths = await fenec.session.fsPick()
              for (const p of paths) hub.upload(p, listing?.path ?? null).catch((err) => toast.error('Falha ao enviar', { description: err.message }))
            }}
          >
            Enviar
          </Button>
        </div>
      </div>
      {listing && (
        <div className="flex flex-wrap items-center gap-1 px-4 pb-2 text-[11.5px] text-[var(--fg-3)]">
          {listing.roots.length > 1 &&
            listing.roots.map((r) => (
              <button key={r} type="button" onClick={() => open(r)} className="rounded-md bg-[var(--fill)] px-1.5 py-0.5 font-medium hover:text-[var(--fg)]">
                {r.replace(/\\$/, '')}
              </button>
            ))}
          <span className="truncate" title={listing.path}>
            {crumbs.slice(-3).join(' › ') || listing.path}
          </span>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-2">
        {error && <p className="px-2 py-4 text-[12.5px] text-red-500">{error}</p>}
        {loading && !listing && <div className="sk mx-2 my-2 h-8" />}
        {listing?.items.map((it) => (
          <div key={it.path} className="group flex items-center gap-2.5 rounded-xl px-2 py-1.5 hover:bg-[var(--fill)]" onDoubleClick={() => it.dir && open(it.path)}>
            <Icon name={it.dir ? 'folder' : 'file'} size={16} className={it.dir ? 'shrink-0 text-[var(--accent-text)]' : 'shrink-0 text-[var(--fg-3)]'} />
            <button type="button" onClick={() => it.dir && open(it.path)} className={`min-w-0 flex-1 text-left ${it.dir ? 'cursor-pointer' : 'cursor-default'}`}>
              <div className="truncate text-[12.5px]">{it.name}</div>
              <div className="text-[10.5px] text-[var(--fg-3)]">{it.dir ? fmtDate(it.mtime) : `${fmtBytes(it.size) || '0 B'} · ${fmtDate(it.mtime)}`}</div>
            </button>
            {!it.dir && (
              <span className="opacity-0 transition-opacity group-hover:opacity-100">
                <IconButton icon="download" label="Baixar" onClick={() => hub.download(it.path, it.name, it.size)} />
              </span>
            )}
          </div>
        ))}
        {listing && !listing.items.length && <p className="px-2 py-6 text-center text-[12.5px] text-[var(--fg-3)]">Pasta vazia.</p>}
      </div>
      {transfers.length > 0 && (
        <div className="max-h-[40%] shrink-0 overflow-y-auto border-t border-[var(--line)] px-2 py-2">
          <div className="mb-1 flex items-center justify-between px-2">
            <span className="text-[11.5px] font-medium text-[var(--fg-3)]">Transferências</span>
            <button type="button" className="text-[11.5px] text-[var(--fg-3)] hover:text-[var(--fg)]" onClick={() => hub.clearFinished()}>
              Limpar
            </button>
          </div>
          <TransferList items={transfers} onCancel={(tid) => hub.cancel(tid)} />
        </div>
      )}
      <p className="shrink-0 px-4 py-2 text-[11px] text-[var(--fg-3)]">Arraste arquivos para a janela para enviar a {peerLabel}. Os recebidos vão para a pasta definida em Ajustes.</p>
    </div>
  )
}

// ------------------------------------------------------------ antes de conectar
function Lobby({
  phase,
  reason,
  peer,
  unattended,
  wrongPw,
  platform,
  onPassword,
  onCancel,
  onRetry,
  onSave,
  duration,
}: {
  phase: Phase
  reason: string
  peer: { id: string; name: string; os: string }
  unattended: boolean
  wrongPw: boolean
  platform: string
  onPassword: (pw: string, remember: boolean) => void
  onCancel: () => void
  onRetry: () => void
  onSave: () => void
  duration: number
}) {
  const [pw, setPw] = useState('')
  const [remember, setRemember] = useState(true)
  const label = peer.name || (peer.id && peer.id !== 'host' ? fmtId(peer.id) : 'o outro computador')
  const content: Record<Phase, { mood: Mood; title: string; text: ReactNode }> = {
    connecting: { mood: 'listening', title: 'Procurando…', text: `Chamando ${label}.` },
    authenticating: { mood: 'listening', title: 'Conferindo a senha…', text: 'Só um instante.' },
    waiting: { mood: 'alert', title: `Esperando ${label} aceitar`, text: unattended ? 'Ou entre direto com a senha de acesso.' : 'A pessoa do outro lado precisa clicar em Aceitar.' },
    connected: { mood: 'happy', title: 'Conectado', text: '' },
    denied: { mood: 'idle', title: 'Acesso não liberado', text: reason || DENIED.rejected },
    offline: { mood: 'sleep', title: `${label} está desligado`, text: 'Ou o Fenec Display não está aberto nele. Confira o número e tente de novo.' },
    unreachable: { mood: 'idle', title: 'Não encontrei esse computador', text: reason || 'O servidor de sinalização não respondeu.' },
    ended: { mood: 'idle', title: 'Sessão encerrada', text: reason || (duration ? `Durou ${fmtDuration(duration / 1000)}.` : '') },
    failed: { mood: 'idle', title: 'A conexão caiu', text: reason },
  }
  const c = content[phase]
  const showPw = (phase === 'waiting' && unattended) || wrongPw
  const done = ['denied', 'offline', 'unreachable', 'ended', 'failed'].includes(phase)

  return (
    <section className="relative h-screen overflow-hidden bg-[var(--bg)]">
      <GlassStyles />
      <header className={`drag absolute inset-x-0 top-0 z-20 flex h-12 items-center gap-2.5 ${platform === 'darwin' ? 'pl-[92px]' : 'pl-5'}`}>
        <FoxLogo size={20} listening={!done} />
        <span className="text-[13px] font-semibold text-[var(--fg-2)]">Fenec Display</span>
      </header>
      <Desert />
      <div className="relative z-10 mx-auto flex h-full max-w-[560px] flex-col items-center px-8 pt-[13vh] text-center">
        <p className="mb-2 font-mono text-[13px] text-[var(--fg-3)] tabular-nums">
          {peer.id && peer.id !== 'host' ? fmtId(peer.id) : ''}
          {peer.os && ` · ${OS_NAME[peer.os] ?? peer.os}`}
        </p>
        <h1 key={c.title} className="speak mb-2 text-[clamp(24px,3.2vw,34px)] leading-tight font-semibold tracking-[-0.03em]">
          {c.title}
        </h1>
        <p key={String(c.text)} className="speak mb-6 text-[14.5px] text-[var(--fg-3)]">
          {c.text}
        </p>

        {showPw && (
          <form
            className="w-full max-w-[400px]"
            onSubmit={(e) => {
              e.preventDefault()
              if (pw) onPassword(pw, remember)
            }}
          >
            <GlassCard className="flex h-[54px] items-center gap-2 rounded-full pr-1.5 pl-5">
              <Icon name="key" size={17} className="shrink-0 text-[var(--fg-3)]" />
              <input
                type="password"
                autoFocus
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                placeholder="Senha de acesso"
                aria-label="Senha de acesso"
                className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[var(--fg-3)]"
              />
              <GlassButton type="submit" material="tinted" disabled={!pw} className="h-10 !px-4 bg-fenec text-white !text-[13.5px] !font-semibold dark:text-fenec-ink">
                Entrar
              </GlassButton>
            </GlassCard>
            {wrongPw && <p className="speak mt-2 text-[13px] font-medium text-red-500">Senha incorreta. Tente de novo.</p>}
            <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-[var(--fg-3)]">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="accent-[#ff8a3d]" />
              Lembrar a senha neste computador
            </label>
          </form>
        )}

        <div className="mt-6 flex gap-2">
          {done ? (
            <>
              <Button onClick={onCancel}>Fechar</Button>
              {phase === 'ended' && peer.id && peer.id !== 'host' && (
                <Button kind="plain" icon="star" onClick={onSave}>
                  Salvar contato
                </Button>
              )}
              <Button kind="prominent" icon="retry" onClick={onRetry}>
                {phase === 'ended' ? 'Conectar de novo' : 'Tentar de novo'}
              </Button>
            </>
          ) : (
            <Button onClick={onCancel}>Cancelar</Button>
          )}
        </div>

        <div className="relative mt-auto mb-[9vh]">
          {!done && phase !== 'waiting' && (
            <>
              <span className="ripple" />
              <span className="ripple ripple-2" />
            </>
          )}
          <Mascot size={150} mood={c.mood} className="fox-sit text-[var(--fg-3)]" />
        </div>
      </div>
    </section>
  )
}
