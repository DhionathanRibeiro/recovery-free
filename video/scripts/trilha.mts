// Trilha original do vídeo, sintetizada aqui mesmo (nada de música de terceiros), no mesmo espírito
// da trilha do Fenec Download: pads quentes, pulso leve, arpejo, "whoosh" nas trocas de cena,
// um "tic" de vidro em cada clique e sininhos quando algo dá certo. Os tempos vêm de src/roteiro.ts.
//   npm run trilha   →  public/trilha.wav
import fs from 'node:fs'
import { CAPITULOS, CURSOR, DURACAO, FINAL, INTRO, SININHOS, T } from '../src/roteiro.ts'

const SR = 44100
const DUR = DURACAO
const N = SR * DUR
const L = new Float32Array(N)
const R = new Float32Array(N)

let seed = 11
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12)
const env = (t: number, a: number, d: number) => (t < 0 ? 0 : t < a ? t / a : Math.exp(-(t - a) / d))
const add = (i: number, l: number, r = l) => {
  if (i >= 0 && i < N) {
    L[i] += l
    R[i] += r
  }
}

// Harmonia calma e esperançosa: Fá – Dó – Rém – Sib, um acorde a cada 2,4 s.
const CHORDS = [
  [53, 57, 60, 65],
  [48, 55, 60, 64],
  [50, 57, 62, 65],
  [46, 53, 58, 62],
]
const BAR = 2.4
const BEAT = BAR / 4 // 100 bpm
const fimMusica = DUR - 0.3
const volumeGeral = (t: number) => Math.min(1, t / 2) * (t > DUR - 3 ? Math.max(0, (DUR - t) / 3) : 1)

// Pads
for (let i = 0; i < N; i++) {
  const t = i / SR
  const c = CHORDS[Math.floor(t / BAR) % 4]
  const dentro = (t % BAR) / BAR
  const sopro = volumeGeral(t) * (0.72 + 0.28 * Math.sin(Math.PI * dentro))
  let l = 0
  let r = 0
  for (const m of c) {
    const f = hz(m)
    l += Math.sin(2 * Math.PI * f * 0.998 * t) + 0.28 * Math.sin(2 * Math.PI * f * 2 * t)
    r += Math.sin(2 * Math.PI * f * 1.002 * t) + 0.28 * Math.sin(2 * Math.PI * f * 2.003 * t)
  }
  L[i] += l * 0.026 * sopro
  R[i] += r * 0.026 * sopro
}

// Pulso (bumbo macio, chimbal e baixo) enquanto o app está na tela; some nos cartões de capítulo.
const pausas = CAPITULOS.filter((c) => 'cartao' in c && c.cartao).map((c) => [c.t - 0.5, c.t + 0.9])
const emPausa = (t: number) => pausas.some(([a, b]) => t > a && t < b)
for (let b = 0; b * BEAT < fimMusica; b++) {
  const t0 = b * BEAT
  if (t0 < T.regras || t0 > T.fim + 0.2 || emPausa(t0)) continue
  const leve = t0 < T.app ? 0.5 : 1
  const s0 = Math.floor(t0 * SR)
  for (let k = 0; k < SR * 0.35; k++) {
    const t = k / SR
    const f = 48 + 90 * Math.exp(-t * 30)
    add(s0 + k, Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 9) * (b % 2 ? 0.13 : 0.22) * leve)
  }
  const h0 = Math.floor((t0 + BEAT / 2) * SR)
  let prev = 0
  for (let k = 0; k < SR * 0.05; k++) {
    const n = rnd()
    const hp = n - prev
    prev = n
    add(h0 + k, hp * Math.exp(-(k / SR) * 70) * 0.028 * leve, hp * Math.exp(-(k / SR) * 70) * 0.036 * leve)
  }
  const raiz = CHORDS[Math.floor(t0 / BAR) % 4][0] - 12
  for (let k = 0; k < SR * BEAT * 0.9; k++) {
    const t = k / SR
    add(s0 + k, Math.sin(2 * Math.PI * hz(raiz) * t) * env(t, 0.01, 0.25) * 0.1 * leve)
  }
}

// Arpejo em colcheias durante o app.
for (let s = 0; s * (BEAT / 2) < fimMusica; s++) {
  const t0 = s * (BEAT / 2)
  if (t0 < T.app || t0 > T.fim || emPausa(t0)) continue
  const c = CHORDS[Math.floor(t0 / BAR) % 4]
  const m = c[[0, 2, 1, 3, 2, 1, 3, 2][s % 8]] + 12
  const s0 = Math.floor(t0 * SR)
  const pan = s % 2 ? 0.65 : 0.35
  for (let k = 0; k < SR * 0.4; k++) {
    const t = k / SR
    const v = (Math.sin(2 * Math.PI * hz(m) * t) + 0.25 * Math.sin(2 * Math.PI * hz(m) * 3 * t)) * env(t, 0.004, 0.12) * 0.05
    add(s0 + k, v * (1 - pan) * 2, v * pan * 2)
  }
}

// Brilho que sobe na abertura e impacto quando o logo assenta (abertura e encerramento).
for (let i = 0; i < SR * 1.2; i++) {
  const t = i / SR
  const f = 500 + 2600 * (t / 1.2) ** 2
  const v = Math.sin(2 * Math.PI * f * t + 3 * Math.sin(2 * Math.PI * 7 * t)) * 0.02 * (t / 1.2)
  add(i, v * (0.5 + 0.5 * Math.sin(t * 13)), v * (0.5 + 0.5 * Math.cos(t * 13)))
}
function impacto(at: number, ganho: number) {
  const s0 = Math.floor(at * SR)
  for (let k = 0; k < SR * 1.6; k++) {
    const t = k / SR
    const f = 42 + 70 * Math.exp(-t * 14)
    add(s0 + k, (Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 3.2) + rnd() * Math.exp(-t * 25) * 0.25) * ganho)
  }
}
impacto(INTRO.logo + 0.25, 0.4)
impacto(FINAL.logo + 0.25, 0.35)

// Whoosh nas trocas de cena.
const cortes = [T.regras, T.app, ...CAPITULOS.slice(1).map((c) => c.t), T.fim]
for (const corte of cortes) {
  const len = 0.5
  const s0 = Math.floor((corte - len) * SR)
  let lp = 0
  for (let k = 0; k < SR * (len + 0.25); k++) {
    const t = k / SR
    const a = Math.min(1, t / len)
    lp += (rnd() - lp) * (0.02 + 0.25 * a)
    const g = (t < len ? a * a : Math.exp(-(t - len) * 18)) * 0.13
    add(s0 + k, lp * g * (1 - a * 0.4), lp * g * (0.6 + a * 0.4))
  }
}

// Cliques: um "tic" de vidro curto.
for (const c of CURSOR) {
  if (!c.clique && !c.arrasta) continue
  const s0 = Math.floor(c.t * SR)
  for (let k = 0; k < SR * 0.12; k++) {
    const t = k / SR
    const v = (Math.sin(2 * Math.PI * 2100 * t) * 0.6 + Math.sin(2 * Math.PI * 3300 * t) * 0.3 + rnd() * 0.3) * Math.exp(-t * 60) * 0.11
    add(s0 + k, v)
  }
}

// Deu certo: dois sininhos.
for (const at of SININHOS) {
  for (const [dt, m] of [
    [0, 84],
    [0.12, 91],
  ]) {
    const s0 = Math.floor((at + dt) * SR)
    for (let k = 0; k < SR * 0.9; k++) {
      const t = k / SR
      add(s0 + k, (Math.sin(2 * Math.PI * hz(m) * t) + 0.3 * Math.sin(2 * Math.PI * hz(m) * 2.76 * t)) * env(t, 0.003, 0.3) * 0.08)
    }
  }
}

// Normaliza com folga e grava WAV 16 bits.
let pico = 0
for (let i = 0; i < N; i++) pico = Math.max(pico, Math.abs(L[i]), Math.abs(R[i]))
const ganho = 0.89 / pico
const buf = Buffer.alloc(44 + N * 4)
buf.write('RIFF', 0)
buf.writeUInt32LE(36 + N * 4, 4)
buf.write('WAVEfmt ', 8)
buf.writeUInt32LE(16, 16)
buf.writeUInt16LE(1, 20)
buf.writeUInt16LE(2, 22)
buf.writeUInt32LE(SR, 24)
buf.writeUInt32LE(SR * 4, 28)
buf.writeUInt16LE(4, 32)
buf.writeUInt16LE(16, 34)
buf.write('data', 36)
buf.writeUInt32LE(N * 4, 40)
const suave = (x: number) => Math.tanh(x * ganho * 1.1) / Math.tanh(1.1)
for (let i = 0; i < N; i++) {
  buf.writeInt16LE(Math.round(suave(L[i]) * 32767), 44 + i * 4)
  buf.writeInt16LE(Math.round(suave(R[i]) * 32767), 46 + i * 4)
}
const destino = process.argv[2] || 'public/trilha.wav'
fs.writeFileSync(destino, buf)
console.log('trilha gravada em', destino)
