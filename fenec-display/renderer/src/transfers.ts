// Transferência de arquivos pela sessão, nos dois sentidos, e o gerenciador de arquivos remoto.
// Quem acessa pede (listar, baixar, enviar); quem é acessado atende, se liberou "Arquivos".
import { fenec, type Listing } from './api'
import { CHUNK, drain, packChunk, sendCtl, unpackChunk, type Ctl } from './rtc'

export type Transfer = {
  tid: number
  name: string
  size: number
  done: number
  dir: 'up' | 'down'
  state: 'waiting' | 'running' | 'done' | 'error' | 'cancelled'
  path?: string
  error?: string
}

type Receiver = { handle: number; chain: Promise<unknown>; tid: number; ack: boolean }

export class TransferHub {
  transfers = new Map<number, Transfer>()
  private receivers = new Map<number, Receiver>()
  private cancelled = new Set<number>()
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>()
  private next = 1 + Math.floor(Math.random() * 1000) * 1000
  private rid = 1

  constructor(
    private sid: string,
    private ctl: () => RTCDataChannel | null,
    private file: () => RTCDataChannel | null,
    private onChange: (list: Transfer[]) => void,
    private allowed: () => boolean, // quem é acessado: "Arquivos" liberado?
  ) {}

  private emit() {
    this.onChange([...this.transfers.values()].reverse())
  }

  private set(tid: number, patch: Partial<Transfer>) {
    const t = this.transfers.get(tid)
    if (!t) return
    Object.assign(t, patch)
    this.emit()
  }

  // ------------------------------------------------------------ quem acessa
  list(path?: string | null): Promise<Listing> {
    const rid = this.rid++
    sendCtl(this.ctl(), { t: 'fs', op: 'list', rid, path: path ?? null })
    return new Promise((resolve, reject) => {
      this.pending.set(-rid, { resolve: resolve as (v: unknown) => void, reject })
      setTimeout(() => this.pending.get(-rid) && (this.pending.delete(-rid), reject(new Error('Sem resposta'))), 15000)
    })
  }

  /** Manda um arquivo daqui para uma pasta do outro computador (null = a pasta padrão de lá). */
  async upload(localPath: string, remoteDir: string | null) {
    const st = await fenec.session.fsStat(localPath)
    if (st.dir) throw new Error('Pastas ainda não podem ser enviadas: compacte antes.')
    const tid = this.next++
    this.transfers.set(tid, { tid, name: st.name, size: st.size, done: 0, dir: 'up', state: 'waiting' })
    this.emit()
    const ok = new Promise((resolve, reject) => this.pending.set(tid, { resolve, reject }))
    sendCtl(this.ctl(), { t: 'fs', op: 'put', tid, name: st.name, size: st.size, dir: remoteDir })
    try {
      await ok
      const { handle } = await fenec.session.fsOpenRead(this.sid, localPath)
      await this.pump(tid, handle)
    } catch (err) {
      this.set(tid, { state: 'error', error: (err as Error).message })
    }
  }

  /** Traz um arquivo do outro computador para a pasta de arquivos recebidos. */
  async download(remotePath: string, name: string, size: number) {
    const tid = this.next++
    this.transfers.set(tid, { tid, name, size, done: 0, dir: 'down', state: 'waiting' })
    this.emit()
    try {
      const { handle } = await fenec.session.fsOpenWrite(this.sid, null, name)
      this.receivers.set(tid, { handle, chain: Promise.resolve(), tid, ack: false })
      sendCtl(this.ctl(), { t: 'fs', op: 'get', tid, path: remotePath })
    } catch (err) {
      this.set(tid, { state: 'error', error: (err as Error).message })
    }
  }

  cancel(tid: number) {
    this.cancelled.add(tid)
    sendCtl(this.ctl(), { t: 'fs', op: 'cancel', tid })
    this.abortReceiver(tid)
    this.set(tid, { state: 'cancelled' })
  }

  clearFinished() {
    for (const [tid, t] of this.transfers) if (t.state !== 'running' && t.state !== 'waiting') this.transfers.delete(tid)
    this.emit()
  }

  // ------------------------------------------------------------ comum
  /** Lê o arquivo local em pedaços e manda pelo canal "file". */
  private async pump(tid: number, handle: number) {
    const dc = this.file()
    if (!dc) throw new Error('Canal de arquivos fechado')
    this.set(tid, { state: 'running' })
    let sent = 0
    let lastEmit = 0
    try {
      for (;;) {
        if (this.cancelled.has(tid)) return
        const data = await fenec.session.fsRead(this.sid, handle, CHUNK)
        if (!data.byteLength) break
        await drain(dc)
        dc.send(packChunk(tid, data))
        sent += data.byteLength
        const t = this.transfers.get(tid)
        if (t && performance.now() - lastEmit > 120) {
          lastEmit = performance.now()
          this.set(tid, { done: sent })
        } else if (t) t.done = sent
      }
      dc.send(packChunk(tid, new Uint8Array(0)))
      this.set(tid, { done: sent })
    } finally {
      fenec.session.fsClose(this.sid, handle, true).catch(() => {})
    }
  }

  private abortReceiver(tid: number) {
    const r = this.receivers.get(tid)
    if (!r) return
    this.receivers.delete(tid)
    r.chain.then(() => fenec.session.fsClose(this.sid, r.handle, false)).catch(() => {})
  }

  onBinary(buf: ArrayBuffer) {
    const { tid, data } = unpackChunk(buf)
    const r = this.receivers.get(tid)
    if (!r) return
    if (!data.byteLength) {
      this.receivers.delete(tid)
      r.chain = r.chain
        .then(() => fenec.session.fsClose(this.sid, r.handle, true))
        .then((path) => {
          const t = this.transfers.get(tid)
          if (t) this.set(tid, { state: 'done', path: path ?? undefined, done: t.size })
          // Recebido a pedido do outro lado (ele enviou): avisa que gravou.
          if (r.ack) sendCtl(this.ctl(), { t: 'fs', op: 'put-done', tid, path: path ?? '' })
        })
        .catch((err) => this.set(tid, { state: 'error', error: err.message }))
      return
    }
    const copy = data.slice()
    r.chain = r.chain.then(() => fenec.session.fsWrite(this.sid, r.handle, copy))
    const t = this.transfers.get(tid)
    if (t) {
      t.done += copy.byteLength
      if (t.state === 'waiting') t.state = 'running'
      if (!(t as Transfer & { _emit?: number })._emit || performance.now() - (t as Transfer & { _emit?: number })._emit! > 120) {
        ;(t as Transfer & { _emit?: number })._emit = performance.now()
        this.emit()
      }
    }
  }

  async onCtl(msg: Extract<Ctl, { t: 'fs' }>) {
    switch (msg.op) {
      // ---- pedidos que quem é acessado atende
      case 'list': {
        if (!this.allowed()) return sendCtl(this.ctl(), { t: 'fs', op: 'list-err', rid: msg.rid, error: 'Arquivos não liberados nesta sessão' })
        try {
          sendCtl(this.ctl(), { t: 'fs', op: 'list-ok', rid: msg.rid, listing: await fenec.session.fsList(this.sid, msg.path) })
        } catch (err) {
          sendCtl(this.ctl(), { t: 'fs', op: 'list-err', rid: msg.rid, error: friendly(err) })
        }
        return
      }
      case 'get': {
        if (!this.allowed()) return sendCtl(this.ctl(), { t: 'fs', op: 'err', tid: msg.tid, error: 'Arquivos não liberados nesta sessão' })
        try {
          const { handle, size, name } = await fenec.session.fsOpenRead(this.sid, msg.path)
          this.transfers.set(msg.tid, { tid: msg.tid, name, size, done: 0, dir: 'up', state: 'running' })
          sendCtl(this.ctl(), { t: 'fs', op: 'get-ok', tid: msg.tid, size, name })
          await this.pump(msg.tid, handle)
          this.set(msg.tid, { state: 'done' })
        } catch (err) {
          sendCtl(this.ctl(), { t: 'fs', op: 'err', tid: msg.tid, error: friendly(err) })
          this.set(msg.tid, { state: 'error', error: friendly(err) })
        }
        return
      }
      case 'put': {
        if (!this.allowed()) return sendCtl(this.ctl(), { t: 'fs', op: 'err', tid: msg.tid, error: 'Arquivos não liberados nesta sessão' })
        try {
          const { handle } = await fenec.session.fsOpenWrite(this.sid, msg.dir ?? null, msg.name)
          this.receivers.set(msg.tid, { handle, chain: Promise.resolve(), tid: msg.tid, ack: true })
          this.transfers.set(msg.tid, { tid: msg.tid, name: msg.name, size: msg.size, done: 0, dir: 'down', state: 'running' })
          this.emit()
          sendCtl(this.ctl(), { t: 'fs', op: 'put-ok', tid: msg.tid })
        } catch (err) {
          sendCtl(this.ctl(), { t: 'fs', op: 'err', tid: msg.tid, error: friendly(err) })
        }
        return
      }
      // ---- respostas que quem acessa recebe
      case 'list-ok':
        this.pending.get(-msg.rid)?.resolve(msg.listing)
        this.pending.delete(-msg.rid)
        return
      case 'list-err':
        this.pending.get(-msg.rid)?.reject(new Error(msg.error))
        this.pending.delete(-msg.rid)
        return
      case 'put-ok':
        this.pending.get(msg.tid)?.resolve(true)
        this.pending.delete(msg.tid)
        return
      case 'put-done':
        this.set(msg.tid, { state: 'done', path: msg.path })
        return
      case 'get-ok':
        this.set(msg.tid, { size: msg.size, state: 'running' })
        return
      case 'err':
        this.pending.get(msg.tid)?.reject(new Error(msg.error))
        this.pending.delete(msg.tid)
        this.abortReceiver(msg.tid)
        this.set(msg.tid, { state: 'error', error: msg.error })
        return
      case 'cancel':
        this.cancelled.add(msg.tid)
        this.abortReceiver(msg.tid)
        this.set(msg.tid, { state: 'cancelled' })
        return
    }
  }

  dispose() {
    for (const tid of [...this.receivers.keys()]) this.abortReceiver(tid)
    for (const p of this.pending.values()) p.reject(new Error('Sessão encerrada'))
    this.pending.clear()
    for (const t of this.transfers.values()) if (t.state === 'running' || t.state === 'waiting') t.state = 'error'
  }
}

const friendly = (err: unknown) => (err instanceof Error ? err.message : String(err)).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
