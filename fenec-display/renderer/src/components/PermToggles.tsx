import type { Perms } from '../api'
import type { IconName } from '../icons'
import { Toggle } from '../ui'

export const PERMS: { key: keyof Perms; label: string; icon: IconName }[] = [
  { key: 'control', label: 'Mouse e teclado', icon: 'mouse' },
  { key: 'clipboard', label: 'Área de transferência', icon: 'clipboard' },
  { key: 'files', label: 'Arquivos', icon: 'folder' },
  { key: 'audio', label: 'Som', icon: 'volume' },
]

export function PermToggles({ value, onChange }: { value: Perms; onChange: (p: Perms) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {PERMS.map((p) => (
        <Toggle key={p.key} on={value[p.key]} icon={p.icon} label={p.label} onClick={() => onChange({ ...value, [p.key]: !value[p.key] })} />
      ))}
    </div>
  )
}
