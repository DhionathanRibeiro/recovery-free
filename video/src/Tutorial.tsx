// Vídeo de instrução do Fenec Recovery.
// Tudo é função do quadro atual (nada de Math.random ou relógio): renderizar duas vezes dá o mesmo vídeo.
import '@fontsource-variable/inter'
import React from 'react'
import { Desfoque } from './Desfoque'
import { AbsoluteFill, Audio, Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { FOX_VIEWBOX, MOVES, foxPath, type FoxPose } from '../../frontend/src/fox-rig'
import {
  ARRASTO, CAMERA, CAPITULOS, CONFETE, CURSOR, FINAL, FPS, INTRO, LEGENDAS, MARCAS, REGRAS, T, TELAS, TELA_A, TELA_L,
  caixa, ponto, type Ponto,
} from './roteiro'

const LARANJA = '#ff8a3d'
const FONTE = "'Inter Variable', Inter, system-ui, sans-serif"
const BARRA = 40 // barra de título da janela

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const suave = Easing.bezier(0.45, 0, 0.2, 1)
const entra = (t: number, de: number, dur = 0.5) => interpolate(t, [de, de + dur], [0, 1], { ...clamp, easing: Easing.bezier(0.16, 1, 0.3, 1) })
const sai = (t: number, de: number, dur = 0.35) => interpolate(t, [de, de + dur], [1, 0], { ...clamp, easing: Easing.in(Easing.cubic) })

function useT() {
  return useCurrentFrame() / FPS
}
function useVertical() {
  const { width, height } = useVideoConfig()
  return height > width
}
/** Mola a partir do instante `de` (s). */
function useMola(de: number, cfg: { damping?: number; stiffness?: number; mass?: number } = {}) {
  const frame = useCurrentFrame()
  return spring({ frame: frame - de * FPS, fps: FPS, config: { damping: 14, stiffness: 120, ...cfg } })
}

// ── Raposa (o mesmo esqueleto do app: as orelhas dobram de verdade) ──────────────
function Raposa({ tamanho, orelhas = [], escuta = false, estilo }: { tamanho: number; orelhas?: number[]; escuta?: boolean; estilo?: React.CSSProperties }) {
  const t = useT()
  let pose: FoxPose = { left: 0, right: 0 }
  for (const t0 of orelhas) {
    const dt = t - t0
    if (dt >= 0 && dt < MOVES.happy.duration) {
      const q = MOVES.happy.pose(dt)
      pose = { left: pose.left + q.left, right: pose.right + q.right }
    }
  }
  if (escuta) {
    const q = MOVES.listen.pose(t)
    pose = { left: pose.left + q.left * 0.6, right: pose.right + q.right * 0.6 }
  }
  const id = `g${tamanho}`
  return (
    <svg viewBox={FOX_VIEWBOX} width={tamanho} height={(tamanho * 734) / 705} style={{ overflow: 'visible', ...estilo }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="734" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFB36B" />
          <stop offset="1" stopColor="#FF7A2F" />
        </linearGradient>
      </defs>
      <path d={foxPath(pose)} fill={`url(#${id})`} fillRule="evenodd" />
    </svg>
  )
}

// ── Fundo: noite no deserto ─────────────────────────────────
function Fundo() {
  const t = useT()
  const { width, height } = useVideoConfig()
  const v = height > width
  const deriva = Math.sin(t * 0.25) * 30
  return (
    <AbsoluteFill style={{ background: 'radial-gradient(120% 90% at 50% 0%, #1d1712 0%, #121114 45%, #0b0b0d 100%)' }}>
      <div style={{ position: 'absolute', left: '50%', top: v ? '28%' : '18%', width: 1300, height: 1300, marginLeft: -650 + deriva, marginTop: -650, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,138,61,.16), rgba(255,138,61,0) 62%)' }} />
      <svg viewBox="0 0 1920 400" preserveAspectRatio="none" style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', height: v ? '22%' : '34%' }}>
        <path d={`M0 ${230 + Math.sin(t * 0.3) * 6} C 380 150, 700 300, 1060 210 S 1640 140, 1920 220 L1920 400 L0 400Z`} fill="#2a1d14" opacity={0.55} />
        <path d={`M0 300 C 420 240, 820 360, 1240 290 S 1760 250, 1920 300 L1920 400 L0 400Z`} fill="#3a2516" opacity={0.6} />
        <path d="M0 360 C 500 320, 1000 400, 1500 350 S 1800 340, 1920 360 L1920 400 L0 400Z" fill="#4a2e19" opacity={0.55} />
      </svg>
      {/* estrelas */}
      {Array.from({ length: 46 }, (_, i) => {
        const x = (i * 397) % 1000 / 10
        const y = ((i * 241) % 600) / 10
        const a = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.3 + i))
        return <div key={i} style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: 2, height: 2, borderRadius: 2, background: '#fff', opacity: a * 0.6 }} />
      })}
    </AbsoluteFill>
  )
}

// ── Abertura ───────────────────────────────────────────────
function Abertura() {
  const t = useT()
  const v = useVertical()
  const logo = useMola(INTRO.logo, { damping: 11, stiffness: 90 })
  const nome = entra(t, INTRO.nome, 0.7)
  const sub = entra(t, INTRO.sub, 0.7)
  const fora = interpolate(t, [T.regras - 0.45, T.regras], [0, 1], { ...clamp, easing: Easing.in(Easing.cubic) })
  if (t > T.regras + 0.1) return null
  const anel = (t - INTRO.logo) % 2.2
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 34, opacity: 1 - fora, transform: `scale(${1 + fora * 0.12})`, fontFamily: FONTE }}>
      <div style={{ position: 'relative', transform: `scale(${0.55 + 0.45 * logo})`, opacity: Math.min(1, logo * 1.4) }}>
        <div style={{ position: 'absolute', inset: -70, borderRadius: '50%', border: `2px solid ${LARANJA}`, opacity: Math.max(0, 0.5 - anel / 2.2) * (t > INTRO.logo ? 1 : 0), transform: `scale(${0.7 + anel * 0.35})` }} />
        <Raposa tamanho={v ? 300 : 250} orelhas={INTRO.orelhas} estilo={{ filter: 'drop-shadow(0 20px 60px rgba(255,122,47,.45))' }} />
      </div>
      <div style={{ textAlign: 'center', opacity: nome, transform: `translateY(${(1 - nome) * 30}px)` }}>
        <div style={{ fontSize: v ? 104 : 112, fontWeight: 800, letterSpacing: -3, color: '#fff', lineHeight: 1 }}>
          Fenec <span style={{ background: 'linear-gradient(90deg,#ffb36b,#ff7a2f)', WebkitBackgroundClip: 'text', color: 'transparent' }}>Recovery</span>
        </div>
      </div>
      <div style={{ opacity: sub, transform: `translateY(${(1 - sub) * 24}px)`, fontSize: v ? 40 : 40, color: 'rgba(255,255,255,.72)', fontWeight: 500, textAlign: 'center', maxWidth: v ? 880 : 1400, lineHeight: 1.3 }}>
        Tutorial: recupere fotos, vídeos e arquivos{v ? <br /> : ' '}<b style={{ color: '#fff' }}>de graça</b>, passo a passo
      </div>
    </AbsoluteFill>
  )
}

// ── Regras de ouro ─────────────────────────────────────────
const REGRAS_TXT = [
  { icone: '🛑', titulo: 'Pare de usar o cartão', texto: 'Cada foto nova pode ser gravada por cima das antigas.' },
  { icone: '🚫', titulo: 'Não formate', texto: 'Mesmo que o Windows peça. Clique em Cancelar.' },
  { icone: '💾', titulo: 'Salve em outro disco', texto: 'Nunca no mesmo cartão de onde os arquivos vieram.' },
]
function Regras() {
  const t = useT()
  const v = useVertical()
  if (t < T.regras - 0.1 || t > T.app + 0.1) return null
  const titulo = entra(t, REGRAS.titulo, 0.6)
  const fora = interpolate(t, [REGRAS.saida, T.app], [0, 1], { ...clamp, easing: Easing.in(Easing.cubic) })
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: v ? 56 : 64, fontFamily: FONTE, opacity: 1 - fora, transform: `translateY(${-fora * 60}px)` }}>
      <div style={{ textAlign: 'center', opacity: titulo, transform: `translateY(${(1 - titulo) * 30}px)` }}>
        <div style={{ fontSize: 30, fontWeight: 700, color: LARANJA, letterSpacing: 4, textTransform: 'uppercase' }}>Antes de começar</div>
        <div style={{ fontSize: v ? 80 : 84, fontWeight: 800, color: '#fff', letterSpacing: -2, marginTop: 10 }}>3 regras de ouro</div>
      </div>
      <div style={{ display: 'flex', flexDirection: v ? 'column' : 'row', gap: v ? 28 : 32 }}>
        {REGRAS_TXT.map((r, i) => (
          <CartaoRegra key={i} de={REGRAS.cartoes[i]} {...r} n={i + 1} vertical={v} />
        ))}
      </div>
    </AbsoluteFill>
  )
}
function CartaoRegra({ de, icone, titulo, texto, n, vertical }: { de: number; icone: string; titulo: string; texto: string; n: number; vertical: boolean }) {
  const m = useMola(de, { damping: 13, stiffness: 110 })
  return (
    <div style={{ width: vertical ? 860 : 500, padding: vertical ? '34px 40px' : '40px 40px 44px', borderRadius: 32, background: 'linear-gradient(180deg, rgba(255,255,255,.085), rgba(255,255,255,.03))', border: '1px solid rgba(255,255,255,.12)', boxShadow: '0 30px 80px rgba(0,0,0,.45)', opacity: m, transform: `translateY(${(1 - m) * 70}px) scale(${0.92 + 0.08 * m})`, display: 'flex', flexDirection: vertical ? 'row' : 'column', alignItems: vertical ? 'center' : 'flex-start', gap: vertical ? 30 : 20 }}>
      <div style={{ fontSize: 64, lineHeight: 1 }}>{icone}</div>
      <div>
        <div style={{ fontSize: 22, fontWeight: 700, color: LARANJA, marginBottom: 8 }}>{n}</div>
        <div style={{ fontSize: 40, fontWeight: 800, color: '#fff', letterSpacing: -0.8, lineHeight: 1.1 }}>{titulo}</div>
        <div style={{ fontSize: 26, color: 'rgba(255,255,255,.68)', marginTop: 12, lineHeight: 1.35 }}>{texto}</div>
      </div>
    </div>
  )
}

// ── O app em ação ──────────────────────────────────────────
function segmento<K extends { t: number }>(lista: K[], t: number): [K, K, number] {
  let i = 0
  while (i < lista.length - 1 && lista[i + 1].t <= t) i++
  const a = lista[i]
  const b = lista[Math.min(i + 1, lista.length - 1)]
  const p = b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 1
  return [a, b, p]
}

function camera(t: number): { zoom: number; foco: Ponto } {
  const [a, b, p] = segmento(CAMERA, t)
  const k = suave(p)
  const fa = ponto(a.foco)
  const fb = ponto(b.foco)
  return { zoom: Math.exp(Math.log(a.zoom) * (1 - k) + Math.log(b.zoom) * k), foco: [fa[0] + (fb[0] - fa[0]) * k, fa[1] + (fb[1] - fa[1]) * k] }
}

function cursor(t: number): { pos: Ponto; opacidade: number; prensa: number } {
  let i = 0
  while (i < CURSOR.length - 1 && CURSOR[i + 1].t <= t) i++
  const a = CURSOR[i]
  const b = CURSOR[Math.min(i + 1, CURSOR.length - 1)]
  const pa = ponto(a.alvo)
  const pb = ponto(b.alvo)
  const dur = Math.min(0.9, b.t - a.t)
  const k = b === a ? 1 : suave(interpolate(t, [b.t - dur, b.t], [0, 1], clamp))
  // leve arco, como uma mão de verdade
  const arco = Math.sin(Math.PI * k) * Math.min(60, Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) * 0.12)
  const pos: Ponto = [pa[0] + (pb[0] - pa[0]) * k, pa[1] + (pb[1] - pa[1]) * k - arco]
  let opacidade = interpolate(t, [T.app + 0.4, T.app + 0.8, T.fim - 0.5, T.fim - 0.1], [0, 1, 1, 0], clamp)
  if (a.some && b !== a) opacidade *= Math.max(interpolate(t, [a.t, a.t + 0.3], [1, 0], clamp), interpolate(t, [b.t - dur, b.t - dur + 0.3], [0, 1], clamp))
  let prensa = 0
  for (const c of CURSOR) if (c.clique) prensa = Math.max(prensa, interpolate(t, [c.t - 0.06, c.t, c.t + 0.16], [0, 1, 0], clamp))
  return { pos, opacidade, prensa }
}

function Seta({ escala, prensa }: { escala: number; prensa: number }) {
  return (
    <svg width={30 * escala} height={30 * escala} viewBox="0 0 30 30" style={{ overflow: 'visible', transform: `scale(${1 - prensa * 0.18})`, transformOrigin: '4px 3px', filter: 'drop-shadow(0 4px 8px rgba(0,0,0,.55))' }}>
      <path d="M4 3 L4 24 L9.4 18.8 L13.2 27.2 L17 25.5 L13.3 17.3 L20.6 17.3 Z" fill="#fff" stroke="#111" strokeWidth={1.6} strokeLinejoin="round" />
    </svg>
  )
}

function Janela() {
  const t = useT()
  const { width, height } = useVideoConfig()
  const v = height > width
  const entrada = useMola(T.app, { damping: 16, stiffness: 90 })
  if (t < T.app - 0.1 || t > T.fim + 0.8) return null

  // base: a janela inteira cabe na tela
  const base = v ? 1000 / TELA_L : 1500 / TELA_L
  const cam = camera(t)
  const zoom = v ? Math.max(1, cam.zoom * 1.5) : cam.zoom
  const S = base * zoom
  const foco: Ponto = [cam.foco[0], cam.foco[1] + BARRA]
  const cx = width / 2
  const cy = height / 2 + (v ? -40 : -20)
  const saida = interpolate(t, [T.fim, T.fim + 0.6], [0, 1], { ...clamp, easing: Easing.in(Easing.cubic) })
  // A câmera nunca mostra o "fora" da janela: ampliada, ela cobre o quadro todo; inteira, fica dentro dele.
  const limita = (pos: number, tamanho: number, palco: number) => Math.min(Math.max(pos, Math.min(0, palco - tamanho)), Math.max(0, palco - tamanho))
  const sx = limita(cx - S * foco[0], S * TELA_L, width)
  const sy = limita(cy - S * foco[1], S * (TELA_A + BARRA), height) + (1 - entrada) * 140

  // telas: a atual e a anterior, em fusão
  let i = 0
  while (i < TELAS.length - 1 && TELAS[i + 1].t <= t) i++
  const atual = TELAS[i]
  const anterior = TELAS[Math.max(0, i - 1)]
  const fusao = i === 0 ? 1 : interpolate(t, [atual.t, atual.t + 0.28], [0, 1], clamp)

  const c = cursor(t)
  const escalaCursor = 1 / Math.sqrt(zoom)

  return (
    <AbsoluteFill style={{ opacity: Math.min(1, entrada * 1.5) * (1 - saida) }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: TELA_L, height: TELA_A + BARRA, transformOrigin: '0 0', transform: `translate(${sx}px, ${sy}px) scale(${S * (1 - saida * 0.08)})`, borderRadius: 18, overflow: 'hidden', boxShadow: '0 50px 120px rgba(0,0,0,.6), 0 0 0 1px rgba(255,255,255,.10)', background: '#111113' }}>
        <div style={{ height: BARRA, display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px', background: '#1a1a1d', borderBottom: '1px solid rgba(255,255,255,.06)', fontFamily: FONTE }}>
          {['#ff5f57', '#febc2e', '#28c840'].map((cor) => <i key={cor} style={{ width: 12, height: 12, borderRadius: 6, background: cor, display: 'block' }} />)}
          <span style={{ flex: 1, textAlign: 'center', color: 'rgba(255,255,255,.5)', fontSize: 14, fontWeight: 600, marginRight: 52 }}>Fenec Recovery</span>
        </div>
        <div style={{ position: 'relative', width: TELA_L, height: TELA_A }}>
          {fusao < 1 && <Img src={staticFile(`telas/${anterior.tela}.png`)} style={{ position: 'absolute', inset: 0, width: TELA_L, height: TELA_A }} />}
          <Img src={staticFile(`telas/${atual.tela}.png`)} style={{ position: 'absolute', inset: 0, width: TELA_L, height: TELA_A, opacity: fusao }} />
          <Marcas t={t} ate={TELAS.find((x) => x.tela === 'resultados-marcados')!.t} />
          <Soltar t={t} />
          <Ondas t={t} />
          <Arquivo t={t} pos={c.pos} />
          <div style={{ position: 'absolute', left: c.pos[0] - 4 * escalaCursor, top: c.pos[1] - 3 * escalaCursor, opacity: c.opacidade }}>
            <Seta escala={escalaCursor} prensa={c.prensa} />
          </div>
        </div>
      </div>
    </AbsoluteFill>
  )
}

/** Anel que se espalha a cada clique. */
function Ondas({ t }: { t: number }) {
  return (
    <>
      {CURSOR.filter((c) => c.clique && t >= c.t && t < c.t + 0.6).map((c) => {
        const p = (t - c.t) / 0.6
        const [x, y] = ponto(c.alvo)
        const r = 10 + 46 * Easing.out(Easing.cubic)(p)
        return <div key={c.t} style={{ position: 'absolute', left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: '50%', border: `3px solid ${LARANJA}`, background: 'rgba(255,138,61,.18)', opacity: 1 - p }} />
      })}
    </>
  )
}

/** As caixinhas ficam laranja no instante do clique (a tela seguinte já vem marcada). */
function Marcas({ t, ate }: { t: number; ate: number }) {
  if (t >= ate + 0.3) return null
  return (
    <>
      {MARCAS.filter((m) => t >= m.t).map((m) => {
        const [x, y] = ponto(m.alvo)
        const k = spring({ frame: (t - m.t) * FPS, fps: FPS, config: { damping: 10, stiffness: 220 } })
        return (
          <div key={m.t} style={{ position: 'absolute', left: x - 11, top: y - 11, width: 22, height: 22, borderRadius: 11, background: LARANJA, display: 'grid', placeItems: 'center', transform: `scale(${k})`, boxShadow: '0 0 0 3px rgba(255,138,61,.3)' }}>
            <svg width="13" height="13" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="#1a0f07" strokeWidth="3.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </div>
        )
      })}
    </>
  )
}

/** A área de soltar acende quando o arquivo chega. */
function Soltar({ t }: { t: number }) {
  const a = interpolate(t, [ARRASTO.solta - 0.6, ARRASTO.solta - 0.2, ARRASTO.solta + 0.2, ARRASTO.solta + 0.5], [0, 1, 1, 0], clamp)
  if (!a) return null
  const [x, y, w, h] = caixa('reparar', 'soltar')
  return <div style={{ position: 'absolute', left: x, top: y, width: w, height: h, borderRadius: 28, background: 'rgba(255,138,61,.12)', boxShadow: `inset 0 0 0 3px ${LARANJA}, 0 0 60px rgba(255,138,61,.35)`, opacity: a }} />
}

/** O arquivo corrompido, arrastado para a janela. */
function Arquivo({ t, pos }: { t: number; pos: Ponto }) {
  const ap = interpolate(t, [ARRASTO.pega - 0.7, ARRASTO.pega - 0.3], [0, 1], clamp)
  const some = interpolate(t, [ARRASTO.solta, ARRASTO.solta + 0.3], [1, 0], clamp)
  if (!ap || !some) return null
  const solto = t < ARRASTO.pega
  const [x, y] = solto ? [1400, 870] : pos
  const inclina = solto ? 0 : interpolate(t, [ARRASTO.pega, ARRASTO.pega + 0.3], [0, -6], clamp)
  return (
    <div style={{ position: 'absolute', left: x + 6, top: y + 8, opacity: ap * some, transform: `rotate(${inclina}deg) scale(${0.7 + 0.3 * some})`, transformOrigin: '0 0', display: 'flex', alignItems: 'center', gap: 10, padding: '8px 14px 8px 8px', borderRadius: 14, background: 'rgba(30,30,34,.96)', border: '1px solid rgba(255,255,255,.16)', boxShadow: '0 18px 40px rgba(0,0,0,.5)', fontFamily: FONTE, whiteSpace: 'nowrap' }}>
      <div style={{ width: 44, height: 44, borderRadius: 8, overflow: 'hidden', background: 'linear-gradient(180deg,#f1a35d 0 46%, #6b6b72 46% 100%)', position: 'relative' }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 26, height: 4, background: 'repeating-linear-gradient(90deg,#d33 0 6px,#2bd 6px 12px,#ee2 12px 18px)' }} />
      </div>
      <div>
        <div style={{ color: '#fff', fontWeight: 700, fontSize: 15 }}>{ARRASTO.nome}</div>
        <div style={{ color: '#ff8a7a', fontWeight: 600, fontSize: 12 }}>não abre</div>
      </div>
    </div>
  )
}

// ── Selo do capítulo, cartões e legendas ───────────────────
function Selo() {
  const t = useT()
  const v = useVertical()
  if (t < T.app || t > T.fim + 0.3) return null
  let i = 0
  while (i < CAPITULOS.length - 1 && CAPITULOS[i + 1].t <= t) i++
  const c = CAPITULOS[i]
  const k = entra(t, c.t + (('cartao' in c && c.cartao) ? 0.9 : 0.15), 0.55)
  const fora = sai(t, T.fim - 0.4)
  return (
    <div style={{ position: 'absolute', left: v ? 0 : 56, right: v ? 0 : undefined, top: v ? 150 : 44, display: 'flex', justifyContent: v ? 'center' : 'flex-start', fontFamily: FONTE, opacity: k * fora }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '12px 26px 12px 12px', borderRadius: 999, background: 'rgba(22,22,26,.82)', border: '1px solid rgba(255,255,255,.12)', boxShadow: '0 16px 40px rgba(0,0,0,.45)', backdropFilter: 'blur(14px)', transform: `translateX(${(1 - k) * -40}px)` }}>
        <span style={{ padding: '8px 16px', borderRadius: 999, background: LARANJA, color: '#1a0f07', fontWeight: 800, fontSize: 22 }}>{c.selo}</span>
        <span style={{ color: '#fff', fontWeight: 700, fontSize: 28 }}>{c.titulo}</span>
      </div>
    </div>
  )
}

function CartaoCapitulo() {
  const t = useT()
  const v = useVertical()
  const c = CAPITULOS.find((x) => 'cartao' in x && x.cartao && t >= x.t - 0.45 && t < x.t + 1.2)
  if (!c) return null
  const a = interpolate(t, [c.t - 0.45, c.t - 0.15, c.t + 0.85, c.t + 1.2], [0, 1, 1, 0], clamp)
  const s = entra(t, c.t - 0.35, 0.6)
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 18, background: `rgba(10,10,12,${0.78 * a})`, backdropFilter: `blur(${18 * a}px)`, fontFamily: FONTE, opacity: Math.min(1, a * 1.2) }}>
      <div style={{ fontSize: 30, fontWeight: 800, color: LARANJA, letterSpacing: 5, textTransform: 'uppercase', transform: `translateY(${(1 - s) * 20}px)` }}>{c.selo}</div>
      <div style={{ fontSize: v ? 76 : 88, fontWeight: 800, color: '#fff', letterSpacing: -2.5, textAlign: 'center', maxWidth: v ? 900 : 1500, lineHeight: 1.05, transform: `translateY(${(1 - s) * 34}px)` }}>{c.titulo}</div>
    </AbsoluteFill>
  )
}

function Legenda() {
  const t = useT()
  const v = useVertical()
  const l = LEGENDAS.find((x) => t >= x.de - 0.05 && t < x.ate + 0.25)
  if (!l) return null
  const k = spring({ frame: (t - l.de) * FPS, fps: FPS, config: { damping: 15, stiffness: 160 } })
  const fora = sai(t, l.ate - 0.05, 0.25)
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: v ? 250 : 64, display: 'flex', justifyContent: 'center', fontFamily: FONTE, opacity: Math.min(1, k * 1.3) * fora }}>
      <div style={{ maxWidth: v ? 960 : 1500, padding: v ? '24px 36px' : '22px 40px', borderRadius: 26, background: 'rgba(17,17,19,.9)', border: '1.5px solid rgba(255,138,61,.55)', boxShadow: '0 24px 60px rgba(0,0,0,.55), 0 0 40px rgba(255,138,61,.15)', color: '#fff', fontSize: v ? 44 : 44, fontWeight: 700, letterSpacing: -0.6, textAlign: 'center', lineHeight: 1.25, transform: `translateY(${(1 - k) * 28}px) scale(${0.96 + 0.04 * k})` }}>
        {l.texto}
      </div>
    </div>
  )
}

// ── Confete ────────────────────────────────────────────────
function Confete() {
  const t = useT()
  const { width, height } = useVideoConfig()
  const cores = ['#ff8a3d', '#ffb36b', '#ffd28a', '#ffffff', '#ff6a2a', '#7ad3ff']
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {CONFETE.flatMap((t0) => {
        const dt = t - t0
        if (dt < 0 || dt > 3.2) return []
        return Array.from({ length: 140 }, (_, i) => {
          const r = (n: number) => { const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x) }
          const ang = -Math.PI / 2 + (r(1) - 0.5) * 2.2
          const vel = 900 + r(2) * 1100
          const x = width / 2 + (r(3) - 0.5) * 300 + Math.cos(ang) * vel * dt * 0.9
          const y = height * 0.62 + Math.sin(ang) * vel * dt + 1500 * dt * dt
          const rot = r(4) * 360 + dt * (300 + r(5) * 600)
          return <div key={`${t0}-${i}`} style={{ position: 'absolute', left: x, top: y, width: 10 + r(6) * 10, height: 6 + r(7) * 8, background: cores[i % cores.length], borderRadius: 2, transform: `rotate(${rot}deg) rotateX(${dt * 600 * r(8)}deg)`, opacity: Math.min(1, (3.2 - dt) * 1.5) }} />
        })
      })}
    </AbsoluteFill>
  )
}

// ── Encerramento ───────────────────────────────────────────
function Final() {
  const t = useT()
  const v = useVertical()
  const logo = useMola(FINAL.logo, { damping: 11, stiffness: 95 })
  if (t < FINAL.logo - 0.1) return null
  const nome = entra(t, FINAL.nome, 0.7)
  const link = entra(t, FINAL.link, 0.7)
  const apaga = interpolate(t, [66.3, 67], [0, 1], clamp)
  const selos = ['Grátis para sempre', 'Código aberto', '100% offline', 'Windows · macOS · Linux']
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: v ? 40 : 30, fontFamily: FONTE }}>
      <div style={{ transform: `scale(${0.5 + 0.5 * logo})`, opacity: Math.min(1, logo * 1.4) }}>
        <Raposa tamanho={v ? 280 : 210} orelhas={FINAL.orelhas} estilo={{ filter: 'drop-shadow(0 20px 60px rgba(255,122,47,.45))' }} />
      </div>
      <div style={{ fontSize: v ? 100 : 96, fontWeight: 800, letterSpacing: -3, color: '#fff', lineHeight: 1, opacity: nome, transform: `translateY(${(1 - nome) * 26}px)` }}>
        Fenec <span style={{ background: 'linear-gradient(90deg,#ffb36b,#ff7a2f)', WebkitBackgroundClip: 'text', color: 'transparent' }}>Recovery</span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 14, maxWidth: v ? 900 : 1400 }}>
        {selos.map((s, i) => {
          const k = entra(t, FINAL.selos + i * 0.14, 0.5)
          return <span key={s} style={{ padding: '12px 24px', borderRadius: 999, border: '1px solid rgba(255,255,255,.16)', background: 'rgba(255,255,255,.06)', color: 'rgba(255,255,255,.88)', fontSize: 28, fontWeight: 600, opacity: k, transform: `translateY(${(1 - k) * 20}px)` }}>{s}</span>
        })}
      </div>
      <div style={{ marginTop: 18, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, opacity: link, transform: `translateY(${(1 - link) * 24}px)` }}>
        <div style={{ padding: '20px 44px', borderRadius: 999, background: 'linear-gradient(180deg,#ffa25c,#ff7a2f)', color: '#1a0f07', fontWeight: 800, fontSize: 40, boxShadow: '0 20px 60px rgba(255,122,47,.45)' }}>⬇ Baixe grátis</div>
        <div style={{ color: 'rgba(255,255,255,.75)', fontSize: v ? 32 : 32, fontWeight: 600 }}>github.com/DhionathanRibeiro/recovery-free</div>
      </div>
      <AbsoluteFill style={{ background: '#000', opacity: apaga }} />
    </AbsoluteFill>
  )
}

/** desfoque: amostras do desfoque de movimento (0 desliga; útil para prévias rápidas). */
export const Tutorial: React.FC<{ desfoque?: number }> = ({ desfoque = 10 }) => {
  return (
    <AbsoluteFill style={{ background: '#0b0b0d' }}>
      <Desfoque amostras={desfoque}>
        <AbsoluteFill style={{ background: '#0b0b0d' }}>
          <Fundo />
          <Abertura />
          <Regras />
          <Janela />
          <Confete />
          <Selo />
          <Legenda />
          <CartaoCapitulo />
          <Final />
        </AbsoluteFill>
      </Desfoque>
      {/* fora do desfoque, senão o som tocaria uma vez por amostra */}
      <Audio src={staticFile('trilha.wav')} />
    </AbsoluteFill>
  )
}
