// Reparar arquivos corrompidos: arraste, veja o diagnóstico, repare. O original nunca é alterado.
import { useState } from 'react'

import { clearRepair, pickReference, pickRepairFiles, pickRepairOut, removeRepair, repairable, runRepair } from '../actions'
import { api } from '../api'
import { FoxLogo } from '../components/FoxLogo'
import { baseName, fmtBytes, plural } from '../format'
import { Icon, type IconName } from '../icons'
import { set, useStore, type RepairItem } from '../store'
import { Button, IconButton, Notice, ProgressBar, SectionTitle } from '../ui'

const KIND_ICON: Record<string, IconName> = { jpeg: 'image', png: 'image', gif: 'image', pdf: 'doc', zip: 'doc', mp4: 'film' }
const SUPPORTED = [
  { icon: 'image', label: 'Fotos JPEG', hint: 'cabeçalho destruído, cortadas, com lixo no fim' },
  { icon: 'image', label: 'PNG e GIF', hint: 'blocos danificados, CRC inválido' },
  { icon: 'film', label: 'Vídeos MP4/MOV', hint: 'gravação interrompida (câmera desligou)' },
  { icon: 'doc', label: 'PDF', hint: 'índice (xref) quebrado ou cortado' },
  { icon: 'doc', label: 'Word, Excel, PowerPoint', hint: 'DOCX/XLSX/PPTX que “não abrem”' },
] as const

export function Repair() {
  const { items, outDir, running } = useStore((s) => s.repair)
  const info = useStore((s) => s.info)
  const [over, setOver] = useState(false)
  const todo = repairable(items)
  const needRef = todo.filter((i) => i.diag?.needs_reference && !i.ref)

  // Fora do app (demo no navegador) o arquivo solto não tem caminho; no app o Python recebe o caminho real.
  const drop = (e: React.DragEvent) => {
    e.preventDefault()
    setOver(false)
    if (info?.platform === 'web') pickRepairFiles()
  }

  return (
    <div
      className="absolute inset-0 overflow-y-auto"
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setOver(false)}
      onDrop={drop}
    >
      <div className="mx-auto flex max-w-[920px] flex-col gap-6 px-8 pt-4 pb-36">
        <header className="rise flex items-end justify-between gap-6">
          <div>
            <h1 className="text-[30px] leading-tight font-bold tracking-[-0.02em]">
              Arquivo corrompido? <span className="bg-gradient-to-r from-[#ffb36b] to-[#ff7a2f] bg-clip-text text-transparent">A gente conserta.</span>
            </h1>
            <p className="mt-2 max-w-[600px] text-[14px] text-[var(--fg-2)]">
              Fotos que abrem cinzas ou pela metade, vídeos que não tocam, documentos que dão erro. O Fenec Recovery cria uma <b>cópia consertada</b> — o original fica intacto.
            </p>
          </div>
        </header>

        {items.length === 0 ? (
          <button
            onClick={pickRepairFiles}
            className={`dropzone rise group relative flex cursor-pointer flex-col items-center gap-4 overflow-hidden rounded-[28px] px-8 py-14 text-center transition-all duration-300 ${over ? 'scale-[1.01] bg-[var(--accent-soft)]' : 'hover:bg-[color-mix(in_srgb,var(--color-fenec)_5%,transparent)]'}`}
          >
            <div className={`transition-transform duration-500 ${over ? 'scale-110 -rotate-6' : 'group-hover:-translate-y-1'}`}>
              <FoxLogo size={76} idle />
            </div>
            <div>
              <div className="text-[19px] font-bold">{over ? 'Pode soltar!' : 'Arraste os arquivos para cá'}</div>
              <div className="mt-1 text-[13.5px] text-[var(--fg-3)]">ou clique para escolher — dá para mandar vários de uma vez</div>
            </div>
          </button>
        ) : (
          <section className="flex flex-col gap-3">
            <SectionTitle
              action={
                <div className="flex gap-1">
                  <Button size="sm" kind="plain" icon="plus" onClick={pickRepairFiles}>
                    Adicionar
                  </Button>
                  <Button size="sm" kind="plain" icon="trash" onClick={clearRepair} disabled={running}>
                    Limpar
                  </Button>
                </div>
              }
            >
              {plural(items.length, 'arquivo', 'arquivos')}
            </SectionTitle>
            {items.map((it, i) => (
              <RepairCard key={it.path} it={it} i={i} />
            ))}
            {over && <div className="dropzone fade grid h-24 place-items-center rounded-[28px] bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]">Solte para adicionar</div>}
          </section>
        )}

        {items.length === 0 && (
          <section className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {SUPPORTED.map((s, i) => (
              <div key={s.label} className="card rise flex items-start gap-3 p-4" style={{ animationDelay: `${80 + i * 50}ms` }}>
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
                  <Icon name={s.icon} size={18} />
                </span>
                <span>
                  <span className="block text-[13.5px] font-semibold">{s.label}</span>
                  <span className="block text-[12px] leading-snug text-[var(--fg-3)]">{s.hint}</span>
                </span>
              </div>
            ))}
          </section>
        )}

        {needRef.length > 0 && (
          <Notice tone="info" icon="sparkles" title="Dica: use um arquivo de referência">
            Para vídeos interrompidos e fotos com o cabeçalho destruído, escolha um arquivo <b>bom</b> gravado pela <b>mesma câmera/celular</b>, com as mesmas configurações. O reparo copia dele a “receita” que falta.
          </Notice>
        )}
      </div>

      {items.length > 0 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-30 flex justify-center px-6">
          <div className="glass pointer-events-auto flex items-center gap-3 rounded-full py-2 pr-2 pl-4">
            <button onClick={pickRepairOut} className="flex max-w-[340px] cursor-pointer items-center gap-2 rounded-full px-2 py-1 text-left hover:bg-[var(--fill)]" title="Onde salvar as cópias consertadas">
              <Icon name="folder" size={16} className="shrink-0 text-fenec" />
              <span className="truncate text-[13px]">{outDir ? outDir : 'Salvar ao lado do original'}</span>
            </button>
            {outDir && <IconButton icon="x" label="Salvar ao lado do original" size={26} onClick={() => set((s) => ({ repair: { ...s.repair, outDir: null } }))} />}
            <Button kind="prominent" size="lg" icon="wrench" disabled={!todo.length || running} onClick={runRepair}>
              {running ? 'Reparando…' : todo.length ? `Reparar ${todo.length === 1 ? 'arquivo' : `${todo.length} arquivos`}` : 'Nada a reparar'}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function RepairCard({ it, i }: { it: RepairItem; i: number }) {
  const [open, setOpen] = useState(false)
  const d = it.diag
  const name = d?.name ?? baseName(it.path)
  const status = statusOf(it)
  const showDetails = open || it.state === 'done' || it.state === 'failed'
  return (
    <div className="card rise overflow-hidden" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
      <div className="flex items-center gap-4 px-4 py-3.5">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl" style={{ background: `color-mix(in srgb, ${status.color} 14%, transparent)`, color: status.color }}>
          <Icon name={(d?.kind && KIND_ICON[d.kind]) || 'file'} size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold" title={it.path}>
            {name}
          </div>
          <div className="truncate text-[12px] text-[var(--fg-3)]">
            {d ? `${d.label} · ${fmtBytes(d.size)}` : 'Analisando…'}
            {it.ref && <span className="text-[var(--accent-text)]"> · referência: {baseName(it.ref)}</span>}
          </div>
        </div>
        <span className="flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold" style={{ background: `color-mix(in srgb, ${status.color} 12%, transparent)`, color: status.color }}>
          <Icon name={status.icon} size={13} strokeWidth={2.4} />
          {status.label}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          {d?.supported && it.state !== 'working' && it.state !== 'done' && (d.needs_reference || d.kind === 'mp4' || d.kind === 'jpeg') && (
            <Button size="sm" kind={d.needs_reference && !it.ref ? 'secondary' : 'plain'} icon="sparkles" onClick={() => pickReference(it.path)}>
              {it.ref ? 'Trocar referência' : 'Referência'}
            </Button>
          )}
          {it.state === 'done' && it.result?.output && (
            <>
              <Button size="sm" kind="secondary" icon="eye" onClick={() => api().open_path(it.result!.output!)}>
                Abrir
              </Button>
              <IconButton icon="folderOpen" label="Mostrar na pasta" onClick={() => api().reveal(it.result!.output!)} />
            </>
          )}
          {d && d.problems.length > 0 && it.state !== 'done' && it.state !== 'failed' && <IconButton icon="chevronDown" label="Ver problemas" onClick={() => setOpen((v) => !v)} className={`transition-transform ${open ? 'rotate-180' : ''}`} />}
          {it.state !== 'working' && <IconButton icon="x" label="Remover da lista" onClick={() => removeRepair(it.path)} />}
        </div>
      </div>
      {it.state === 'working' && (
        <div className="px-4 pb-3.5">
          <ProgressBar value={it.frac > 0 ? it.frac * 100 : null} indeterminate={it.frac === 0} segments={48} height={5} />
        </div>
      )}
      <div className={`reveal ${showDetails && d ? 'reveal-open' : ''}`}>
        <div>
          <div className="border-t border-[var(--line)] bg-[var(--surface-2)] px-5 py-3.5 text-[12.5px] leading-relaxed">
            {it.result ? (
              <>
                <div className="mb-1 font-semibold">{it.state === 'done' ? 'O que foi feito' : 'Por que não deu certo'}</div>
                <ul className="list-disc space-y-0.5 pl-5 text-[var(--fg-2)]">
                  {it.result.actions.map((a, k) => (
                    <li key={k}>{a}</li>
                  ))}
                </ul>
                {it.result.output && <div className="selectable mt-2 truncate text-[var(--fg-3)]">Cópia salva em {it.result.output}</div>}
                {it.result.extra_outputs.length > 0 && <div className="mt-1 text-[var(--fg-3)]">+ {plural(it.result.extra_outputs.length, 'arquivo extra', 'arquivos extras')} (imagens embutidas encontradas)</div>}
              </>
            ) : (
              d && (
                <>
                  <div className="mb-1 font-semibold">Problemas encontrados</div>
                  <ul className="list-disc space-y-0.5 pl-5 text-[var(--fg-2)]">
                    {d.problems.map((p, k) => (
                      <li key={k}>{p}</li>
                    ))}
                  </ul>
                </>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function statusOf(it: RepairItem): { label: string; color: string; icon: IconName } {
  const d = it.diag
  if (it.state === 'checking') return { label: 'Analisando', color: 'var(--fg-3)', icon: 'search' }
  if (it.state === 'working') return { label: 'Reparando', color: 'var(--color-fenec)', icon: 'wrench' }
  if (it.state === 'done') return { label: 'Reparado', color: 'var(--ok)', icon: 'check' }
  if (it.state === 'failed') return { label: 'Não foi possível', color: 'var(--danger)', icon: 'alert' }
  if (!d?.supported) return { label: 'Tipo não suportado', color: 'var(--fg-3)', icon: 'info' }
  if (d.healthy) return { label: 'Parece íntegro', color: 'var(--ok)', icon: 'shield' }
  if (d.needs_reference && !it.ref) return { label: 'Precisa de referência', color: 'var(--warn)', icon: 'sparkles' }
  return { label: `${d.problems.length} ${d.problems.length === 1 ? 'problema' : 'problemas'}`, color: 'var(--warn)', icon: 'warn' }
}

