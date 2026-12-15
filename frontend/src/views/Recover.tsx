// Recuperar arquivos: 1) escolher o local, 2) procurar, 3) escolher os arquivos, 4) salvar.
import { useEffect, useRef, useState } from 'react'

import { loadDevices, openImageFile, startScan, stopScan, toggleGroup } from '../actions'
import { api, type Device } from '../api'
import { FoxLogo, type FoxLogoHandle } from '../components/FoxLogo'
import { Desert } from '../components/Desert'
import { Steps } from '../components/Steps'
import { fmtBytes, fmtDuration } from '../format'
import { CATEGORY_ICON, CATEGORY_LABEL, CATEGORY_SHORT, CATEGORY_TINT, DEVICE_ICON, Icon } from '../icons'
import { ALL_GROUPS, set, useStore } from '../store'
import { Button, Chip, CountUp, Notice, ProgressBar, SectionTitle, spotlight, Switch } from '../ui'
import { Results } from './Results'

export function Recover() {
  const stage = useStore((s) => s.stage)
  if (stage === 'scan') return <Scanning />
  if (stage === 'results') return <Results />
  return <Pick />
}

const KIND_LABEL: Record<string, string> = { removable: 'Cartão ou pendrive', disk: 'Disco inteiro', volume: 'Partição', image: 'Arquivo de imagem' }

function foxLine(d: Device | null) {
  if (!d) return 'Escolha onde os arquivos estavam. Eu farejo o resto.'
  if (d.kind === 'removable') return 'Ótima escolha! Cartões de memória são a minha especialidade.'
  if (d.kind === 'disk') return 'Disco inteiro: vou procurar em todas as partições, até nas apagadas.'
  if (d.kind === 'image') return 'Trabalhar a partir de uma imagem é o jeito mais seguro. Boa!'
  return `Vou procurar só dentro de ${d.name}.`
}

// ------------------------------------------------------------------ 1. escolher o local
function Pick() {
  const devices = useStore((s) => s.devices)
  const selected = useStore((s) => s.selected)
  const deep = useStore((s) => s.deep)
  const groups = useStore((s) => s.groups)
  const info = useStore((s) => s.info)
  const fox = useRef<FoxLogoHandle>(null)
  const [moreTypes, setMoreTypes] = useState(groups.length !== ALL_GROUPS.length)

  const choose = (d: Device) => {
    set({ selected: d })
    fox.current?.play('perk')
  }

  // Enter começa a procurar.
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !e.ctrlKey && (e.target as HTMLElement).tagName !== 'BUTTON' && selected) startScan()
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [selected])

  const extra = selected && devices && !devices.some((d) => d.path === selected.path) ? [selected] : []
  const list = [...(devices ?? []), ...extra]

  return (
    <div className="absolute inset-0 overflow-y-auto">
      <Desert />
      <div className="relative mx-auto flex max-w-[980px] flex-col gap-7 px-8 pt-4 pb-36">
        <div className="flex justify-center">
          <Steps current={0} />
        </div>

        <section className="rise flex items-center gap-7 pt-2">
          <div className="relative shrink-0">
            <FoxLogo ref={fox} size={104} idle className="float drop-shadow-[0_18px_30px_rgba(255,122,47,0.35)]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[34px] leading-[1.08] font-bold tracking-[-0.02em]">
              Seus arquivos ainda estão aí.
              <br />
              <span className="bg-gradient-to-r from-[#ffb36b] to-[#ff7a2f] bg-clip-text text-transparent">Vamos buscá-los.</span>
            </h1>
            <p key={selected?.path ?? 'none'} className="speak mt-3 flex items-center gap-2 text-[14.5px] text-[var(--fg-2)]">
              <span className="inline-block size-1.5 rounded-full bg-fenec" />
              {foxLine(selected)}
            </p>
          </div>
        </section>

        {info && !info.admin && info.platform !== 'web' && (
          <Notice
            tone="warn"
            title="Sem permissão de administrador"
            action={
              info.can_elevate ? (
                <Button size="sm" kind="glass" icon="shield" onClick={() => api().restart_admin()}>
                  Abrir como administrador
                </Button>
              ) : undefined
            }
          >
            {info.platform === 'win32'
              ? 'Para ler o cartão ou o HD diretamente (e achar arquivos apagados), o Windows exige permissão de administrador.'
              : 'Para ler discos diretamente, abra o Fenec Recovery com sudo. Sem isso, só arquivos de imagem (.img) podem ser abertos.'}
          </Notice>
        )}

        <section>
          <SectionTitle
            action={
              <Button size="sm" kind="plain" icon="refresh" onClick={loadDevices}>
                Atualizar lista
              </Button>
            }
          >
            1 · Onde os arquivos estavam?
          </SectionTitle>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(270px,1fr))] gap-3">
            {devices == null && [0, 1, 2].map((i) => <div key={i} className="sk h-[92px]" />)}
            {list.map((d, i) => (
              <DeviceCard key={d.path} d={d} i={i} on={selected?.path === d.path} onClick={() => choose(d)} />
            ))}
            <button
              onClick={openImageFile}
              className="rise flex h-[92px] cursor-pointer items-center gap-4 rounded-[22px] border border-dashed border-[var(--fill-2)] px-5 text-left transition-colors hover:border-fenec hover:bg-[var(--accent-soft)]"
              style={{ animationDelay: `${list.length * 50}ms` }}
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--fill)] text-[var(--fg-2)]">
                <Icon name="plus" size={20} />
              </span>
              <span className="min-w-0">
                <span className="block font-semibold">Abrir arquivo de imagem</span>
                <span className="block text-[12.5px] text-[var(--fg-3)]">.img, .dd, .bin, .iso — criado pela aba “Imagem do disco”</span>
              </span>
            </button>
          </div>
          {devices && devices.length === 0 && (
            <p className="mt-3 px-1 text-[13px] text-[var(--fg-3)]">
              Nenhum dispositivo encontrado. Conecte o cartão (use um leitor USB se o notebook não tiver entrada) e clique em “Atualizar lista”.
            </p>
          )}
        </section>

        <section className="grid gap-3 md:grid-cols-[1.1fr_1fr]">
          <div className="card p-5">
            <SectionTitle>2 · Como procurar</SectionTitle>
            <Switch
              checked={deep}
              onChange={(v) => set({ deep: v })}
              label={
                <span className="flex items-center gap-2">
                  Verificação profunda <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--accent-text)] uppercase">recomendada</span>
                </span>
              }
              description="Lê o dispositivo inteiro procurando arquivos pela “assinatura”. Encontra fotos e vídeos mesmo depois de formatar ou de o cartão corromper. Demora mais."
            />
            <p className="mt-4 flex items-start gap-2 text-[12.5px] leading-snug text-[var(--fg-3)]">
              <Icon name="lock" size={14} className="mt-0.5 shrink-0 text-[var(--ok)]" />O dispositivo é só lido, nunca alterado. Você pode parar a qualquer momento e ver o que já foi encontrado.
            </p>
          </div>
          <div className="card p-5">
            <SectionTitle
              action={
                <button className="cursor-pointer text-[12px] font-semibold text-[var(--accent-text)] hover:underline" onClick={() => setMoreTypes((v) => !v)}>
                  {moreTypes ? 'Ocultar' : 'Escolher tipos'}
                </button>
              }
            >
              3 · O que procurar
            </SectionTitle>
            {!moreTypes ? (
              <p className="text-[13px] text-[var(--fg-2)]">
                {groups.length === ALL_GROUPS.length ? 'Todos os tipos: fotos, vídeos, áudios, documentos e compactados.' : `${groups.length} tipo(s) escolhido(s).`} Escolher menos tipos deixa a busca mais rápida.
              </p>
            ) : (
              <div className="fade flex flex-wrap gap-2">
                {ALL_GROUPS.map((g) => (
                  <Chip key={g} on={groups.includes(g)} icon={CATEGORY_ICON[g]} tint={CATEGORY_TINT[g]} label={CATEGORY_LABEL[g]} onClick={() => toggleGroup(g)} />
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* barra flutuante com a ação principal */}
      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-30 flex justify-center px-6">
        <div className="glass pointer-events-auto flex items-center gap-4 rounded-full py-2 pr-2 pl-5">
          {selected ? (
            <span className="flex min-w-0 items-center gap-2.5">
              <Icon name={DEVICE_ICON[selected.kind]} size={18} className="shrink-0 text-fenec" />
              <span className="max-w-[300px] truncate font-semibold">{selected.name}</span>
              <span className="shrink-0 text-[var(--fg-3)] tabular-nums">{selected.size ? fmtBytes(selected.size) : ''}</span>
            </span>
          ) : (
            <span className="text-[var(--fg-3)]">Escolha um local acima</span>
          )}
          <Button kind="prominent" size="lg" iconEnd="arrowRight" disabled={!selected || !groups.length} onClick={startScan}>
            Procurar arquivos
          </Button>
        </div>
      </div>
    </div>
  )
}

function DeviceCard({ d, on, onClick, i }: { d: Device; on: boolean; onClick: () => void; i: number }) {
  const meta = [d.size ? fmtBytes(d.size) : null, d.fs || null, d.mount ? `em ${d.mount}` : null].filter(Boolean).join(' · ')
  return (
    <button
      onClick={onClick}
      onPointerMove={spotlight}
      aria-pressed={on}
      className={`spot rise group flex h-[92px] cursor-pointer items-center gap-4 rounded-[22px] border px-5 text-left transition-all duration-300 ${
        on
          ? 'border-fenec bg-[var(--surface)] shadow-[0_0_0_4px_rgba(255,138,61,0.18),0_12px_30px_rgba(255,122,47,0.18)]'
          : 'border-[var(--line)] bg-[var(--surface)] hover:-translate-y-0.5 hover:shadow-[0_10px_28px_rgba(0,0,0,0.08)]'
      }`}
      style={{ animationDelay: `${i * 50}ms` }}
    >
      <span
        className={`grid size-11 shrink-0 place-items-center rounded-2xl transition-all duration-300 ${on ? 'bg-fenec text-white dark:text-fenec-ink' : 'bg-[var(--accent-soft)] text-[var(--accent-text)] group-hover:scale-105'}`}
      >
        <Icon name={DEVICE_ICON[d.kind] ?? 'hdd'} size={21} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14.5px] font-semibold">{d.name}</span>
        <span className="block truncate text-[12px] text-[var(--fg-3)]" title={KIND_LABEL[d.kind]}>{KIND_LABEL[d.kind] ?? d.kind}</span>
        <span className="block truncate text-[12px] text-[var(--fg-2)] tabular-nums">{meta}</span>
      </span>
      <span className={`grid size-6 shrink-0 place-items-center rounded-full border-2 transition-all duration-300 ${on ? 'scale-100 border-fenec bg-fenec text-white' : 'scale-90 border-[var(--fill-2)]'}`}>
        {on && <Icon name="check" size={13} strokeWidth={3} />}
      </span>
    </button>
  )
}

// ------------------------------------------------------------------ 2. procurando
function Scanning() {
  const scan = useStore((s) => s.scan)
  const selected = useStore((s) => s.selected)
  const deep = useStore((s) => s.deep)
  const groups = useStore((s) => s.groups)
  const total = useStore((s) => s.files.length)
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [])
  const el = (Date.now() - scan.startedAt) / 1000
  const frac = scan.frac
  const eta = frac > 0.02 ? el / frac - el : null
  const shown = ALL_GROUPS.filter((g) => groups.includes(g))

  return (
    <div className="absolute inset-0 overflow-y-auto">
      <Desert dim />
      <div className="relative mx-auto flex max-w-[860px] flex-col items-center gap-6 px-8 pt-4 pb-16">
        <Steps current={1} />
        <div className="relative mt-8 mb-6 grid size-[150px] place-items-center">
          {!scan.stopping && (
            <>
              <span className="ripple" />
              <span className="ripple ripple-2" />
              <span className="ripple ripple-3" />
            </>
          )}
          <div className="sniff">
            <FoxLogo size={104} listening className="drop-shadow-[0_18px_30px_rgba(255,122,47,0.35)]" />
          </div>
        </div>
        <div className="text-center">
          <div className="text-[13px] font-semibold text-[var(--fg-3)]">Farejando {selected?.name}</div>
          <div className="mt-1 text-[56px] leading-none font-bold tracking-[-0.03em] tabular-nums">
            {frac > 0 ? (
              <>
                {Math.floor(frac * 100)}
                <span className="text-[32px] text-[var(--fg-3)]">%</span>
              </>
            ) : (
              <CountUp value={total} />
            )}
          </div>
          <div className="mt-1 text-[13px] text-[var(--fg-3)]">{frac > 0 ? `${total.toLocaleString('pt-BR')} arquivos encontrados` : 'arquivos encontrados'}</div>
          <p key={scan.stageText} className="speak mx-auto mt-3 max-w-[560px] text-[14px] text-[var(--fg-2)]">
            {scan.stageText}
          </p>
        </div>
        <div className="w-full max-w-[620px]">
          <ProgressBar value={frac * 100} indeterminate={frac === 0} segments={40} height={8} />
          <div className="mt-2 flex justify-between text-[12px] text-[var(--fg-3)] tabular-nums">
            <span>
              <Icon name="clock" size={12} className="mr-1 inline -translate-y-px" />
              {fmtDuration(el)} decorridos
            </span>
            <span>{eta != null ? `≈ ${fmtDuration(eta)} restantes` : deep ? 'Calculando o tempo…' : ''}</span>
          </div>
        </div>

        <div className="grid w-full grid-cols-[repeat(auto-fit,minmax(96px,1fr))] gap-2.5">
          {shown.map((g) => {
            const n = scan.counts[g] || 0
            return (
              <div key={g} className={`card flex flex-col gap-1 px-4 py-3 transition-all duration-500 ${n ? '' : 'opacity-50'}`}>
                <Icon name={CATEGORY_ICON[g]} size={18} style={{ color: CATEGORY_TINT[g] }} />
                <CountUp value={n} className="text-[22px] font-bold" />
                <span className="truncate text-[11.5px] text-[var(--fg-3)]" title={CATEGORY_LABEL[g]}>{CATEGORY_SHORT[g]}</span>
              </div>
            )
          })}
        </div>

        {scan.recent.length > 0 && (
          <div className="w-full">
            <div className="mb-2 px-1 text-[12px] font-bold tracking-[0.06em] text-[var(--fg-3)] uppercase">Acabou de aparecer</div>
            <div className="card divide-y divide-[var(--line)] overflow-hidden">
              {scan.recent.map((f) => (
                <div key={f.id} className="found-in flex items-center gap-3 px-4 py-2.5">
                  <Icon name={CATEGORY_ICON[f.category]} size={16} style={{ color: CATEGORY_TINT[f.category] }} />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{f.name}</span>
                  <span className="text-[12px] text-[var(--fg-3)] tabular-nums">{fmtBytes(f.size)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col items-center gap-3">
          <Button kind="glass" size="lg" icon="stop" disabled={scan.stopping} onClick={stopScan}>
            {scan.stopping ? 'Parando…' : 'Parar e ver o que já encontrei'}
          </Button>
          <p className="max-w-[520px] text-center text-[12.5px] text-[var(--fg-3)]">
            Pode usar o computador normalmente. Só não grave nada no dispositivo enquanto procuro: isso pode apagar de vez o que você quer recuperar.
          </p>
        </div>
      </div>
    </div>
  )
}
