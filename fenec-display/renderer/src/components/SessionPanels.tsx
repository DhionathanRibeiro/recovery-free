// Peças da sessão usadas nas duas janelas: chat e lista de transferências.
import { useEffect, useRef, useState } from 'react'

import { fenec } from '../api'
import { fmtBytes } from '../format'
import { Icon } from '../icons'
import { IconButton, ProgressBar } from '../ui'
import type { Transfer } from '../transfers'

export type ChatMsg = { from: 'me' | 'peer'; text: string; at: number }

export function Chat({ messages, onSend, peerName, compact }: { messages: ChatMsg[]; onSend: (text: string) => void; peerName: string; compact?: boolean }) {
  const [text, setText] = useState('')
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' })
  }, [messages.length])
  const submit = () => {
    const t = text.trim()
    if (!t) return
    onSend(t)
    setText('')
  }
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={list} className={`min-h-0 flex-1 space-y-2 overflow-y-auto ${compact ? 'px-1 py-2' : 'p-3'}`}>
        {!messages.length && <p className="py-6 text-center text-[12.5px] text-[var(--fg-3)]">Mande uma mensagem para {peerName}.</p>}
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.from === 'me' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[82%] rounded-2xl px-3 py-1.5 text-[13px] leading-snug break-words whitespace-pre-wrap select-text ${
                m.from === 'me' ? 'rounded-br-md bg-fenec text-white dark:text-fenec-ink' : 'rounded-bl-md bg-[var(--fill)]'
              }`}
            >
              {m.text}
              <div className={`mt-0.5 text-right text-[10px] ${m.from === 'me' ? 'opacity-70' : 'text-[var(--fg-3)]'}`}>{new Date(m.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</div>
            </div>
          </div>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
        className={`flex items-center gap-1.5 ${compact ? 'pt-2' : 'border-t border-[var(--line)] p-2.5'}`}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Escreva uma mensagem"
          aria-label="Mensagem"
          className="h-9 min-w-0 flex-1 rounded-full bg-[var(--fill)] px-3.5 text-[13px] outline-none placeholder:text-[var(--fg-3)] focus:ring-2 focus:ring-fenec/50"
        />
        <button type="submit" disabled={!text.trim()} aria-label="Enviar" className="grid size-9 shrink-0 place-items-center rounded-full bg-fenec text-white transition disabled:opacity-40 dark:text-fenec-ink">
          <Icon name="send" size={15} />
        </button>
      </form>
    </div>
  )
}

export function TransferList({ items, onCancel }: { items: Transfer[]; onCancel?: (tid: number) => void }) {
  if (!items.length) return null
  return (
    <div className="space-y-1">
      {items.map((t) => {
        const pct = t.size ? (t.done / t.size) * 100 : t.state === 'done' ? 100 : 0
        return (
          <div key={t.tid} className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 hover:bg-[var(--fill)]">
            <span className={`grid size-7 shrink-0 place-items-center rounded-lg ${t.state === 'error' ? 'bg-red-500/12 text-red-500' : 'bg-[var(--accent-soft)] text-[var(--accent-text)]'}`}>
              <Icon name={t.state === 'done' ? 'check' : t.state === 'error' ? 'alert' : t.dir === 'up' ? 'upload' : 'download'} size={14} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12.5px] font-medium">{t.name}</div>
              {t.state === 'running' || t.state === 'waiting' ? (
                <div className="mt-1">
                  <ProgressBar value={pct} indeterminate={t.state === 'waiting'} segments={18} />
                </div>
              ) : (
                <div className={`truncate text-[11px] ${t.state === 'error' ? 'text-red-500' : 'text-[var(--fg-3)]'}`}>
                  {t.state === 'done' ? `${fmtBytes(t.size) || '0 B'} · ${t.dir === 'up' ? 'enviado' : 'recebido'}` : t.state === 'cancelled' ? 'Cancelado' : t.error}
                </div>
              )}
            </div>
            {t.state === 'done' && t.path && t.dir === 'down' && <IconButton icon="folder" label="Mostrar na pasta" onClick={() => fenec.reveal(t.path!)} />}
            {(t.state === 'running' || t.state === 'waiting') && onCancel && <IconButton icon="x" label="Cancelar" onClick={() => onCancel(t.tid)} />}
          </div>
        )
      })}
    </div>
  )
}
