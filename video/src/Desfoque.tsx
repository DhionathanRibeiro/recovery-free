// Desfoque de movimento, como o de uma câmera de cinema: cada quadro é a média de vários
// instantes dentro do tempo em que o obturador fica aberto (180° = meio quadro).
//
// A média é feita com mistura comum: a cópia k entra com opacidade 1/(k+1) sobre as anteriores,
// o que dá exatamente a média de todas, desde que cada cópia seja opaca (por isso o fundo vai junto).
// Evita os artefatos de cor do "plus-lighter" em camadas transparentes.
import React from 'react'
import { AbsoluteFill, Freeze, useCurrentFrame } from 'remotion'

export const Desfoque: React.FC<{ amostras: number; obturador?: number; children: React.ReactNode }> = ({ amostras, obturador = 180, children }) => {
  const frame = useCurrentFrame()
  if (amostras <= 1) return <>{children}</>
  const aberto = obturador / 360
  return (
    <AbsoluteFill>
      {Array.from({ length: amostras }, (_, i) => {
        // instantes espalhados por igual, centrados no quadro (o rastro fica dos dois lados do movimento)
        const desvio = aberto * ((i + 0.5) / amostras - 0.5)
        return (
          <AbsoluteFill key={i} style={{ opacity: 1 / (i + 1) }}>
            <Freeze frame={Math.max(0, frame + desvio)}>{children}</Freeze>
          </AbsoluteFill>
        )
      })}
    </AbsoluteFill>
  )
}
