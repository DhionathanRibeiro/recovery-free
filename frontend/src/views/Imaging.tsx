// Imagem do disco: copiar o cartão inteiro UMA vez, para recuperar a partir da cópia.
import { pickImageDest, scanFromImage, startImaging } from '../actions'
import { api } from '../api'
import { FoxLogo } from '../components/FoxLogo'
import { baseName, fmtBytes, fmtDuration, plural } from '../format'
import { DEVICE_ICON, Icon } from '../icons'
import { set, useStore } from '../store'
import { Button, Notice, ProgressBar, SectionTitle, spotlight } from '../ui'

export function Imaging() {
  const im = useStore((s) => s.imaging)
  const devices = useStore((s) => s.devices) ?? []
  const disks = devices.filter((d) => d.kind !== 'image')
  const d = im.done

  return (
    <div className="absolute inset-0 overflow-y-auto">
      <div className="mx-auto flex max-w-[880px] flex-col gap-6 px-8 pt-4 pb-36">
        <header className="rise">
          <h1 className="text-[30px] leading-tight font-bold tracking-[-0.02em]">
            Cartão falhando? <span className="bg-gradient-to-r from-[#ffb36b] to-[#ff7a2f] bg-clip-text text-transparent">Faça uma cópia primeiro.</span>
          </h1>
          <p className="mt-2 max-w-[640px] text-[14px] text-[var(--fg-2)]">
            Se o cartão ou HD está lento, faz barulho ou desconecta sozinho, cada leitura pode piorar o estado dele. A imagem copia tudo, setor por setor, <b>uma única vez</b> — depois você recupera a partir da cópia, com calma e sem risco.
          </p>
        </header>

        <ol className="grid gap-2.5 sm:grid-cols-3">
          {[
            ['1', 'Escolha o dispositivo', 'O cartão ou disco com problema.'],
            ['2', 'Escolha onde salvar', 'Um disco com espaço livre igual ao tamanho do cartão.'],
            ['3', 'Recupere da imagem', 'Ao terminar, um clique abre a busca na cópia.'],
          ].map(([n, t, s], i) => (
            <li key={n} className="card rise flex gap-3 p-4" style={{ animationDelay: `${i * 60}ms` }}>
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--accent-soft)] text-[12px] font-bold text-[var(--accent-text)]">{n}</span>
              <span>
                <span className="block text-[13.5px] font-semibold">{t}</span>
                <span className="block text-[12px] text-[var(--fg-3)]">{s}</span>
              </span>
            </li>
          ))}
        </ol>

        {d && !d.error ? (
          <div className="card pop flex flex-col items-center gap-4 p-8 text-center">
            <FoxLogo size={64} />
            <div>
              <h2 className="text-[22px] font-bold tracking-tight">{d.complete ? 'Imagem pronta!' : 'Cópia interrompida'}</h2>
              <p className="mt-1 text-[13.5px] text-[var(--fg-2)]">
                {fmtBytes(d.copied)} de {fmtBytes(d.total)} copiados para <span className="selectable font-medium text-[var(--fg)]">{baseName(d.dest)}</span>
              </p>
            </div>
            {d.bad_sectors > 0 && (
              <Notice tone="warn" title={plural(d.bad_sectors, 'setor ilegível', 'setores ilegíveis')}>
                Foram preenchidos com zeros e anotados no arquivo .log ao lado da imagem. O resto pode ser recuperado normalmente.
              </Notice>
            )}
            <div className="flex gap-2">
              <Button kind="secondary" icon="folderOpen" onClick={() => api().reveal(d.dest)}>
                Mostrar na pasta
              </Button>
              <Button kind="prominent" iconEnd="arrowRight" onClick={() => scanFromImage(d.dest, d.copied)}>
                Recuperar a partir da imagem
              </Button>
            </div>
            <button className="cursor-pointer text-[12.5px] text-[var(--fg-3)] hover:underline" onClick={() => set((s) => ({ imaging: { ...s.imaging, done: null } }))}>
              Criar outra imagem
            </button>
          </div>
        ) : im.running ? (
          <div className="card pop flex flex-col gap-5 p-7">
            <div className="flex items-center gap-4">
              <FoxLogo size={52} listening />
              <div className="min-w-0 flex-1">
                <div className="text-[17px] font-bold">Copiando {im.source?.name}</div>
                <div className="truncate text-[12.5px] text-[var(--fg-3)]">para {im.dest}</div>
              </div>
              <div className="text-[34px] font-bold tracking-tight tabular-nums">
                {Math.floor(im.frac * 100)}
                <span className="text-[20px] text-[var(--fg-3)]">%</span>
              </div>
            </div>
            <ProgressBar value={im.frac * 100} segments={48} height={9} tone={im.bad ? 'danger' : 'fenec'} />
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <Stat label="Velocidade" value={im.speed ? `${fmtBytes(im.speed)}/s` : '—'} />
              <Stat label="Restante" value={im.eta ? fmtDuration(im.eta) : '—'} />
              <Stat label="Setores ruins" value={String(im.bad)} warn={im.bad > 0} />
            </div>
            <div className="flex justify-center">
              <Button kind="glass" icon="stop" onClick={() => api().cancel('image')}>
                Parar a cópia
              </Button>
            </div>
          </div>
        ) : (
          <>
            <section>
              <SectionTitle>Dispositivo de origem</SectionTitle>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-3">
                {disks.map((dev) => {
                  const on = im.source?.path === dev.path
                  return (
                    <button
                      key={dev.path}
                      onPointerMove={spotlight}
                      onClick={() => set((s) => ({ imaging: { ...s.imaging, source: dev } }))}
                      aria-pressed={on}
                      className={`spot flex cursor-pointer items-center gap-3.5 rounded-[20px] border bg-[var(--surface)] px-4 py-3.5 text-left transition-all ${on ? 'border-fenec shadow-[0_0_0_4px_rgba(255,138,61,0.18)]' : 'border-[var(--line)] hover:-translate-y-0.5'}`}
                    >
                      <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${on ? 'bg-fenec text-white' : 'bg-[var(--accent-soft)] text-[var(--accent-text)]'}`}>
                        <Icon name={DEVICE_ICON[dev.kind]} size={19} />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{dev.name}</span>
                        <span className="block text-[12px] text-[var(--fg-3)] tabular-nums">
                          {fmtBytes(dev.size)}
                          {dev.fs && ` · ${dev.fs}`}
                        </span>
                      </span>
                    </button>
                  )
                })}
                {disks.length === 0 && <p className="text-[13px] text-[var(--fg-3)]">Nenhum dispositivo encontrado. Conecte o cartão e atualize a lista na aba Recuperar.</p>}
              </div>
            </section>
            <section>
              <SectionTitle>Salvar a imagem em</SectionTitle>
              <button onClick={pickImageDest} className={`flex w-full cursor-pointer items-center gap-4 rounded-[20px] border-2 px-4 py-4 text-left transition-all ${im.dest ? 'border-fenec' : 'border-dashed border-[var(--fill-2)] hover:border-fenec'}`}>
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
                  <Icon name="disc" size={21} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{im.dest ? baseName(im.dest) : 'Escolher arquivo de destino…'}</span>
                  <span className="block truncate text-[12.5px] text-[var(--fg-3)]">{im.dest || (im.source ? `Precisa de ${fmtBytes(im.source.size)} livres, em outro disco` : 'Um disco diferente do de origem')}</span>
                </span>
              </button>
            </section>
          </>
        )}
      </div>

      {!im.running && !d && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-30 flex justify-center px-6">
          <div className="glass pointer-events-auto flex items-center gap-4 rounded-full py-2 pr-2 pl-5">
            <span className="text-[13px] text-[var(--fg-2)]">{im.source ? `${im.source.name} · ${fmtBytes(im.source.size)}` : 'Escolha a origem e o destino'}</span>
            <Button kind="prominent" size="lg" icon="disc" disabled={!im.source || !im.dest} onClick={startImaging}>
              Criar imagem
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="rounded-2xl bg-[var(--fill)] px-3 py-2.5">
      <div className="text-[11px] font-semibold text-[var(--fg-3)] uppercase">{label}</div>
      <div className="mt-0.5 text-[16px] font-bold tabular-nums" style={{ color: warn ? 'var(--danger)' : undefined }}>
        {value}
      </div>
    </div>
  )
}
