// Kit de controles no espírito do Fenec: tudo em cápsula, vidro nos controles, superfícies
// sólidas no conteúdo e um único destaque laranja para a ação principal de cada tela.
import { memo, useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'

import { Icon, type IconName } from './icons'
import { dismiss, useStore } from './store'

type Size = 'sm' | 'md' | 'lg' | 'xl'

const BTN_SIZE: Record<Size, string> = {
  sm: 'h-7 px-3 text-[12.5px] gap-1.5',
  md: 'h-9 px-4 text-[13px] gap-2',
  lg: 'h-11 px-5 text-[14px] gap-2',
  xl: 'h-12 px-6 text-[15px] gap-2.5',
}

const BTN_KIND = {
  prominent:
    'bg-gradient-to-b from-[#ff9a52] to-[#ff7a2f] text-white shadow-[0_6px_20px_rgba(255,122,47,0.35),inset_0_1px_0_rgba(255,255,255,0.3)] hover:brightness-110 hover:shadow-[0_8px_28px_rgba(255,122,47,0.5),inset_0_1px_0_rgba(255,255,255,0.3)] dark:text-fenec-ink',
  secondary: 'bg-[var(--fill)] text-[var(--fg)] hover:bg-[var(--fill-2)]',
  glass: 'glass text-[var(--fg)] hover:brightness-110',
  plain: 'text-[var(--fg-2)] hover:bg-[var(--fill)] hover:text-[var(--fg)]',
  danger: 'bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] text-[var(--danger)] hover:bg-[color-mix(in_srgb,var(--danger)_22%,transparent)]',
}

type ButtonProps = {
  kind?: keyof typeof BTN_KIND
  size?: Size
  icon?: IconName
  iconEnd?: IconName
  children?: ReactNode
} & ButtonHTMLAttributes<HTMLButtonElement>

export function Button({ kind = 'secondary', size = 'md', icon, iconEnd, children, className = '', type = 'button', ...rest }: ButtonProps) {
  const is = size === 'lg' || size === 'xl' ? 18 : 15
  return (
    <button
      type={type}
      className={`group inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full font-semibold whitespace-nowrap transition-[background-color,filter,color,transform,box-shadow] duration-200 outline-none select-none active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 ${BTN_SIZE[size]} ${BTN_KIND[kind]} ${className}`}
      {...rest}
    >
      {icon && <Icon name={icon} size={is} className="shrink-0" />}
      {children}
      {iconEnd && <Icon name={iconEnd} size={is} className="shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" />}
    </button>
  )
}

export function IconButton({ icon, label, size = 32, className = '', ...rest }: { icon: IconName; label: string; size?: number } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      style={{ width: size, height: size }}
      className={`grid shrink-0 cursor-pointer place-items-center rounded-full text-[var(--fg-2)] transition-colors outline-none hover:bg-[var(--fill)] hover:text-[var(--fg)] ${className}`}
      {...rest}
    >
      <Icon name={icon} size={Math.round(size / 2)} />
    </button>
  )
}

// Abas em cápsula com uma lente que desliza até a escolhida.
export function Tabs<T extends string>({ value, onChange, options, label, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; icon?: IconName; hint?: string }[]; label: string; size?: 'sm' | 'md' }) {
  const ref = useRef<HTMLDivElement>(null)
  const [lens, setLens] = useState<{ x: number; w: number } | null>(null)
  useLayoutEffect(() => {
    const measure = () => {
      const el = ref.current?.querySelector<HTMLElement>(`[data-v="${value}"]`)
      if (el) setLens({ x: el.offsetLeft, w: el.offsetWidth })
    }
    measure()
    const ro = new ResizeObserver(measure)
    if (ref.current) ro.observe(ref.current)
    return () => ro.disconnect()
  }, [value, options.length])
  const h = size === 'sm' ? 'h-8' : 'h-9'
  return (
    <div ref={ref} role="tablist" aria-label={label} className={`relative flex items-center rounded-full bg-[var(--fill)] p-[3px] ${h}`}>
      {lens && (
        <span
          aria-hidden
          className="absolute top-[3px] bottom-[3px] rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.12)] transition-[transform,width] duration-500 ease-[cubic-bezier(0.3,1.25,0.45,1)] dark:bg-[#5a5a5e]"
          style={{ width: lens.w, transform: `translateX(${lens.x - 3}px)`, left: 3 }}
        />
      )}
      {options.map((o) => (
        <button
          key={o.value}
          data-v={o.value}
          role="tab"
          aria-selected={o.value === value}
          title={o.hint}
          onClick={() => onChange(o.value)}
          className={`relative z-10 flex h-full cursor-pointer items-center gap-1.5 rounded-full px-3.5 font-medium whitespace-nowrap transition-colors outline-none ${size === 'sm' ? 'text-[12.5px]' : 'text-[13px]'} ${o.value === value ? 'text-[var(--fg)]' : 'text-[var(--fg-2)] hover:text-[var(--fg)]'}`}
        >
          {o.icon && <Icon name={o.icon} size={size === 'sm' ? 14 : 15} />}
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Switch({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; description?: ReactNode; disabled?: boolean }) {
  return (
    <label className={`flex cursor-pointer items-start gap-3 ${disabled ? 'pointer-events-none opacity-50' : ''}`}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-[26px] w-[46px] shrink-0 cursor-pointer rounded-full transition-colors duration-300 outline-none ${checked ? 'bg-fenec' : 'bg-[var(--fill-2)]'}`}
      >
        <span className={`absolute top-[2px] left-[2px] h-[22px] w-[26px] rounded-full bg-white shadow-[0_2px_5px_rgba(0,0,0,0.25)] transition-transform duration-300 ease-[cubic-bezier(0.3,1.35,0.45,1)] ${checked ? 'translate-x-[16px]' : ''}`} />
      </button>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[13.5px] font-semibold">{label}</span>
        {description && <span className="text-[12.5px] leading-snug text-[var(--fg-3)]">{description}</span>}
      </span>
    </label>
  )
}

// Opção liga/desliga em cápsula: cinza desligada, laranja ligada.
export function Chip({ on, icon, label, count, onClick, tint }: { on: boolean; icon?: IconName; label: ReactNode; count?: number; onClick: () => void; tint?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-semibold whitespace-nowrap transition-all duration-200 outline-none active:scale-95 ${
        on ? 'border-transparent bg-[var(--accent-soft)] text-[var(--accent-text)]' : 'border-[var(--line)] text-[var(--fg-3)] hover:text-[var(--fg-2)]'
      }`}
    >
      {icon && <Icon name={icon} size={14} style={{ color: on ? tint : undefined }} />}
      {label}
      {count != null && <span className="tabular-nums opacity-70">{count}</span>}
    </button>
  )
}

// Barra de progresso segmentada (cada bloco acende ao completar).
export const ProgressBar = memo(function ProgressBar({ value, indeterminate, segments = 32, tone = 'fenec', height = 6 }: { value?: number | null; indeterminate?: boolean; segments?: number; tone?: 'fenec' | 'danger' | 'ok'; height?: number }) {
  const v = Math.max(0, Math.min(100, value ?? 0)) / 100
  const lit = v * segments
  const on = tone === 'danger' ? 'bg-[var(--danger)]' : tone === 'ok' ? 'bg-[var(--ok)]' : 'bg-fenec'
  return (
    <div className="flex gap-[2px]" style={{ height }} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={indeterminate ? undefined : Math.round(v * 100)}>
      {Array.from({ length: segments }, (_, i) => {
        const fill = indeterminate ? 0 : Math.max(0, Math.min(1, lit - i))
        return (
          <span key={i} className="relative flex-1 overflow-hidden rounded-[2px] bg-[var(--fill)]">
            {indeterminate ? (
              <span className={`seg-scan absolute inset-0 ${on}`} style={{ animationDelay: `${(i / segments) * 1.2}s` }} />
            ) : (
              fill > 0 && <span className={`absolute inset-0 ${on} transition-opacity duration-300`} style={{ opacity: fill < 1 ? 0.35 + fill * 0.65 : 1 }} />
            )}
          </span>
        )
      })}
    </div>
  )
})

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-grid h-5 min-w-5 place-items-center rounded-md border border-[var(--line)] bg-[var(--fill)] px-1.5 font-sans text-[11px] font-semibold text-[var(--fg-2)]">{children}</kbd>
}

/** Número que conta até o valor (suave, sem pular). */
export function CountUp({ value, className = '' }: { value: number; className?: string }) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    const start = performance.now()
    const a = from.current
    let raf = 0
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / 500)
      const v = Math.round(a + (value - a) * (1 - Math.pow(1 - k, 3)))
      setShown(v)
      from.current = v
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value])
  return <span className={`tabular-nums ${className}`}>{shown.toLocaleString('pt-BR')}</span>
}

// Folha modal de vidro: entra com mola, Esc fecha, o foco fica dentro.
export function Sheet({ open, onClose, children, label, width = 520 }: { open: boolean; onClose?: () => void; children: ReactNode; label: string; width?: number }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    const t = setTimeout(() => box.current?.querySelector<HTMLElement>('[data-autofocus], button:not([disabled])')?.focus(), 60)
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) onClose()
      if (e.key === 'Tab' && box.current) {
        const f = [...box.current.querySelectorAll<HTMLElement>('button:not([disabled]), input, [tabindex="0"]')]
        if (!f.length) return
        const first = f[0]
        const last = f[f.length - 1]
        if (e.shiftKey && document.activeElement === first) (last.focus(), e.preventDefault())
        else if (!e.shiftKey && document.activeElement === last) (first.focus(), e.preventDefault())
      }
    }
    window.addEventListener('keydown', key)
    return () => {
      clearTimeout(t)
      window.removeEventListener('keydown', key)
      prev?.focus?.()
    }
  }, [open, onClose])
  return (
    <div className={`fixed inset-0 z-[70] grid place-items-center p-6 transition-opacity duration-300 ${open ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
      <div className="absolute inset-0 bg-black/35 backdrop-blur-[6px]" onClick={onClose} />
      <div
        ref={box}
        role="dialog"
        aria-modal
        aria-label={label}
        className="glass relative max-h-full w-full overflow-auto rounded-[30px] p-7 transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.3,1.25,0.45,1)]"
        style={{ maxWidth: width, transform: open ? 'none' : 'translateY(24px) scale(0.94)', opacity: open ? 1 : 0 }}
      >
        {open && children}
      </div>
    </div>
  )
}

/** Aviso em linha (dica, alerta, perigo). */
export function Notice({ tone = 'info', icon, title, children, action }: { tone?: 'info' | 'warn' | 'danger' | 'ok'; icon?: IconName; title?: ReactNode; children?: ReactNode; action?: ReactNode }) {
  const c = { info: 'var(--accent-text)', warn: 'var(--warn)', danger: 'var(--danger)', ok: 'var(--ok)' }[tone]
  const ic = icon ?? ({ info: 'info', warn: 'warn', danger: 'warn', ok: 'check' } as const)[tone]
  return (
    <div className="flex items-start gap-3 rounded-2xl px-4 py-3" style={{ background: `color-mix(in srgb, ${c} 11%, transparent)` }}>
      <span className="mt-[1px] shrink-0" style={{ color: c }}>
        <Icon name={ic} size={18} />
      </span>
      <div className="min-w-0 flex-1 text-[13px] leading-relaxed text-[var(--fg-2)]">
        {title && <div className="font-semibold text-[var(--fg)]">{title}</div>}
        {children}
      </div>
      {action}
    </div>
  )
}

const TOAST_ICON = { ok: 'check', warn: 'warn', error: 'alert', info: 'info' } as const
const TOAST_COLOR = { ok: 'var(--ok)', warn: 'var(--warn)', error: 'var(--danger)', info: 'var(--color-fenec)' }

export function Toaster() {
  const toasts = useStore((s) => s.toasts)
  return (
    <div className="pointer-events-none fixed right-5 bottom-5 z-[80] flex w-[360px] flex-col gap-2.5" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="glass pop pointer-events-auto flex items-start gap-3 rounded-[20px] px-4 py-3.5">
          <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-white" style={{ background: TOAST_COLOR[t.tone] }}>
            <Icon name={TOAST_ICON[t.tone]} size={13} strokeWidth={2.6} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-semibold">{t.title}</div>
            {t.text && <div className="mt-0.5 text-[12.5px] leading-snug text-[var(--fg-2)]">{t.text}</div>}
            {t.action && (
              <button
                className="mt-2 cursor-pointer text-[12.5px] font-semibold text-[var(--accent-text)] hover:underline"
                onClick={() => {
                  t.action!.run()
                  dismiss(t.id)
                }}
              >
                {t.action.label} →
              </button>
            )}
          </div>
          <IconButton icon="x" label="Fechar aviso" size={24} onClick={() => dismiss(t.id)} />
        </div>
      ))}
    </div>
  )
}

/** Confete laranja, para os momentos bons (arquivos salvos, reparo concluído). */
export function burstConfetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const colors = ['#ff8a3d', '#ffb36b', '#ffd29b', '#ff6a1f', '#ffffff']
  for (let i = 0; i < 70; i++) {
    const el = document.createElement('span')
    el.className = 'confetti'
    const a = Math.random() * Math.PI * 2
    const r = 180 + Math.random() * 320
    el.style.setProperty('--dx', `${Math.cos(a) * r}px`)
    el.style.setProperty('--dy', `${Math.sin(a) * r + 160}px`)
    el.style.setProperty('--rot', `${Math.random() * 720 - 360}deg`)
    el.style.background = colors[i % colors.length]
    el.style.animationDelay = `${Math.random() * 0.12}s`
    document.body.appendChild(el)
    setTimeout(() => el.remove(), 1700)
  }
}

/** Atualiza --mx/--my para o brilho que segue o mouse (classe .spot). */
export function spotlight(e: React.PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`)
  e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`)
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between px-1">
      <h2 className="text-[12px] font-bold tracking-[0.06em] text-[var(--fg-3)] uppercase">{children}</h2>
      {action}
    </div>
  )
}
