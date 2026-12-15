// A ilha: uma cápsula escura no topo (como a Dynamic Island) que mostra o trabalho em
// andamento, esteja você na aba que estiver. Passe o mouse para ver os detalhes; clique para ir até lá.
import { useState } from 'react'

import { fmtDuration } from '../format'
import { Icon } from '../icons'
import { set, useStore, type View } from '../store'
import { ProgressBar } from '../ui'

type Job = { view: View; title: string; detail: string; pct: number | null }

export function Island() {
  const [hover, setHover] = useState(false)
  const s = useStore((st) => st)
  const jobs: Job[] = []
  if (s.scan.running) {
    const el = (Date.now() - s.scan.startedAt) / 1000
    jobs.push({
      view: 'recover',
      title: `Procurando em ${s.selected?.name ?? 'dispositivo'}`,
      detail: `${s.files.length.toLocaleString('pt-BR')} arquivos · ${fmtDuration(el)}`,
      pct: s.scan.frac > 0 ? s.scan.frac * 100 : null,
    })
  }
  if (s.save.running) jobs.push({ view: 'recover', title: 'Salvando arquivos', detail: s.save.text, pct: s.save.frac * 100 })
  if (s.repair.running) {
    const w = s.repair.items.filter((i) => i.state === 'working' || i.state === 'done' || i.state === 'failed')
    const done = s.repair.items.filter((i) => i.state === 'done' || i.state === 'failed').length
    jobs.push({ view: 'repair', title: 'Reparando arquivos', detail: `${done} de ${w.length}`, pct: w.length ? (done / w.length) * 100 : null })
  }
  if (s.imaging.running) jobs.push({ view: 'image', title: 'Criando imagem do disco', detail: s.imaging.eta ? `${fmtDuration(s.imaging.eta)} restantes` : 'Copiando…', pct: s.imaging.frac * 100 })

  const job = jobs[0]
  const visible = !!job
  const open = hover && visible
  const pct = job?.pct ?? 0

  return (
    <div className="relative" onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}>
      <button
        type="button"
        onClick={() => job && set({ view: job.view })}
        aria-label={job ? `${job.title}: ${Math.floor(pct)}%` : 'Nenhuma tarefa em andamento'}
        className="island flex h-[28px] cursor-pointer items-center gap-2 overflow-hidden rounded-full bg-[#0b0b0d] pr-3 pl-1.5 text-white shadow-[0_0_0_0.5px_rgba(255,255,255,0.12),0_4px_14px_rgba(0,0,0,0.25)]"
        style={{ width: visible ? (jobs.length > 1 ? 92 : 68) : 28, opacity: visible ? 1 : 0, transform: `scale(${visible ? 1 : 0.6})`, pointerEvents: visible ? 'auto' : 'none' }}
      >
        <Ring pct={pct} spin={job?.pct == null} />
        {job && (
          <span className="shrink-0 text-[11.5px] font-semibold whitespace-nowrap tabular-nums">
            {job.pct == null ? '…' : `${Math.floor(pct)}%`}
            {jobs.length > 1 && <span className="ml-1 text-white/50">+{jobs.length - 1}</span>}
          </span>
        )}
      </button>
      <button
        type="button"
        tabIndex={open ? 0 : -1}
        onClick={() => job && set({ view: job.view })}
        className="island-card absolute top-[36px] left-1/2 z-[60] -ml-[160px] flex w-[320px] cursor-pointer flex-col gap-1.5 overflow-hidden rounded-[20px] bg-[#0b0b0d] px-4 py-3.5 text-left text-white shadow-[0_0_0_0.5px_rgba(255,255,255,0.12),0_14px_34px_rgba(0,0,0,0.4)]"
        style={{ opacity: open ? 1 : 0, transform: open ? 'none' : 'translateY(-14px) scale(0.6, 0.4)', pointerEvents: open ? 'auto' : 'none' }}
      >
        {jobs.map((j) => (
          <span key={j.title} className="flex flex-col gap-1.5">
            <span className="flex items-center gap-2 text-[12.5px] font-semibold">
              <Icon name={j.view === 'repair' ? 'wrench' : j.view === 'image' ? 'disc' : 'search'} size={13} className="text-fenec" />
              <span className="truncate">{j.title}</span>
            </span>
            <span className="truncate text-[11.5px] text-white/60 tabular-nums">{j.detail}</span>
            <ProgressBar value={j.pct} indeterminate={j.pct == null} segments={30} height={5} />
          </span>
        ))}
      </button>
    </div>
  )
}

function Ring({ pct, spin }: { pct: number; spin?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className={`size-5 shrink-0 -rotate-90 ${spin ? 'animate-spin' : ''}`}>
      <circle cx="10" cy="10" r="7.5" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="2.5" />
      <circle cx="10" cy="10" r="7.5" fill="none" stroke="#FF8A3D" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={spin ? '12 47' : `${(pct / 100) * 47.1} 47.1`} style={{ transition: 'stroke-dasharray .3s linear' }} />
    </svg>
  )
}
