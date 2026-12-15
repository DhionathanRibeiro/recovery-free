// Ações do usuário e os eventos do motor, traduzidos em estado.
import { api, on, type Category, type Device } from './api'
import { fmtBytes, fmtDuration, plural } from './format'
import { ALL_GROUPS, get, resetScan, set, toast, type RepairItem } from './store'

// ---------------------------------------------------------------- dispositivos
export async function loadDevices() {
  set({ devices: null, devicesError: null })
  try {
    const devices = await api().devices()
    const sel = get().selected
    set({
      devices,
      // mantém a escolha se o dispositivo ainda existe; senão sugere o primeiro cartão removível
      selected: (sel && devices.find((d) => d.path === sel.path)) || (sel?.kind === 'image' ? sel : null) || devices.find((d) => d.kind === 'removable') || null,
    })
  } catch (e) {
    set({ devices: [], devicesError: String(e) })
  }
}

export async function openImageFile() {
  const d = await api().pick_image()
  if (d) set({ selected: d })
}

export function toggleGroup(g: Category) {
  const groups = get().groups
  const next = groups.includes(g) ? groups.filter((x) => x !== g) : [...groups, g]
  set({ groups: next })
}

// ---------------------------------------------------------------- verificação
export async function startScan() {
  const { selected, deep, groups } = get()
  if (!selected) return
  if (!groups.length) {
    toast({ tone: 'warn', title: 'Escolha pelo menos um tipo de arquivo' })
    return
  }
  resetScan()
  set((s) => ({ stage: 'scan', scan: { ...s.scan, running: true, startedAt: Date.now(), stageText: 'Preparando…' } }))
  const r = await api().start_scan(selected.path, deep, groups.length === ALL_GROUPS.length ? null : groups)
  if (!r.ok) {
    set((s) => ({ stage: 'pick', scan: { ...s.scan, running: false } }))
    toast({ tone: 'error', title: 'Não foi possível abrir o dispositivo', text: r.error }, 9000)
  }
}

export function stopScan() {
  set((s) => ({ scan: { ...s.scan, stopping: true, stageText: 'Parando e guardando o que já foi encontrado…' } }))
  api().cancel('scan')
}

export function newScan() {
  resetScan()
  set({ stage: 'pick' })
  loadDevices()
}

// ---------------------------------------------------------------- seleção
export function setChecked(ids: Iterable<number>, on: boolean) {
  const checked = new Set(get().checked)
  for (const id of ids) on ? checked.add(id) : checked.delete(id)
  set({ checked })
}

// ---------------------------------------------------------------- salvar
export function openSave() {
  set((s) => ({ save: { ...s.save, open: true, running: false, frac: 0, text: '', done: null } }))
}

export async function pickDest() {
  const d = await api().pick_folder()
  if (!d) return
  const same = await api().same_device(d)
  set((s) => ({ save: { ...s.save, dest: d, sameDevice: same } }))
}

export async function doSave() {
  const { save, checked } = get()
  if (!save.dest) return pickDest()
  set((s) => ({ save: { ...s.save, running: true, frac: 0, text: 'Começando…', done: null } }))
  const r = await api().start_recover([...checked], save.dest, save.keep)
  if (!r.ok) {
    set((s) => ({ save: { ...s.save, running: false } }))
    toast({ tone: 'error', title: 'Não foi possível salvar', text: r.error }, 9000)
  }
}

// ---------------------------------------------------------------- reparo
export async function addRepairFiles(paths: string[]) {
  const known = new Set(get().repair.items.map((i) => i.path))
  const fresh = paths.filter((p) => !known.has(p))
  if (!fresh.length) return
  const items: RepairItem[] = fresh.map((path) => ({ path, diag: null, ref: null, state: 'checking', frac: 0, result: null }))
  set((s) => ({ view: 'repair', repair: { ...s.repair, items: [...s.repair.items, ...items] } }))
  const diags = await api().diagnose(fresh)
  set((s) => ({
    repair: {
      ...s.repair,
      items: s.repair.items.map((it) => {
        const d = diags.find((x) => x.path === it.path)
        return d && it.state === 'checking' ? { ...it, diag: d, state: 'ready' } : it
      }),
    },
  }))
}

export async function pickRepairFiles() {
  const paths = await api().pick_files()
  if (paths.length) addRepairFiles(paths)
}

export async function pickReference(path: string) {
  const ref = await api().pick_reference()
  if (ref) updateRepair(path, { ref })
}

export function updateRepair(path: string, patch: Partial<RepairItem>) {
  set((s) => ({ repair: { ...s.repair, items: s.repair.items.map((i) => (i.path === path ? { ...i, ...patch } : i)) } }))
}

export function removeRepair(path: string) {
  set((s) => ({ repair: { ...s.repair, items: s.repair.items.filter((i) => i.path !== path) } }))
}

export function clearRepair() {
  set((s) => ({ repair: { ...s.repair, items: s.repair.items.filter((i) => i.state === 'working') } }))
}

export async function pickRepairOut() {
  const d = await api().pick_folder()
  if (d) set((s) => ({ repair: { ...s.repair, outDir: d } }))
}

/** Itens que vale reparar: suportados e ainda não reparados. */
export function repairable(items: RepairItem[]) {
  return items.filter((i) => i.diag?.supported && (i.state === 'ready' || i.state === 'failed'))
}

let repairBatch: string[] = []
export async function runRepair() {
  const { repair } = get()
  const todo = repairable(repair.items)
  if (!todo.length) return
  repairBatch = todo.map((i) => i.path)
  set((s) => ({
    repair: { ...s.repair, running: true, items: s.repair.items.map((i) => (repairBatch.includes(i.path) ? { ...i, state: 'working', frac: 0, result: null } : i)) },
  }))
  const r = await api().start_repair(
    todo.map((i) => ({ path: i.path, ref: i.ref })),
    repair.outDir,
  )
  if (!r.ok) {
    set((s) => ({ repair: { ...s.repair, running: false, items: s.repair.items.map((i) => (i.state === 'working' ? { ...i, state: 'ready' } : i)) } }))
    toast({ tone: 'error', title: 'Não foi possível reparar', text: r.error })
  }
}

// ---------------------------------------------------------------- imagem de disco
export async function pickImageDest() {
  const src = get().imaging.source
  const name = `${(src?.name || 'disco').replace(/[^\w\- ]+/g, '').trim() || 'disco'}.img`
  const d = await api().pick_image_dest(name)
  if (d) set((s) => ({ imaging: { ...s.imaging, dest: d } }))
}

export async function startImaging() {
  const { source, dest } = get().imaging
  if (!source || !dest) return
  set((s) => ({ imaging: { ...s.imaging, running: true, frac: 0, text: 'Começando…', done: null, bad: 0 } }))
  const r = await api().start_image(source.path, dest)
  if (!r.ok) {
    set((s) => ({ imaging: { ...s.imaging, running: false } }))
    toast({ tone: 'error', title: 'Não foi possível criar a imagem', text: r.error }, 9000)
  }
}

/** Depois de criar a imagem: recuperar a partir dela (o jeito mais seguro). */
export function scanFromImage(path: string, size: number) {
  const dev: Device = { path, name: path.split(/[\\/]/).pop() || path, size, kind: 'image', fs: '', mount: '', parent: '' }
  resetScan()
  set({ view: 'recover', stage: 'pick', selected: dev })
}

// ---------------------------------------------------------------- eventos do motor
let foxCelebrate: () => void = () => {}
export function onCelebrate(fn: () => void) {
  foxCelebrate = fn
}

export function wireEvents() {
  return on((e) => {
    switch (e.type) {
      case 'scan:stage':
        if (!get().scan.stopping) set((s) => ({ scan: { ...s.scan, stageText: e.text } }))
        break
      case 'scan:progress':
        set((s) => ({ scan: { ...s.scan, frac: e.frac > 0 ? e.frac : s.scan.frac, text: e.text } }))
        break
      case 'scan:found': {
        const s = get()
        const counts = { ...s.scan.counts }
        for (const f of e.files) {
          s.files.push(f)
          counts[f.category] = (counts[f.category] || 0) + 1
        }
        const recent = [...e.files.slice(-6).reverse(), ...s.scan.recent].slice(0, 6)
        set({ scan: { ...s.scan, counts, recent }, filesVersion: s.filesVersion + 1 })
        break
      }
      case 'scan:done': {
        const r = e.result
        const s = get()
        set({ scan: { ...s.scan, running: false, stopping: false, done: r, frac: r.cancelled ? s.scan.frac : 1 } })
        if (r.error) {
          toast({ tone: 'error', title: 'A verificação falhou', text: r.error }, 10000)
          set({ stage: s.files.length ? 'results' : 'pick' })
          return
        }
        set({ stage: 'results' })
        foxCelebrate()
        toast({
          tone: s.files.length ? 'ok' : 'info',
          title: s.files.length ? `${plural(s.files.length, 'arquivo encontrado', 'arquivos encontrados')}` : 'Nenhum arquivo encontrado',
          text: r.cancelled ? 'Verificação interrompida: estes são os resultados parciais.' : `Verificação concluída em ${fmtDuration(r.seconds)}.`,
        })
        if (r.bad_sectors)
          toast(
            {
              tone: 'warn',
              title: `${plural(r.bad_sectors, 'setor ilegível', 'setores ilegíveis')}`,
              text: 'O dispositivo pode ter defeito físico. Crie uma imagem do disco antes de qualquer outra coisa.',
              action: { label: 'Criar imagem', run: () => set((st) => ({ view: 'image', imaging: { ...st.imaging, source: st.selected } })) },
            },
            14000,
          )
        break
      }
      case 'recover:progress':
        set((s) => ({ save: { ...s.save, frac: e.frac, text: e.text } }))
        break
      case 'recover:done': {
        const r = e.result
        set((s) => ({ save: { ...s.save, running: false, frac: 1, done: r } }))
        if (r.error) toast({ tone: 'error', title: 'Erro ao salvar', text: r.error }, 9000)
        else foxCelebrate()
        break
      }
      case 'repair:progress':
        set((s) => ({ repair: { ...s.repair, items: s.repair.items.map((i) => (i.path === repairBatch[e.index] ? { ...i, frac: e.frac } : i)) } }))
        break
      case 'repair:item':
        set((s) => ({
          repair: {
            ...s.repair,
            items: s.repair.items.map((i) => (i.path === repairBatch[e.index] ? { ...i, frac: 1, state: e.result.ok ? 'done' : 'failed', result: e.result } : i)),
          },
        }))
        break
      case 'repair:done': {
        const items = get().repair.items.filter((i) => repairBatch.includes(i.path))
        const ok = items.filter((i) => i.state === 'done').length
        set((s) => ({ repair: { ...s.repair, running: false } }))
        if (ok) foxCelebrate()
        toast({
          tone: ok === items.length ? 'ok' : ok ? 'warn' : 'error',
          title: ok === items.length ? (ok === 1 ? 'Arquivo reparado!' : `${ok} arquivos reparados!`) : `${ok} de ${items.length} reparados`,
          text: ok === items.length ? 'As cópias consertadas estão ao lado dos originais (ou na pasta escolhida). Os originais não foram alterados.' : 'Veja em cada arquivo o que foi feito e o que faltou.',
        })
        break
      }
      case 'image:progress':
        set((s) => ({ imaging: { ...s.imaging, frac: e.frac, text: e.text, speed: e.speed, eta: e.eta, bad: e.bad } }))
        break
      case 'image:done': {
        const r = e.result
        set((s) => ({ imaging: { ...s.imaging, running: false, done: r } }))
        if (r.error) toast({ tone: 'error', title: 'Erro ao criar a imagem', text: r.error }, 9000)
        else if (r.complete) {
          foxCelebrate()
          toast({ tone: 'ok', title: 'Imagem criada', text: `${fmtBytes(r.copied)} copiados.` })
        }
        break
      }
      case 'drop':
        addRepairFiles(e.paths)
        break
    }
  })
}
