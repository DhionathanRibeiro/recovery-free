// Demonstração: o mesmo contrato da API real, com dados de exemplo. Usada no navegador
// (desenvolvimento e o site do projeto). Nada aqui lê ou grava em disco.
import type { Api, Category, Device, Diagnosis, FileItem, Preview, RfEvent, Status } from './api'

const DEVICES: Device[] = [
  { path: 'demo://sd', name: 'Cartão SD SanDisk', size: 31_914_983_424, kind: 'removable', fs: 'exFAT', mount: 'E:', parent: '' },
  { path: 'demo://usb', name: 'Pendrive Kingston', size: 15_518_924_800, kind: 'removable', fs: 'FAT32', mount: 'F:', parent: '' },
  { path: 'demo://hd', name: 'HD externo Seagate', size: 1_000_204_886_016, kind: 'disk', fs: 'NTFS', mount: 'G:', parent: '' },
  { path: 'demo://c', name: 'Disco local (C:)', size: 512_110_190_592, kind: 'volume', fs: 'NTFS', mount: 'C:', parent: '' },
]

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// gerador pseudoaleatório com semente: a demonstração é sempre a mesma
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

function buildFiles(): FileItem[] {
  const r = rng(7)
  const out: FileItem[] = []
  let id = 1
  const base = Date.UTC(2026, 5, 14) / 1000
  const add = (name: string, path: string, category: Category, size: number, status: Status, chance: FileItem['chance'] = 'boa', mtime: number | null = base + r() * 1.5e7) =>
    out.push({ id: id++, name, path, category, size: Math.round(size), status, source: status === 'carved' ? 'Assinatura' : 'exFAT', mtime: status === 'carved' ? null : mtime, chance, note: '' })
  for (let i = 0; i < 180; i++) {
    const del = r() < 0.7
    add(`IMG_${String(2140 + i).padStart(4, '0')}.JPG`, 'DCIM/100CANON', 'image', 2.4e6 + r() * 4e6, del ? 'deleted' : 'existing', del && r() < 0.15 ? 'média' : 'boa')
  }
  for (let i = 0; i < 40; i++) add(`IMG_${String(2140 + i * 3).padStart(4, '0')}.CR2`, 'DCIM/100CANON', 'raw', 2.2e7 + r() * 8e6, 'deleted')
  for (let i = 0; i < 26; i++) add(`MVI_${String(3301 + i).padStart(4, '0')}.MP4`, 'DCIM/100CANON', 'video', 6e7 + r() * 9e8, r() < 0.6 ? 'deleted' : 'existing', r() < 0.2 ? 'média' : 'boa')
  for (let i = 0; i < 60; i++) add(`WhatsApp Image 2026-0${1 + (i % 9)}-${String(10 + (i % 18)).padStart(2, '0')} at ${10 + (i % 12)}.${String(i % 60).padStart(2, '0')}.jpeg`, 'WhatsApp/Media', 'image', 1.2e5 + r() * 3e5, 'deleted')
  const docs = ['TCC versão final (2).docx', 'Contrato de aluguel assinado.pdf', 'Planilha de gastos 2026.xlsx', 'Currículo atualizado.pdf', 'Apresentação cliente.pptx', 'Receitas da vó.docx', 'Notas fiscais.zip', 'Declaração IR.pdf']
  docs.forEach((n) => add(n, 'Documentos', n.endsWith('.zip') ? 'archive' : 'document', 8e4 + r() * 4e6, 'deleted'))
  for (let i = 0; i < 14; i++) add(`Gravação ${i + 1}.m4a`, 'Áudios', 'audio', 4e5 + r() * 6e6, 'deleted')
  for (let i = 0; i < 120; i++) {
    const k = r()
    const [ext, cat]: [string, Category] = k < 0.7 ? ['jpg', 'image'] : k < 0.85 ? ['mp4', 'video'] : k < 0.93 ? ['pdf', 'document'] : ['mp3', 'audio']
    add(`${ext.toUpperCase()}_${String(i + 1).padStart(6, '0')}.${ext}`, '', cat, 3e5 + r() * (cat === 'video' ? 4e8 : 6e6), 'carved', r() < 0.25 ? 'média' : r() < 0.08 ? 'baixa' : 'boa')
  }
  // mistura, para a lista crescer como numa busca de verdade
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  // apagados e existentes saem antes (verificação rápida); os por assinatura, depois
  return [...out.filter((f) => f.status !== 'carved'), ...out.filter((f) => f.status === 'carved')]
}

// "Fotos" desenhadas na hora: céu, sol e montanhas, com cores do entardecer.
const PALETTES = [
  ['#ffb36b', '#ff7a5c', '#5b3a6e'],
  ['#8ed1fc', '#d6f0ff', '#3c6e47'],
  ['#ffd29b', '#ff8a3d', '#2d2a4a'],
  ['#a1c4fd', '#c2e9fb', '#536976'],
  ['#f6d365', '#fda085', '#6d4c41'],
  ['#84fab0', '#8fd3f4', '#2e7d6b'],
]
function photo(id: number, w = 320, h = 240): string {
  const r = rng(id * 97)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  const p = PALETTES[id % PALETTES.length]
  const sky = g.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, p[0])
  sky.addColorStop(1, p[1])
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  g.fillStyle = 'rgba(255,255,255,0.85)'
  g.beginPath()
  g.arc(w * (0.2 + r() * 0.6), h * (0.25 + r() * 0.2), 14 + r() * 22, 0, Math.PI * 2)
  g.fill()
  for (let layer = 0; layer < 3; layer++) {
    g.fillStyle = p[2]
    g.globalAlpha = 0.45 + layer * 0.25
    g.beginPath()
    g.moveTo(0, h)
    let x = 0
    let y = h * (0.55 + layer * 0.12)
    g.lineTo(0, y)
    while (x < w) {
      x += 20 + r() * 50
      y = h * (0.45 + layer * 0.13) + (r() - 0.5) * 60
      g.lineTo(x, y)
    }
    g.lineTo(w, h)
    g.fill()
  }
  g.globalAlpha = 1
  return c.toDataURL('image/jpeg', 0.8)
}

const REPAIR_SAMPLES: Diagnosis[] = [
  { path: 'C:/Users/voce/Fotos/IMG_2154.JPG', name: 'IMG_2154.JPG', size: 3_412_211, kind: 'jpeg', label: 'Foto JPEG', healthy: false, problems: ['A foto está cortada: falta o final (marcador FFD9)', 'A parte de baixo aparece cinza nos visualizadores'], needs_reference: false, supported: true },
  { path: 'C:/Users/voce/Vídeos/MVI_3307.MP4', name: 'MVI_3307.MP4', size: 412_998_112, kind: 'mp4', label: 'Vídeo MP4/MOV', healthy: false, problems: ['Gravação interrompida: o índice (moov) não existe', 'Os quadros de vídeo estão intactos e podem ser reaproveitados'], needs_reference: true, supported: true },
  { path: 'C:/Users/voce/Documentos/TCC versão final (2).docx', name: 'TCC versão final (2).docx', size: 1_204_331, kind: 'zip', label: 'Documento Office / ZIP', healthy: false, problems: ['O índice do pacote (diretório central) está faltando', 'document.xml está cortado no meio'], needs_reference: false, supported: true },
  { path: 'C:/Users/voce/Documentos/Contrato.pdf', name: 'Contrato.pdf', size: 288_110, kind: 'pdf', label: 'Documento PDF', healthy: false, problems: ['Tabela de referências (xref) inválida'], needs_reference: false, supported: true },
]

export function createMock(emit: (e: RfEvent) => void): Api {
  const all = buildFiles()
  const byId = new Map(all.map((f) => [f.id, f]))
  let cancelled = { scan: false, recover: false, image: false }
  const thumbs = new Map<number, string>()

  return {
    async info() {
      return { version: '1.1.0', platform: 'web', admin: true, can_elevate: false, demo: true }
    },
    async devices() {
      await sleep(500)
      return DEVICES
    },
    async pick_image() {
      return { path: 'demo://img', name: 'cartao-sd.img', size: 31_914_983_424, kind: 'image', fs: '', mount: '', parent: '' }
    },
    async start_scan(_path, deep, groups) {
      cancelled.scan = false
      const pool = all.filter((f) => (deep || f.status !== 'carved') && (!groups || groups.includes(f.category)))
      ;(async () => {
        const t0 = Date.now()
        emit({ type: 'scan:stage', text: 'Lendo a tabela de partições…' })
        await sleep(700)
        emit({ type: 'scan:stage', text: 'Verificação rápida no volume exFAT “CANON”…' })
        const quick = pool.filter((f) => f.status !== 'carved')
        for (let i = 0; i < quick.length && !cancelled.scan; i += 24) {
          emit({ type: 'scan:found', files: quick.slice(i, i + 24) })
          await sleep(120)
        }
        if (deep && !cancelled.scan) {
          emit({ type: 'scan:stage', text: 'Verificação profunda: procurando arquivos por assinatura em todo o cartão…' })
          const carved = pool.filter((f) => f.status === 'carved')
          const steps = 60
          for (let s = 1; s <= steps && !cancelled.scan; s++) {
            const a = Math.floor(((s - 1) / steps) * carved.length)
            const b = Math.floor((s / steps) * carved.length)
            if (b > a) emit({ type: 'scan:found', files: carved.slice(a, b) })
            emit({ type: 'scan:progress', frac: s / steps, text: `${((s / steps) * 100).toFixed(1)}%` })
            await sleep(140)
          }
        }
        emit({ type: 'scan:done', result: { cancelled: cancelled.scan, seconds: (Date.now() - t0) / 1000, bad_sectors: 0, volumes: ['exFAT “CANON”'], count: 0 } })
      })()
      return { ok: true }
    },
    async cancel(task) {
      cancelled = { ...cancelled, [task]: true }
    },
    async preview(id): Promise<Preview> {
      const f = byId.get(id)
      await sleep(120)
      if (!f) return { kind: 'none', reason: 'Arquivo não encontrado' }
      if (f.category === 'image' || f.category === 'raw') return { kind: 'image', src: photo(id, 800, 600) }
      if (f.category === 'video') return { kind: 'image', src: photo(id + 5, 800, 450) }
      if (f.category === 'document' && f.name.endsWith('.docx')) return { kind: 'text', text: 'Capítulo 1 — Introdução\n\nEste trabalho apresenta…\n\n(prévia do texto do documento)' }
      return { kind: 'none', reason: 'Prévia disponível para fotos, vídeos e textos. Recupere o arquivo para abri-lo.' }
    },
    async thumb(id) {
      const f = byId.get(id)
      if (!f || !['image', 'raw', 'video'].includes(f.category)) return null
      await sleep(40 + Math.random() * 120)
      if (!thumbs.has(id)) thumbs.set(id, photo(id))
      return thumbs.get(id)!
    },
    async pick_folder() {
      return 'C:\\Users\\voce\\Desktop\\Recuperados'
    },
    async same_device() {
      return false
    },
    async start_recover(ids, dest) {
      cancelled.recover = false
      ;(async () => {
        const files = ids.map((i) => byId.get(i)!).filter(Boolean)
        const total = files.reduce((a, f) => a + f.size, 0) || 1
        let done = 0
        let ok = 0
        for (const f of files) {
          if (cancelled.recover) break
          done += f.size
          ok++
          emit({ type: 'recover:progress', frac: done / total, text: `${ok}/${files.length} — ${f.name}` })
          await sleep(Math.min(120, 2600 / files.length))
        }
        emit({ type: 'recover:done', result: { ok, failed: 0, bytes: done, errors: [], dest, cancelled: cancelled.recover } })
      })()
      return { ok: true }
    },
    async open_path() {},
    async reveal() {},
    async pick_files() {
      return REPAIR_SAMPLES.map((d) => d.path)
    },
    async pick_reference() {
      return 'C:/Users/voce/Vídeos/MVI_3306.MP4'
    },
    async diagnose(paths) {
      await sleep(600)
      return paths.map((p) => REPAIR_SAMPLES.find((d) => d.path === p) ?? { path: p, name: p.split('/').pop()!, size: 0, kind: null, label: 'Tipo não suportado', healthy: false, problems: ['Este tipo ainda não pode ser reparado'], needs_reference: false, supported: false })
    },
    async start_repair(items) {
      ;(async () => {
        for (let i = 0; i < items.length; i++) {
          for (let k = 1; k <= 10; k++) {
            emit({ type: 'repair:progress', index: i, frac: k / 10 })
            await sleep(90)
          }
          const d = REPAIR_SAMPLES.find((x) => x.path === items[i].path)
          const needsRef = d?.needs_reference && !items[i].ref
          emit({
            type: 'repair:item',
            index: i,
            result: needsRef
              ? { ok: false, output: null, actions: ['Este vídeo precisa de um arquivo de referência gravado pelo mesmo aparelho'], extra_outputs: [] }
              : { ok: true, output: items[i].path.replace(/(\.\w+)$/, '_reparado$1'), actions: d?.kind === 'mp4' ? ['446 de 449 quadros de vídeo encontrados', 'Índice (moov) reconstruído a partir da referência'] : ['Estrutura reconstruída', 'Partes danificadas removidas'], extra_outputs: [] },
          })
        }
        emit({ type: 'repair:done' })
      })()
      return { ok: true }
    },
    async pick_image_dest(name) {
      return `D:\\Backups\\${name}`
    },
    async start_image(_src, dest) {
      cancelled.image = false
      ;(async () => {
        const total = 31_914_983_424
        for (let s = 1; s <= 80 && !cancelled.image; s++) {
          emit({ type: 'image:progress', frac: s / 80, text: '', speed: 8.7e7, eta: ((80 - s) / 80) * 360, bad: s > 50 ? 3 : 0 })
          await sleep(80)
        }
        const copied = cancelled.image ? total / 2 : total
        emit({ type: 'image:done', result: { copied, total, bad_sectors: 3, complete: !cancelled.image, dest } })
      })()
      return { ok: true }
    },
    async restart_admin() {},
    async open_url(url) {
      window.open(url, '_blank', 'noopener')
    },
  }
}
