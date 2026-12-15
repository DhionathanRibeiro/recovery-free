// Números e textos no formato brasileiro.
export function fmtBytes(n: number): string {
  const u = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  while (Math.abs(n) >= 1024 && i < u.length - 1) {
    n /= 1024
    i++
  }
  return i === 0 ? `${Math.round(n)} B` : `${n.toLocaleString('pt-BR', { maximumFractionDigits: n < 10 ? 1 : 0 })} ${u[i]}`
}

export function fmtInt(n: number): string {
  return n.toLocaleString('pt-BR')
}

export function fmtDuration(s: number): string {
  s = Math.max(0, Math.round(s))
  if (s < 60) return `${s} s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} min ${String(s % 60).padStart(2, '0')} s`
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`
}

export function fmtDate(t: number | null): string {
  if (!t) return 'Data desconhecida'
  return new Date(t * 1000).toLocaleString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/** "1 arquivo", "3 arquivos". */
export function plural(n: number, one: string, many: string): string {
  return `${fmtInt(n)} ${n === 1 ? one : many}`
}

export function baseName(p: string): string {
  return p.split(/[\\/]/).pop() || p
}

export function dirName(p: string): string {
  const parts = p.split(/[\\/]/)
  parts.pop()
  return parts.join(p.includes('\\') ? '\\' : '/')
}
