// O logo do Fenec com as orelhas animadas.
//
//   <FoxLogo size={56} />                         parado
//   <FoxLogo size={56} idle />                    de vez em quando mexe uma orelha sozinho
//   <FoxLogo size={56} listening />               balança as orelhas enquanto algo carrega
//   const fox = useRef<FoxLogoHandle>(null)
//   <FoxLogo ref={fox} />  …  fox.current?.play('happy')   movimentos: twitch, twitchLeft,
//                                                          twitchRight, perk, happy, listen
//
// O desenho é deformado ponto a ponto (fox-rig.ts) só enquanto se mexe; parado não gasta nada.
import { forwardRef, useEffect, useId, useImperativeHandle, useRef, type CSSProperties } from 'react'

import { FOX_PATH, FOX_VIEWBOX, foxPath, MOVES, type FoxMove, type FoxPose } from '../fox-rig'

export type FoxLogoHandle = { play: (move: FoxMove) => void }

type Props = {
  size?: number
  /** Mexe uma orelha sozinho de tempos em tempos (a cada 4 a 9 s). */
  idle?: boolean
  /** Balança as orelhas sem parar, como quem escuta. */
  listening?: boolean
  /** Uma cor só (a do texto) em vez do degradê laranja. */
  mono?: boolean
  className?: string
  style?: CSSProperties
  title?: string
}

const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

export const FoxLogo = forwardRef<FoxLogoHandle, Props>(function FoxLogo({ size = 56, idle = false, listening = false, mono = false, className, style, title }, ref) {
  const path = useRef<SVGPathElement>(null)
  const gradient = `fox-${useId().replace(/:/g, '')}`
  const playing = useRef<{ move: FoxMove; start: number }[]>([])
  const raf = useRef(0)
  const listen = useRef(listening)
  const listenStart = useRef(0)

  const frame = (now: number) => {
    const t = now / 1000
    let pose: FoxPose = { left: 0, right: 0 }
    playing.current = playing.current.filter((p) => t - p.start < MOVES[p.move].duration)
    for (const p of playing.current) {
      const q = MOVES[p.move].pose(t - p.start)
      pose = { left: pose.left + q.left, right: pose.right + q.right }
    }
    if (listen.current) {
      // Entra devagar no balanço, sem tranco.
      const k = Math.min(1, (t - listenStart.current) / 0.4)
      const q = MOVES.listen.pose(t - listenStart.current)
      pose = { left: pose.left + q.left * k, right: pose.right + q.right * k }
    }
    path.current?.setAttribute('d', foxPath(pose))
    if (playing.current.length || listen.current) raf.current = requestAnimationFrame(frame)
    else {
      raf.current = 0
      path.current?.setAttribute('d', FOX_PATH)
    }
  }
  const kick = () => {
    if (!raf.current) raf.current = requestAnimationFrame(frame)
  }

  const play = (move: FoxMove) => {
    if (reduceMotion()) return
    playing.current.push({ move, start: performance.now() / 1000 })
    kick()
  }
  useImperativeHandle(ref, () => ({ play }))

  useEffect(() => {
    listen.current = listening && !reduceMotion()
    if (listen.current) {
      listenStart.current = performance.now() / 1000
      kick()
    }
  }, [listening])

  useEffect(() => {
    if (!idle || reduceMotion()) return
    let timer = 0
    const next = () => {
      timer = window.setTimeout(
        () => {
          const r = Math.random()
          play(r < 0.4 ? 'twitchLeft' : r < 0.8 ? 'twitchRight' : 'twitch')
          next()
        },
        4000 + Math.random() * 5000,
      )
    }
    next()
    return () => clearTimeout(timer)
  }, [idle])

  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  return (
    <svg viewBox={FOX_VIEWBOX} width={size} height={(size * 734) / 705} className={className} style={style} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} overflow="visible">
      {title && <title>{title}</title>}
      {!mono && (
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="734" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FFB36B" />
            <stop offset="1" stopColor="#FF7A2F" />
          </linearGradient>
        </defs>
      )}
      <path ref={path} d={FOX_PATH} fill={mono ? 'currentColor' : `url(#${gradient})`} fillRule="evenodd" />
    </svg>
  )
})
