// Os 4 passos da recuperação, sempre à vista: onde você está e o que vem depois.
import { Icon } from '../icons'

const STEPS = ['Escolher o local', 'Procurar', 'Escolher os arquivos', 'Salvar']

export function Steps({ current }: { current: number }) {
  return (
    <ol className="flex items-center gap-1.5" aria-label="Etapas da recuperação">
      {STEPS.map((s, i) => {
        const done = i < current
        const on = i === current
        return (
          <li key={s} className="flex items-center gap-1.5" aria-current={on ? 'step' : undefined}>
            <span
              className={`flex h-7 items-center gap-1.5 rounded-full pr-3 pl-1 text-[12px] font-semibold transition-all duration-500 ${
                on ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]' : done ? 'text-[var(--fg-2)]' : 'text-[var(--fg-3)]'
              }`}
            >
              <span
                className={`grid size-5 place-items-center rounded-full text-[11px] transition-all duration-500 ${
                  on ? 'bg-fenec text-white dark:text-fenec-ink' : done ? 'bg-[var(--fill-2)] text-[var(--fg)]' : 'bg-[var(--fill)]'
                }`}
              >
                {done ? <Icon name="check" size={11} strokeWidth={3} /> : i + 1}
              </span>
              <span className={on ? '' : 'max-[900px]:hidden'}>{s}</span>
            </span>
            {i < STEPS.length - 1 && <span className={`h-px w-4 transition-colors ${done ? 'bg-fenec/60' : 'bg-[var(--line)]'}`} />}
          </li>
        )
      })}
    </ol>
  )
}
