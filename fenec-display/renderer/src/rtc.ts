// Peças de WebRTC usadas pelas duas pontas da sessão.
//
// Canais de dados:
//   "ctl"   JSON, em ordem: mouse, teclado, área de transferência, chat, monitores, qualidade,
//           pedidos do gerenciador de arquivos
//   "file"  binário, em ordem: pedaços de arquivo, cada um com 4 bytes do id da transferência na
//           frente. Um pedaço vazio marca o fim do arquivo.
import type { Perms, Quality } from './api'

export const CHUNK = 64 * 1024
const HIGH_WATER = 4 * 1024 * 1024

export type Monitor = { index: number; label: string; width: number; height: number; primary: boolean }

export type Ctl =
  | { t: 'hello'; name: string; os: string; monitors: Monitor[]; active: number; perms: Perms }
  | { t: 'move' | 'down' | 'up'; x: number; y: number; b?: number }
  | { t: 'wheel'; dx: number; dy: number }
  | { t: 'key'; code: string; down: boolean }
  | { t: 'combo'; codes: string[] }
  | { t: 'release' }
  | { t: 'clip'; text: string }
  | { t: 'chat'; text: string; at: number }
  | { t: 'quality'; q: Quality }
  | { t: 'monitor'; index: number }
  | { t: 'monitors'; monitors: Monitor[]; active: number }
  | { t: 'fs'; op: 'list'; rid: number; path?: string | null }
  | { t: 'fs'; op: 'list-ok'; rid: number; listing: unknown }
  | { t: 'fs'; op: 'list-err'; rid: number; error: string }
  | { t: 'fs'; op: 'get'; tid: number; path: string }
  | { t: 'fs'; op: 'get-ok'; tid: number; size: number; name: string }
  | { t: 'fs'; op: 'put'; tid: number; name: string; size: number; dir?: string | null }
  | { t: 'fs'; op: 'put-ok'; tid: number }
  | { t: 'fs'; op: 'put-done'; tid: number; path: string }
  | { t: 'fs'; op: 'err'; tid: number; error: string }
  | { t: 'fs'; op: 'cancel'; tid: number }

export function sendCtl(dc: RTCDataChannel | null, msg: Ctl) {
  if (dc && dc.readyState === 'open') dc.send(JSON.stringify(msg))
}

/** Espera o canal esvaziar antes de mandar mais (não estoura a memória num arquivo grande). */
export function drain(dc: RTCDataChannel) {
  if (dc.bufferedAmount < HIGH_WATER) return Promise.resolve()
  return new Promise<void>((resolve, reject) => {
    dc.bufferedAmountLowThreshold = HIGH_WATER / 4
    const done = () => {
      dc.removeEventListener('bufferedamountlow', done)
      dc.removeEventListener('close', fail)
      resolve()
    }
    const fail = () => {
      dc.removeEventListener('bufferedamountlow', done)
      reject(new Error('Conexão encerrada'))
    }
    dc.addEventListener('bufferedamountlow', done)
    dc.addEventListener('close', fail, { once: true })
  })
}

export function packChunk(tid: number, data: Uint8Array) {
  const out = new Uint8Array(4 + data.byteLength)
  new DataView(out.buffer).setUint32(0, tid)
  out.set(data, 4)
  return out.buffer
}

export function unpackChunk(buf: ArrayBuffer) {
  return { tid: new DataView(buf).getUint32(0), data: new Uint8Array(buf, 4) }
}

export const QUALITY: Record<Quality, { bitrate: number; fps: number; scale: number; hint: string; pref: RTCDegradationPreference }> = {
  quality: { bitrate: 10_000_000, fps: 30, scale: 1, hint: 'detail', pref: 'maintain-resolution' },
  balanced: { bitrate: 4_000_000, fps: 30, scale: 1, hint: 'detail', pref: 'balanced' },
  speed: { bitrate: 1_500_000, fps: 24, scale: 1.5, hint: 'motion', pref: 'maintain-framerate' },
}

export async function applyQuality(sender: RTCRtpSender | null, q: Quality) {
  if (!sender || !sender.track) return
  const cfg = QUALITY[q]
  sender.track.contentHint = cfg.hint
  const params = sender.getParameters()
  if (!params.encodings || !params.encodings.length) params.encodings = [{}]
  params.encodings[0].maxBitrate = cfg.bitrate
  params.encodings[0].maxFramerate = cfg.fps
  params.encodings[0].scaleResolutionDownBy = cfg.scale
  ;(params as RTCRtpSendParameters & { degradationPreference?: RTCDegradationPreference }).degradationPreference = cfg.pref
  try {
    await sender.setParameters(params)
  } catch {
    // Alguns codificadores não aceitam todos os campos: fica com o padrão.
  }
}

export type Stats = { rtt: number | null; fps: number | null; kbps: number | null; route: 'lan' | 'direct' | 'relay' | null; width: number; height: number }

/** Lê as estatísticas da conexão (chamado uma vez por segundo pelo viewer). */
export function statsReader(pc: RTCPeerConnection) {
  let lastBytes = 0
  let lastAt = 0
  return async (): Promise<Stats> => {
    const report = await pc.getStats()
    let rtt: number | null = null
    let fps: number | null = null
    let kbps: number | null = null
    let width = 0
    let height = 0
    let pairLocal = ''
    let pairRemote = ''
    const candidates = new Map<string, { candidateType: string; address?: string }>()
    report.forEach((r) => {
      if (r.type === 'inbound-rtp' && r.kind === 'video') {
        fps = r.framesPerSecond ?? null
        width = r.frameWidth ?? 0
        height = r.frameHeight ?? 0
        const now = r.timestamp as number
        if (lastAt) kbps = Math.round(((r.bytesReceived - lastBytes) * 8) / (now - lastAt))
        lastBytes = r.bytesReceived
        lastAt = now
      }
      if (r.type === 'candidate-pair' && (r.nominated || r.selected) && r.state === 'succeeded') {
        rtt = r.currentRoundTripTime != null ? Math.round(r.currentRoundTripTime * 1000) : rtt
        pairLocal = r.localCandidateId
        pairRemote = r.remoteCandidateId
      }
      if (r.type === 'local-candidate' || r.type === 'remote-candidate') candidates.set(r.id, { candidateType: r.candidateType, address: r.address })
    })
    const l = candidates.get(pairLocal)
    const rc = candidates.get(pairRemote)
    const route = !l || !rc ? null : l.candidateType === 'relay' || rc.candidateType === 'relay' ? 'relay' : l.candidateType === 'host' && rc.candidateType === 'host' ? 'lan' : 'direct'
    return { rtt, fps, kbps, route, width, height }
  }
}

export const ROUTE_LABEL = { lan: 'Rede local', direct: 'Direto pela internet', relay: 'Via servidor TURN' } as const
