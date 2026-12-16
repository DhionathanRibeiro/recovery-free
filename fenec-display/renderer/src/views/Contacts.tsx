import { useState } from 'react'

import { fenec, fmtId, friendlyError, type Contact } from '../api'
import { Empty, notify, PageHead, useApp } from '../App'
import { fmtDate } from '../format'
import { Icon } from '../icons'
import { Button, IconButton, Surface } from '../ui'

// Catálogo de endereços: computadores salvos, com nome, status e (opcional) a senha de acesso.
export function Contacts() {
  const { contacts, setContacts, online, connect, peers } = useApp()
  const [editing, setEditing] = useState<Partial<Contact> & { password?: string; previousId?: string } | null>(null)
  const [query, setQuery] = useState('')

  const lan = new Set(peers.map((p) => p.id))
  const list = contacts
    .filter((c) => !query || `${c.name} ${c.id} ${c.note ?? ''}`.toLowerCase().includes(query.toLowerCase().replace(/\s+/g, ' ')))
    .sort((a, b) => Number(online.has(b.id) || lan.has(b.id)) - Number(online.has(a.id) || lan.has(a.id)) || (b.lastConnected ?? 0) - (a.lastConnected ?? 0) || a.name.localeCompare(b.name))

  const save = async () => {
    if (!editing) return
    try {
      setContacts(
        await fenec.saveContact({
          id: String(editing.id || '').replace(/\s+/g, ''),
          name: editing.name || '',
          note: editing.note || '',
          password: editing.password === '' ? undefined : editing.password,
          previousId: editing.previousId,
        }),
      )
      setEditing(null)
    } catch (err) {
      notify.error('Não foi possível salvar', { description: friendlyError(err) })
    }
  }

  return (
    <div className="mx-auto max-w-[760px]">
      <PageHead title="Contatos" sub="Os computadores que você acessa com frequência.">
        <Button kind="prominent" icon="plus" onClick={() => setEditing({ id: '', name: '', note: '', password: '' })}>
          Adicionar
        </Button>
      </PageHead>

      {editing && (
        <Surface className="rise mb-6 p-5">
          <h2 className="mb-4 text-[15px] font-semibold">{editing.previousId ? 'Editar contato' : 'Novo contato'}</h2>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nome">
              <input autoFocus value={editing.name ?? ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="Notebook da Ana" className={INPUT} />
            </Field>
            <Field label="Número (ID)">
              <input
                value={fmtId(String(editing.id ?? '').replace(/\s+/g, ''))}
                onChange={(e) => setEditing({ ...editing, id: e.target.value.replace(/\D/g, '').slice(0, 9) })}
                placeholder="123 456 789"
                inputMode="numeric"
                className={`${INPUT} font-mono tracking-wide`}
              />
            </Field>
            <Field label="Observação">
              <input value={editing.note ?? ''} onChange={(e) => setEditing({ ...editing, note: e.target.value })} placeholder="Escritório, 2º andar" className={INPUT} />
            </Field>
            <Field label={editing.hasPassword ? 'Senha salva (deixe vazio para manter)' : 'Senha de acesso (opcional)'}>
              <input type="password" value={editing.password ?? ''} onChange={(e) => setEditing({ ...editing, password: e.target.value })} placeholder="••••••" className={INPUT} />
            </Field>
          </div>
          <p className="mt-3 text-[12px] text-[var(--fg-3)]">A senha fica guardada criptografada neste computador e entra sozinha ao conectar.</p>
          <div className="mt-4 flex justify-end gap-2">
            {editing.hasPassword && (
              <Button kind="plain" onClick={() => setEditing({ ...editing, password: null as unknown as string, hasPassword: false })}>
                Esquecer senha
              </Button>
            )}
            <Button kind="plain" onClick={() => setEditing(null)}>
              Cancelar
            </Button>
            <Button kind="prominent" onClick={save} disabled={!/^[1-9]\d{8}$/.test(String(editing.id ?? '').replace(/\s+/g, ''))}>
              Salvar
            </Button>
          </div>
        </Surface>
      )}

      {contacts.length > 4 && (
        <div className="mb-4 flex h-9 items-center gap-2 rounded-full bg-[var(--fill)] px-3.5">
          <Icon name="search" size={15} className="text-[var(--fg-3)]" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nome ou número" className="h-full flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-[var(--fg-3)]" />
        </div>
      )}

      {!contacts.length && !editing ? (
        <Empty title="Nenhum contato ainda" text="Salve os computadores que você acessa sempre, com nome e senha, para conectar com um clique.">
          <Button icon="plus" onClick={() => setEditing({ id: '', name: '', note: '', password: '' })}>
            Adicionar contato
          </Button>
        </Empty>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
          {list.map((c) => {
            const isOn = online.has(c.id) || lan.has(c.id)
            return (
              <Surface key={c.id} className="group rise relative flex flex-col p-4">
                <div className="mb-3 flex items-start gap-3">
                  <span className="relative grid size-10 shrink-0 place-items-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
                    <Icon name="monitor" size={19} />
                    <span className={`absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-[var(--surface)] ${isOn ? 'bg-green-500' : 'bg-[var(--fill-2)]'}`} title={isOn ? 'Online' : 'Offline ou desconhecido'} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-semibold">{c.name || 'Sem nome'}</div>
                    <div className="font-mono text-[12.5px] text-[var(--fg-3)] tabular-nums">{fmtId(c.id)}</div>
                  </div>
                  <div className="absolute top-2.5 right-2.5 flex rounded-full bg-[var(--surface)] opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                    <IconButton icon="edit" label="Editar" onClick={() => setEditing({ ...c, password: '', previousId: c.id })} />
                    <IconButton
                      icon="trash"
                      label="Remover"
                      danger
                      onClick={async () => {
                        setContacts(await fenec.removeContact(c.id))
                        notify('Contato removido', { description: c.name || fmtId(c.id) })
                      }}
                    />
                  </div>
                </div>
                {c.note && <p className="mb-3 line-clamp-2 text-[12.5px] text-[var(--fg-2)]">{c.note}</p>}
                <div className="mt-auto flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 truncate text-[11.5px] text-[var(--fg-3)]">
                    {c.hasPassword && <Icon name="key" size={12} />}
                    {c.lastConnected ? fmtDate(c.lastConnected) : c.hasPassword ? 'Senha salva' : 'Nunca acessado'}
                  </span>
                  <Button kind="prominent" size="sm" onClick={() => connect(c.id)}>
                    Conectar
                  </Button>
                </div>
              </Surface>
            )
          })}
        </div>
      )}
    </div>
  )
}

const INPUT = 'h-9 w-full rounded-xl bg-[var(--fill)] px-3 text-[13.5px] outline-none placeholder:text-[var(--fg-3)] focus:ring-2 focus:ring-fenec/50'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] font-medium text-[var(--fg-3)]">{label}</span>
      {children}
    </label>
  )
}
