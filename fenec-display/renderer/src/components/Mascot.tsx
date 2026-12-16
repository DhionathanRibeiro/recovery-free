// A raposa do Fenec, viva: olha para o mouse, pisca, mexe as orelhas e muda de humor.
//
//   <Mascot size={150} mood="idle" />      idle · alert (atenta) · listening (farejando)
//   const m = useRef<MascotHandle>(null)              happy (contente) · sleep (dormindo)
//   m.current?.play('happy')               movimentos avulsos de fox-rig (twitch, perk, happy…)
//
// Tudo é desenhado mexendo direto nos atributos do SVG (sem re-render do React a cada quadro).
// Parado e sem o mouse se mexer, o laço de animação dorme.
import { forwardRef, useEffect, useId, useImperativeHandle, useRef } from 'react'

import { EYE_CENTERS, foxParts, MOVES, type FoxMove, type FoxPose } from '../fox-rig'

export type Mood = 'idle' | 'alert' | 'listening' | 'happy' | 'sleep'
export type MascotHandle = { play: (move: FoxMove) => void }

type Props = { size: number; mood?: Mood; className?: string; ink?: string }

const reduce = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const REST = foxParts({ left: 0, right: 0 })

export const Mascot = forwardRef<MascotHandle, Props>(function Mascot({ size, mood = 'idle', className, ink = '#1a0d04' }, ref) {
  const id = `m${useId().replace(/:/g, '')}`
  const svg = useRef<SVGSVGElement>(null)
  const body = useRef<SVGPathElement>(null)
  const group = useRef<SVGGElement>(null)
  const eyes = [useRef<SVGPathElement>(null), useRef<SVGPathElement>(null)]
  const zzz = useRef<SVGGElement>(null)
  const state = useRef({
    mood,
    moodAt: performance.now() / 1000,
    moves: [] as { move: FoxMove; at: number }[],
    look: [0, 0] as [number, number],
    target: [0, 0] as [number, number],
    lastMouse: 0,
    nextBlink: performance.now() / 1000 + 2,
    blinkAt: -10,
    raf: 0,
    lastKey: '',
  })

  const kick = () => {
    const s = state.current
    if (!s.raf) s.raf = requestAnimationFrame(frame)
  }

  const frame = (ms: number) => {
    const s = state.current
    s.raf = 0
    const t = ms / 1000
    const since = t - s.moodAt
    let pose: FoxPose = { left: 0, right: 0 }
    let open = 1
    let breathe = 0
    let busy = false

    // Humor de fundo.
    if (s.mood === 'sleep') {
      const droop = Math.min(1, since / 0.8)
      pose = { left: 15 * droop, right: 15 * droop }
      open = Math.max(0.06, 1 - since / 0.5)
      breathe = Math.sin(t * 2.4) * 0.018
      busy = true
    } else if (s.mood === 'alert') {
      const k = Math.min(1, since / 0.25)
      pose = { left: -8 * k, right: -8 * k }
    } else if (s.mood === 'listening') {
      const q = MOVES.listen.pose(since)
      const k = Math.min(1, since / 0.4)
      pose = { left: q.left * k - 3, right: q.right * k - 3 }
      busy = true
    }
    // Movimentos avulsos por cima.
    s.moves = s.moves.filter((m) => t - m.at < MOVES[m.move].duration)
    for (const m of s.moves) {
      const q = MOVES[m.move].pose(t - m.at)
      pose = { left: pose.left + q.left, right: pose.right + q.right }
    }
    if (s.moves.length) busy = true

    // Piscar de vez em quando (acordada).
    if (s.mood !== 'sleep') {
      if (t > s.nextBlink) {
        s.blinkAt = t
        s.nextBlink = t + 2.5 + Math.random() * 4
      }
      const b = (t - s.blinkAt) / 0.16
      if (b >= 0 && b < 1) {
        open = b < 0.5 ? 1 - b * 2 : (b - 0.5) * 2
        busy = true
      }
      if (t < s.nextBlink) busy = busy || t - s.blinkAt < 0.2
    }

    // Os olhos seguem o mouse, com suavidade.
    const target = s.mood === 'sleep' ? [0, 0] : s.target
    s.look[0] += (target[0] - s.look[0]) * 0.18
    s.look[1] += (target[1] - s.look[1]) * 0.18
    const moving = Math.abs(target[0] - s.look[0]) + Math.abs(target[1] - s.look[1]) > 0.2

    const key = `${pose.left.toFixed(1)}|${pose.right.toFixed(1)}`
    if (key !== s.lastKey && body.current) {
      s.lastKey = key
      body.current.setAttribute('d', key === '0.0|0.0' ? REST.body : foxParts(pose).body)
    }
    eyes.forEach((e, i) => {
      const [cx, cy] = EYE_CENTERS[i]
      e.current?.setAttribute('transform', `translate(${cx + s.look[0]} ${cy + s.look[1]}) scale(1 ${Math.max(0.07, open)}) translate(${-cx} ${-cy})`)
    })
    group.current?.setAttribute('transform', `translate(352 734) scale(${1 + breathe * 0.5} ${1 - breathe}) translate(-352 -734)`)
    if (zzz.current) zzz.current.style.opacity = s.mood === 'sleep' ? String(Math.min(1, since / 1.2)) : '0'

    // Continua enquanto houver algo se mexendo; senão dorme até o próximo evento.
    if (busy || moving || t - s.lastMouse < 1.2) s.raf = requestAnimationFrame(frame)
    else setTimeout(kick, Math.max(50, (s.nextBlink - t) * 1000))
  }

  useImperativeHandle(ref, () => ({
    play(move) {
      if (reduce()) return
      state.current.moves.push({ move, at: performance.now() / 1000 })
      kick()
    },
  }))

  useEffect(() => {
    const s = state.current
    if (s.mood !== mood) {
      s.mood = mood
      s.moodAt = performance.now() / 1000
    }
    kick()
  }, [mood])

  // Olhar para o mouse: só o vetor até o cursor, limitado ao tamanho do olho.
  useEffect(() => {
    if (reduce()) return
    const onMove = (e: PointerEvent) => {
      const el = svg.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const ex = r.left + r.width * 0.5
      const ey = r.top + r.height * 0.59
      const dx = e.clientX - ex
      const dy = e.clientY - ey
      const d = Math.hypot(dx, dy) || 1
      const reach = Math.min(1, d / 400)
      state.current.target = [(dx / d) * 16 * reach, (dy / d) * 11 * reach]
      state.current.lastMouse = performance.now() / 1000
      kick()
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [])

  useEffect(() => () => cancelAnimationFrame(state.current.raf), [])

  return (
    <svg ref={svg} viewBox="0 0 705 734" width={size} height={(size * 734) / 705} className={className} overflow="visible" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="734" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFB36B" />
          <stop offset="1" stopColor="#FF7A2F" />
        </linearGradient>
      </defs>
      <g ref={group}>
        <path ref={body} d={REST.body} fill={`url(#${id})`} fillRule="evenodd" />
        {REST.eyes.map((d, i) => (
          <path key={i} ref={eyes[i]} d={d} fill={ink} />
        ))}
        <path d={REST.nose} fill={ink} />
      </g>
      <g ref={zzz} style={{ opacity: 0, transition: 'opacity .6s' }} fill="currentColor" fontFamily="Inter" fontWeight="700">
        <text x="560" y="120" fontSize="80" className="zzz zzz-1">
          z
        </text>
        <text x="620" y="40" fontSize="110" className="zzz zzz-2">
          z
        </text>
      </g>
    </svg>
  )
})
