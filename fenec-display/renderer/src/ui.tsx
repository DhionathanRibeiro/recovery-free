// Kit de controles do Fenec, no espírito das diretrizes da Apple:
// - os controles são de vidro (Liquid Glass): botões, segmentados, menus, barra lateral, avisos;
// - o conteúdo usa superfícies sólidas agrupadas, como os Ajustes do macOS (vidro sobre vidro, não);
// - um único estilo por tipo de controle, sempre em cápsula, com um só destaque (laranja)
//   reservado à ação principal da tela e aos estados ligados.
import { memo, useEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react'
import { Select as SdkSelect, SelectContent, SelectItem, SelectLabel, SelectList, SelectTrigger, SelectValue } from '@ui-sdk/react/select'

import { GlassButton } from '@/components/liquid-glass/glass-button'
import { GlassPopupAnchor, GlassPopupSurface, useGlassPopup } from '@/components/liquid-glass/glass-popup'
import { GlassTabs } from '@/components/liquid-glass/glass-tabs'
import { Switch as LiquidSwitch } from '@/components/liquid-glass/controls/Switch'
import { Icon, type IconName } from './icons'

type Size = 'sm' | 'md' | 'lg'

const BTN_SIZE: Record<Size, string> = {
  sm: 'h-7 px-3 text-[12.5px] gap-1.5',
  md: 'h-8 px-3.5 text-[13px] gap-1.5',
  lg: 'h-10 px-5 text-[14px] gap-2',
}

const BTN_KIND = {
  // Ação principal: no máximo uma por tela.
  prominent: 'bg-fenec text-white hover:brightness-110 active:brightness-95 dark:text-fenec-ink',
  // Ações secundárias: preenchimento cinza do sistema.
  secondary: 'bg-[var(--fill)] text-[var(--fg)] hover:bg-[var(--fill-2)]',
  // Ações discretas em listas e barras.
  plain: 'text-[var(--fg-2)] hover:bg-[var(--fill)] hover:text-[var(--fg)]',
}

type ButtonProps = {
  kind?: keyof typeof BTN_KIND
  size?: Size
  icon?: IconName
  children?: ReactNode
} & ButtonHTMLAttributes<HTMLButtonElement>

const GLASS_SIZE = { sm: 'sm', md: 'sm', lg: 'md' } as const
const GLASS_FIT: Record<Size, string> = { sm: '!h-7 !px-3 !text-[12.5px]', md: '!px-3.5 !text-[13px]', lg: '!px-5 !text-[14px]' }

export function Button({ kind = 'secondary', size = 'md', icon, children, className = '', type = 'button', ...rest }: ButtonProps) {
  const ic = icon && <Icon name={icon} size={size === 'lg' ? 17 : 15} className="shrink-0" />
  // Principal: vidro tingido de laranja. Secundário: vidro claro, que deixa ver o que está atrás.
  if (kind !== 'plain') {
    const { onClick, disabled, title, 'aria-label': ariaLabel } = rest
    return (
      <GlassButton
        material={kind === 'prominent' ? 'tinted' : 'clear'}
        size={GLASS_SIZE[size]}
        icon={ic || undefined}
        iconPosition="start"
        type={type as 'button'}
        onClick={onClick as never}
        disabled={disabled}
        title={title}
        aria-label={ariaLabel}
        className={`!font-medium ${GLASS_FIT[size]} ${kind === 'prominent' ? 'bg-fenec text-white dark:text-fenec-ink' : ''} ${className}`}
      >
        {children}
      </GlassButton>
    )
  }
  return (
    <button
      type={type}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-medium whitespace-nowrap transition-[background-color,filter,color,transform] duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-fenec/60 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 ${BTN_SIZE[size]} ${BTN_KIND[kind]} ${className}`}
      {...rest}
    >
      {ic}
      {children}
    </button>
  )
}

export function IconButton({ icon, label, danger, glass, ...rest }: { icon: IconName; label: string; danger?: boolean; glass?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  if (glass)
    return (
      <GlassButton size="sm" title={label} aria-label={label} onClick={rest.onClick as never} className={`w-8 !px-0 ${danger ? 'hover:!text-red-500' : ''}`}>
        <Icon name={icon} size={16} className="shrink-0" />
      </GlassButton>
    )
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={`grid size-8 place-items-center rounded-full text-[var(--fg-2)] transition-colors outline-none hover:bg-[var(--fill)] focus-visible:ring-2 focus-visible:ring-fenec/60 ${danger ? 'hover:text-red-500' : 'hover:text-[var(--fg)]'}`}
      {...rest}
    >
      <Icon name={icon} size={16} />
    </button>
  )
}

// Controle segmentado: o item escolhido é uma lente de vidro que desliza entre as opções.
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  size = 'md',
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string; icon?: IconName }[]
  label: string
  size?: Size
}) {
  return (
    <GlassTabs<T>
      aria-label={label}
      size={size}
      value={value}
      onValueChange={onChange}
      highlightClassName="bg-white dark:bg-[#5a5a5e]"
      className="!bg-[var(--fill)]"
      options={options.map((o) => ({ value: o.value, label: o.label, icon: o.icon ? <Icon name={o.icon} size={15} /> : undefined }))}
    />
  )
}

// A chave do Liquid Glass (a mesma do site), em laranja. Ela desenha num canvas WebGL;
// sem WebGL2 (GPU bloqueada, drivers antigos) cai para uma chave em CSS no mesmo formato.
const HAS_WEBGL2 = (() => {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
})()

export function Switch({ checked, onChange, label, description, dark }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; dark: boolean }) {
  if (HAS_WEBGL2)
    return <LiquidSwitch key={String(dark)} label={label} description={description} checked={checked} onChange={onChange} color="#ff8a3d" theme={dark ? 'dark' : 'light'} />
  return (
    <label className="inline-flex cursor-pointer items-center gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-[50px] shrink-0 rounded-full transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-fenec/60 ${checked ? 'bg-fenec' : 'bg-[var(--fill-2)]'}`}
      >
        <span className={`absolute top-[2px] left-[2px] h-6 w-[30px] rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.2)] transition-transform duration-200 ease-out ${checked ? 'translate-x-[16px]' : ''}`} />
      </button>
      <span className="flex flex-col">
        <span className="text-[13px] font-medium text-neutral-900 dark:text-white">{label}</span>
        {description && <span className="text-[12px] text-neutral-500">{description}</span>}
      </span>
    </label>
  )
}

// Menu de opções: o mesmo Select do Liquid Glass (o do site). A lista nasce do próprio botão
// como uma gota de vidro, se estica por um "pescoço" que afina e se solta, e fecha com o
// movimento ao contrário. Teclado, busca por digitação e leitor de tela vêm do UI SDK.
export function Select({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: [string, string][]; label: string }) {
  const popup = useGlassPopup({ matchWidth: true })
  return (
    <SdkSelect value={value} onValueChange={(next: unknown) => next != null && onChange(String(next))}>
      <SelectLabel className="sr-only">{label}</SelectLabel>
      <SelectTrigger
        data-glass-host=""
        className="flex h-9 min-w-[160px] cursor-pointer items-center justify-between gap-3 rounded-full border border-black/10 bg-white/60 pr-3 pl-4 text-[13.5px] font-medium text-neutral-900 outline-none select-none focus-visible:ring-2 focus-visible:ring-fenec/60 dark:border-white/15 dark:bg-white/10 dark:text-white data-[glass-tone=dark]:text-white data-[glass-tone=light]:text-neutral-900"
      >
        <GlassPopupAnchor popup={popup} />
        <SelectValue />
        <Icon name="chevronDown" size={14} className="shrink-0 opacity-60" />
      </SelectTrigger>
      <SelectContent
        data-glass-popup=""
        data-glass-skip=""
        sideOffset={10}
        className="z-50 min-w-(--anchor-width) rounded-3xl p-1.5 text-[13.5px] text-neutral-900 outline-none dark:text-white data-[glass-tone=dark]:text-white data-[glass-tone=light]:text-neutral-900"
      >
        <GlassPopupSurface popup={popup} />
        <SelectList className="max-h-72 overflow-y-auto rounded-[18px] outline-none">
          {options.map(([v, l], i) => (
            <SelectItem
              key={v}
              value={v}
              style={{ '--glass-i': i } as CSSProperties}
              className="relative flex h-9 cursor-pointer items-center rounded-2xl px-3 font-medium outline-none select-none data-[highlighted]:bg-black/8 data-[selected]:font-semibold dark:data-[highlighted]:bg-white/12"
            >
              {l}
            </SelectItem>
          ))}
        </SelectList>
      </SelectContent>
    </SdkSelect>
  )
}

// Opção liga/desliga (extras de um download): vidro claro desligada, vidro laranja ligada.
export function Toggle({ on, icon, label, onClick }: { on: boolean; icon: IconName; label: string; onClick: () => void }) {
  return (
    <GlassButton
      key={on ? 'on' : 'off'}
      material={on ? 'tinted' : 'clear'}
      size="sm"
      aria-pressed={on}
      onClick={onClick}
      icon={<Icon name={on ? 'check' : icon} size={15} className="shrink-0" />}
      iconPosition="start"
      className={`!px-3.5 !text-[13px] !font-medium ${on ? 'bg-fenec text-white dark:text-fenec-ink' : ''}`}
    >
      {label}
    </GlassButton>
  )
}

// Superfície sólida de conteúdo.
export function Surface({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-[18px] bg-[var(--surface)] shadow-[0_0_0_0.5px_var(--line),0_1px_2px_rgba(0,0,0,0.04)] ${className}`}>{children}</div>
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between px-1">
      <h2 className="text-[13px] font-semibold text-[var(--fg-2)]">{children}</h2>
      {action}
    </div>
  )
}

// Barra de progresso segmentada (como um medidor de blocos): cada segmento acende ao completar.
// Indeterminada, um grupo de segmentos acesos varre a barra.
const SEGMENTS = 24
export const ProgressBar = memo(function ProgressBar({ value, indeterminate, segments = SEGMENTS, tone = 'fenec' }: { value?: number | null; indeterminate?: boolean; segments?: number; tone?: 'fenec' | 'danger' }) {
  const v = Math.max(0, Math.min(100, value ?? 0)) / 100
  const lit = v * segments
  const on = tone === 'danger' ? 'bg-red-500' : 'bg-fenec'
  return (
    <div className="flex h-[5px] gap-[2px]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={indeterminate ? undefined : Math.round(v * 100)}>
      {Array.from({ length: segments }, (_, i) => {
        const fill = indeterminate ? 0 : Math.max(0, Math.min(1, lit - i))
        return (
          <span key={i} className="relative flex-1 overflow-hidden rounded-[2px] bg-[var(--fill)]">
            {indeterminate ? (
              <span className={`seg-scan absolute inset-0 ${on}`} style={{ animationDelay: `${(i / segments) * 1.2}s` }} />
            ) : (
              fill > 0 && <span className={`absolute inset-0 ${on}`} style={{ opacity: fill < 1 ? 0.35 + fill * 0.65 : 1 }} />
            )}
          </span>
        )
      })}
    </div>
  )
})

// Segure para confirmar: substitui o "Tem certeza?" genérico. Segurando, uma barra segmentada
// vermelha enche; soltar antes desfaz. Funciona com mouse, toque e teclado (Espaço/Enter).
export function HoldButton({ children, done = 'Feito', onConfirm, ms = 1200 }: { children: ReactNode; done?: string; onConfirm: () => void | Promise<void>; ms?: number }) {
  const [p, setP] = useState(0)
  const [ok, setOk] = useState(false)
  const holding = useRef(false)
  const raf = useRef(0)
  const last = useRef(0)
  const step = (now: number) => {
    const dt = now - last.current
    last.current = now
    setP((v) => {
      const next = Math.max(0, Math.min(1, v + (holding.current ? dt / ms : -dt / 300)))
      if (next >= 1 && holding.current) {
        holding.current = false
        setOk(true)
        Promise.resolve(onConfirm()).finally(() => setTimeout(() => (setOk(false), setP(0)), 1600))
        return 1
      }
      if (next > 0 || holding.current) raf.current = requestAnimationFrame(step)
      return next
    })
  }
  const start = () => {
    if (ok) return
    holding.current = true
    last.current = performance.now()
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(step)
  }
  const stop = () => {
    holding.current = false
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  return (
    <button
      type="button"
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && start()}
      onKeyUp={stop}
      className="relative inline-flex h-8 min-w-[176px] items-center justify-center overflow-hidden rounded-full bg-[var(--fill)] px-4 text-[13px] font-medium outline-none select-none hover:bg-[var(--fill-2)] focus-visible:ring-2 focus-visible:ring-red-500/50"
    >
      {/* blocos vermelhos enchendo por trás do texto */}
      <span className="absolute inset-[3px] flex gap-[2px]" aria-hidden>
        {Array.from({ length: 14 }, (_, i) => (
          <span key={i} className="flex-1 rounded-[3px] bg-red-500 transition-opacity duration-75" style={{ opacity: ok ? 0.9 : Math.max(0, Math.min(1, p * 14 - i)) * 0.85 }} />
        ))}
      </span>
      <span className={`relative ${p > 0.45 || ok ? 'text-white' : ''}`}>{ok ? done : p > 0 ? 'Continue segurando…' : children}</span>
    </button>
  )
}

// Filtro de pontilhado (dither) em SVG, nas cores da marca: luminância + matriz de Bayer 4×4,
// limiar e as duas cores. Funciona até com imagens de outros sites (não lê os pixels).
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const BAYER_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4" shape-rendering="crispEdges">${BAYER.map((b, i) => {
    const g = Math.round(((b + 0.5) / 16) * 255)
    return `<rect x="${i % 4}" y="${Math.floor(i / 4)}" width="1" height="1" fill="rgb(${g},${g},${g})"/>`
  }).join('')}</svg>`,
)}`
export function DitherDefs() {
  return (
    <svg width="0" height="0" aria-hidden style={{ position: 'absolute' }}>
      <filter id="fenec-dither" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB" primitiveUnits="userSpaceOnUse">
        <feColorMatrix type="matrix" values="0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0 0 0 1 0" result="g" />
        <feImage href={BAYER_SVG} x="0" y="0" width="6" height="6" preserveAspectRatio="none" result="b0" style={{ imageRendering: 'pixelated' }} />
        <feTile in="b0" result="b" />
        <feComposite in="g" in2="b" operator="arithmetic" k1="0" k2="1" k3="1" k4="-0.5" result="t" />
        <feComponentTransfer in="t" result="bw">
          <feFuncR type="discrete" tableValues="0 1" />
          <feFuncG type="discrete" tableValues="0 1" />
          <feFuncB type="discrete" tableValues="0 1" />
        </feComponentTransfer>
        <feComponentTransfer in="bw">
          <feFuncR type="table" tableValues="0.16 1" />
          <feFuncG type="table" tableValues="0.07 0.70" />
          <feFuncB type="table" tableValues="0.03 0.42" />
        </feComponentTransfer>
      </filter>
    </svg>
  )
}

// Miniatura que "revela" conforme baixa: começa em pontilhado laranja e a imagem nítida entra da
// esquerda para a direita junto com o progresso (como uma foto revelando).
export const DitherThumb = memo(function DitherThumb({ src, progress, className = 'w-[96px]' }: { src: string | null; progress?: number | null; className?: string }) {
  const p = progress == null ? 100 : Math.max(0, Math.min(100, progress))
  return (
    <div className={`relative aspect-video shrink-0 overflow-hidden rounded-lg bg-[var(--fill)] ${className}`}>
      {src && (
        <>
          {p < 100 && <img src={src} alt="" referrerPolicy="no-referrer" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" style={{ filter: 'url(#fenec-dither)' }} />}
          <img src={src} alt="" referrerPolicy="no-referrer" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover transition-[clip-path] duration-300 ease-linear" style={{ clipPath: `inset(0 ${100 - p}% 0 0)` }} />
          {p > 0 && p < 100 && <span className="absolute inset-y-0 w-px bg-white/90 shadow-[0_0_8px_2px_rgba(255,179,107,.8)]" style={{ left: `${p}%` }} />}
        </>
      )}
    </div>
  )
})
