import { fenec, fmtId } from '../api'
import { Empty, PageHead, useApp } from '../App'
import { dayGroup, fmtDate, fmtDuration } from '../format'
import { Icon } from '../icons'
import { Button, HoldButton, SectionTitle, Surface } from '../ui'

// Registro das sessões: quem este computador acessou e quem acessou este computador.
export function Recent() {
  const { history, setHistory, connect, contacts } = useApp()
  const names = new Map(contacts.map((c) => [c.id, c.name]))

  if (!history.length)
    return (
      <div className="mx-auto max-w-[760px]">
        <PageHead title="Recentes" />
        <Empty title="Nenhuma sessão ainda" text="As conexões que você fizer ou receber aparecem aqui, com data e duração." />
      </div>
    )

  const groups = new Map<string, typeof history>()
  for (const h of history) {
    const g = dayGroup(h.start)
    groups.set(g, [...(groups.get(g) ?? []), h])
  }

  return (
    <div className="mx-auto max-w-[760px]">
      <PageHead title="Recentes" sub={`${history.length} ${history.length > 1 ? 'sessões' : 'sessão'}`}>
        <HoldButton done="Limpo" onConfirm={async () => setHistory(await fenec.clearHistory())}>
          Segure para limpar
        </HoldButton>
      </PageHead>
      {[...groups].map(([group, items]) => (
        <section key={group} className="mb-6">
          <SectionTitle>{group}</SectionTitle>
          <Surface className="divide-y divide-[var(--line)]">
            {items.map((h) => {
              const name = names.get(h.id) || h.name || fmtId(h.id)
              return (
                <div key={h.sid} className="flex items-center gap-3 px-4 py-3">
                  <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${h.dir === 'in' ? 'bg-red-500/12 text-red-500' : 'bg-[var(--accent-soft)] text-[var(--accent-text)]'}`}>
                    <Icon name={h.dir === 'in' ? 'arrowDownLeft' : 'arrowUpRight'} size={17} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13.5px] font-medium">{name}</div>
                    <div className="text-[12px] text-[var(--fg-3)]">
                      {h.dir === 'in' ? 'Acessou este computador' : 'Você acessou'} · {fmtDate(h.start)} · {fmtDuration((h.end - h.start) / 1000)}
                      {h.by === 'password' && ' · com senha'}
                    </div>
                  </div>
                  <span className="hidden font-mono text-[12px] text-[var(--fg-3)] tabular-nums sm:block">{fmtId(h.id)}</span>
                  <Button size="sm" onClick={() => connect(h.id)}>
                    Conectar
                  </Button>
                </div>
              )
            })}
          </Surface>
        </section>
      ))}
    </div>
  )
}
