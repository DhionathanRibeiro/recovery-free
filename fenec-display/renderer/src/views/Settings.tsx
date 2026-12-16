import { useState, type ReactNode } from 'react'

import { fenec, fmtId, friendlyError, type Settings } from '../api'
import { notify, PageHead, useApp } from '../App'
import { Button, Segmented, Select, Surface, Switch } from '../ui'
import { PermToggles } from '../components/PermToggles'

type BoolKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings]

function Group({ title, children, note }: { title: string; children: ReactNode; note?: ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="mb-1.5 ml-4 text-[12px] font-medium text-[var(--fg-3)]">{title}</h2>
      <Surface className="divide-y divide-[var(--line)]">{children}</Surface>
      {note && <p className="mx-4 mt-1.5 text-[12px] text-[var(--fg-3)]">{note}</p>}
    </section>
  )
}

function Row({ title, desc, children }: { title: string; desc?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-[52px] items-center justify-between gap-6 px-4 py-2.5">
      <div className="min-w-0">
        <div className="text-[13.5px]">{title}</div>
        {desc && <div className="truncate text-[12px] text-[var(--fg-3)]">{desc}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

const INPUT = 'h-8 rounded-full bg-[var(--fill)] px-3.5 text-[13px] outline-none placeholder:text-[var(--fg-3)] focus:ring-2 focus:ring-fenec/50'

export function SettingsView() {
  const { settings: s, save, setSettings, dark, version, id, net, platform } = useApp()
  const [name, setName] = useState(s.name)
  const [server, setServer] = useState(s.server)
  const [testing, setTesting] = useState(false)
  const [pw, setPw] = useState<{ open: boolean; a: string; b: string }>({ open: false, a: '', b: '' })
  const [aclText, setAclText] = useState(s.acl.map(fmtId).join('\n'))
  const [turn, setTurn] = useState({ url: s.turnUrl, user: s.turnUser, pass: s.turnPass, stun: s.stun })

  const sw = (key: BoolKey, label: string, description: string) => (
    <div className="px-4 py-3">
      <Switch label={label} description={description} checked={s[key]} onChange={(v) => save({ [key]: v })} dark={dark} />
    </div>
  )
  const folder = (key: 'recordFolder' | 'filesFolder', title: string) => (
    <Row title={title} desc={s[key]}>
      <div className="flex gap-1.5">
        <Button kind="plain" size="sm" onClick={() => fenec.open(s[key])}>
          Abrir
        </Button>
        <Button
          size="sm"
          onClick={async () => {
            const f = await fenec.pickFolder()
            if (f) save({ [key]: f })
          }}
        >
          Alterar…
        </Button>
      </div>
    </Row>
  )

  const savePassword = async () => {
    if (pw.a.length < 6) return notify.error('Senha curta demais', { description: 'Use pelo menos 6 caracteres.' })
    if (pw.a !== pw.b) return notify.error('As senhas não conferem')
    try {
      setSettings(await fenec.setPassword(pw.a))
      setPw({ open: false, a: '', b: '' })
      notify.success('Senha definida', { description: 'Quem souber a senha entra sem você precisar aceitar.' })
    } catch (err) {
      notify.error('Não foi possível salvar', { description: friendlyError(err) })
    }
  }

  return (
    <div className="mx-auto max-w-[680px]">
      <PageHead title="Ajustes" />

      <Group title="Este computador">
        <Row title="Número" desc="É o que os outros digitam para acessar este computador.">
          <span className="font-mono text-[15px] font-semibold tracking-wide tabular-nums">{fmtId(id)}</span>
        </Row>
        <Row title="Nome" desc="Aparece para quem conecta e na rede local.">
          <input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== s.name && save({ name: name.trim() })} className={`${INPUT} w-[240px]`} />
        </Row>
        <Row title="Aparência">
          <Segmented<Settings['theme']>
            label="Aparência"
            value={s.theme}
            onChange={(theme) => save({ theme })}
            options={[
              { value: 'system', label: 'Automático' },
              { value: 'light', label: 'Claro' },
              { value: 'dark', label: 'Escuro' },
            ]}
          />
        </Row>
        {sw('openAtLogin', 'Abrir ao ligar o computador', 'Fica na bandeja, pronto para receber conexões.')}
        {sw('runInBackground', 'Continuar na bandeja ao fechar', 'Fechar a janela não impede que te acessem.')}
        {sw('notifications', 'Notificações', 'Avisa sobre pedidos de acesso e sessões iniciadas.')}
      </Group>

      <Group title="Segurança" note="Toda sessão é criptografada de ponta a ponta. A senha nunca passa pela rede: só uma prova de que ela é conhecida.">
        <Row title="Quem pode acessar este computador">
          <Segmented<Settings['access']>
            label="Acesso"
            value={s.access}
            onChange={(access) => save({ access })}
            options={[
              { value: 'ask', label: 'Quem eu aceitar' },
              { value: 'off', label: 'Ninguém' },
            ]}
          />
        </Row>
        <Row title="Senha de acesso não supervisionado" desc={s.hasPassword ? 'Definida: quem souber a senha entra sem você aceitar.' : 'Sem senha: cada conexão precisa do seu aceite.'}>
          <div className="flex gap-1.5">
            {s.hasPassword && (
              <Button kind="plain" size="sm" onClick={async () => setSettings(await fenec.setPassword(null))}>
                Remover
              </Button>
            )}
            <Button size="sm" onClick={() => setPw({ open: !pw.open, a: '', b: '' })}>
              {s.hasPassword ? 'Trocar…' : 'Definir…'}
            </Button>
          </div>
        </Row>
        {pw.open && (
          <div className="rise flex flex-wrap items-center gap-2 px-4 py-3">
            <input type="password" autoFocus placeholder="Nova senha" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} className={`${INPUT} w-[180px]`} />
            <input type="password" placeholder="Repita a senha" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && savePassword()} className={`${INPUT} w-[180px]`} />
            <Button kind="prominent" size="sm" onClick={savePassword}>
              Salvar senha
            </Button>
          </div>
        )}
        {s.hasPassword && (
          <div className="px-4 py-3">
            <div className="mb-2 text-[13.5px]">Quem entra com a senha pode usar</div>
            <PermToggles value={s.unattendedPerms} onChange={(unattendedPerms) => save({ unattendedPerms })} />
          </div>
        )}
        <div className="px-4 py-3">
          <div className="mb-0.5 text-[13.5px]">Ao aceitar um pedido, já vem marcado</div>
          <div className="mb-2 text-[12px] text-[var(--fg-3)]">Você ainda pode mudar na hora, e durante a sessão.</div>
          <PermToggles value={s.askPerms} onChange={(askPerms) => save({ askPerms })} />
        </div>
        {sw('aclEnabled', 'Só computadores da lista', 'Pedidos de qualquer outro número são recusados na hora.')}
        {s.aclEnabled && (
          <div className="rise px-4 py-3">
            <textarea
              value={aclText}
              onChange={(e) => setAclText(e.target.value)}
              onBlur={() => {
                const acl = [...new Set(aclText.replace(/[^\d\n,; ]/g, '').split(/[\n,;]+/).map((x) => x.replace(/\s+/g, '')).filter((x) => /^[1-9]\d{8}$/.test(x)))]
                setAclText(acl.map(fmtId).join('\n'))
                save({ acl })
              }}
              rows={3}
              placeholder={'Um número por linha\n123 456 789'}
              className="w-full resize-y rounded-2xl bg-[var(--fill)] px-3.5 py-2.5 font-mono text-[13px] outline-none placeholder:font-sans placeholder:text-[var(--fg-3)] focus:ring-2 focus:ring-fenec/50"
            />
          </div>
        )}
      </Group>

      <Group
        title="Rede"
        note={
          <>
            Na mesma rede, os computadores se acham sozinhos. Para acessar pela internet, os dois lados usam o mesmo servidor
            (rode <code className="rounded bg-[var(--fill)] px-1">node server/relay.js</code>, que vem junto com o código, em qualquer máquina com IP público).
          </>
        }
      >
        <Row title="Servidor na internet" desc={s.server ? net.endpoints.find((e) => !e.local)?.state === 'online' ? 'Conectado' : 'Sem resposta' : 'Nenhum: só rede local'}>
          <div className="flex gap-1.5">
            <input value={server} onChange={(e) => setServer(e.target.value)} placeholder="wss://servidor.exemplo.com" className={`${INPUT} w-[220px]`} />
            <Button
              size="sm"
              disabled={testing || server === s.server}
              onClick={async () => {
                if (!server.trim()) return save({ server: '' })
                setTesting(true)
                const r = await fenec.testServer(server)
                setTesting(false)
                if (r.ok) {
                  save({ server: server.trim() })
                  notify.success('Servidor conectado', { description: r.url })
                } else notify.error('Servidor não respondeu', { description: r.error })
              }}
            >
              {testing ? 'Testando…' : 'Salvar'}
            </Button>
          </div>
        </Row>
        {sw('discovery', 'Encontrar computadores na rede local', 'Mostra quem está por perto e conecta sem servidor.')}
        <Row title="Este computador na rede" desc={net.port ? `Porta ${net.port}${net.addresses.length ? ` · IP ${net.addresses.join(', ')}` : ''}` : 'Servidor local desligado'}>
          <span />
        </Row>
        <div className="px-4 py-3">
          <div className="mb-0.5 text-[13.5px]">Servidores STUN e TURN</div>
          <div className="mb-2 text-[12px] text-[var(--fg-3)]">O STUN acha o caminho direto entre redes. O TURN repassa a imagem quando não há caminho direto (redes muito fechadas).</div>
          <div className="grid grid-cols-2 gap-2">
            <input value={turn.stun} onChange={(e) => setTurn({ ...turn, stun: e.target.value })} placeholder="stun:stun.exemplo.com:3478" className={`${INPUT} col-span-2`} />
            <input value={turn.url} onChange={(e) => setTurn({ ...turn, url: e.target.value })} placeholder="turn:turn.exemplo.com:3478" className={`${INPUT} col-span-2`} />
            <input value={turn.user} onChange={(e) => setTurn({ ...turn, user: e.target.value })} placeholder="Usuário TURN" className={INPUT} />
            <input type="password" value={turn.pass} onChange={(e) => setTurn({ ...turn, pass: e.target.value })} placeholder="Senha TURN" className={INPUT} />
          </div>
          <div className="mt-2 flex justify-end">
            <Button size="sm" onClick={() => save({ stun: turn.stun, turnUrl: turn.url, turnUser: turn.user, turnPass: turn.pass }).then(() => notify.success('Rede salva'))}>
              Salvar
            </Button>
          </div>
        </div>
      </Group>

      <Group title="Sessões">
        <Row title="Qualidade da imagem">
          <Select
            label="Qualidade"
            value={s.quality}
            onChange={(v) => save({ quality: v as Settings['quality'] })}
            options={[
              ['quality', 'Melhor qualidade'],
              ['balanced', 'Equilibrada'],
              ['speed', 'Mais rápida'],
            ]}
          />
        </Row>
        <Row title="Tamanho da tela remota">
          <Select
            label="Exibição"
            value={s.viewMode}
            onChange={(v) => save({ viewMode: v as Settings['viewMode'] })}
            options={[
              ['fit', 'Ajustar à janela'],
              ['original', 'Tamanho original'],
              ['stretch', 'Esticar'],
            ]}
          />
        </Row>
        {sw('audio', 'Ouvir o som do outro computador', 'Quando o outro lado é Windows e liberou o som.')}
        {platform === 'darwin' && sw('swapCmdCtrl', 'Usar ⌘ como Ctrl', 'Em computadores Windows e Linux, ⌘C vira Ctrl+C.')}
        {folder('recordFolder', 'Gravações e capturas')}
        {folder('filesFolder', 'Arquivos recebidos')}
      </Group>

      <Group title="Sobre">
        <Row title="Fenec Display" desc={`Versão ${version} · gratuito e de código aberto (MIT)`}>
          <Button kind="plain" size="sm" icon="github" onClick={() => fenec.external('https://github.com/DhionathanRibeiro/recovery-free/tree/main/fenec-display')}>
            Código
          </Button>
        </Row>
      </Group>
    </div>
  )
}
