// Ajuda: o passo a passo, o que cada coisa faz, perguntas frequentes e o "sobre".
import { useRef, useState, type ReactNode } from 'react'

import { api } from '../api'
import { FoxLogo, type FoxLogoHandle } from '../components/FoxLogo'
import { Icon, type IconName } from '../icons'
import { set, useStore } from '../store'
import { Button, Kbd, SectionTitle } from '../ui'

export const REPO_URL = 'https://github.com/DhionathanRibeiro/recovery-free'

const GUIDES: { icon: IconName; title: string; when: string; steps: ReactNode[]; go?: 'recover' | 'repair' | 'image' }[] = [
  {
    icon: 'recover',
    title: 'Recuperar arquivos apagados ou perdidos',
    when: 'Apagou sem querer, formatou o cartão, ou ele diz “precisa ser formatado”.',
    go: 'recover',
    steps: [
      <>
        <b>Conecte</b> o cartão SD (com um leitor), pendrive ou HD. <b>Não grave nada nele</b> a partir de agora.
      </>,
      <>
        No Windows, abra o Fenec Recovery <b>como administrador</b> (o app avisa e reabre para você).
      </>,
      <>
        Em <b>Recuperar</b>, escolha o dispositivo e clique em <b>Procurar arquivos</b>. Deixe a verificação profunda ligada.
      </>,
      <>Acompanhe os arquivos aparecendo. Pode parar quando quiser — o que já foi achado fica salvo.</>,
      <>
        Marque o que quer de volta (veja a prévia à direita) e clique em <b>Recuperar</b>.
      </>,
      <>
        Escolha uma pasta em <b>outro disco</b> e pronto.
      </>,
    ],
  },
  {
    icon: 'wrench',
    title: 'Consertar arquivos que não abrem',
    when: 'A foto abre cinza ou pela metade, o vídeo não toca, o documento dá erro.',
    go: 'repair',
    steps: [
      <>
        Em <b>Reparar</b>, arraste os arquivos para a janela (ou clique para escolher).
      </>,
      <>Veja o diagnóstico de cada um.</>,
      <>
        Se pedir <b>referência</b>, escolha um arquivo bom do mesmo aparelho (outro vídeo do mesmo celular, na mesma resolução).
      </>,
      <>
        Clique em <b>Reparar</b>. A cópia consertada é salva como <i>nome_reparado</i>, sem mexer no original.
      </>,
    ],
  },
  {
    icon: 'disc',
    title: 'Cartão ou HD com defeito físico',
    when: 'Muito lento, faz barulho, desconecta sozinho ou mostra setores ilegíveis.',
    go: 'image',
    steps: [
      <>
        Em <b>Imagem do disco</b>, copie o dispositivo inteiro para um arquivo .img (o cartão é lido uma única vez).
      </>,
      <>
        Ao terminar, clique em <b>Recuperar a partir da imagem</b>. Toda a busca acontece na cópia, sem desgastar o cartão.
      </>,
    ],
  },
]

const GLOSSARY: [string, ReactNode][] = [
  ['Verificação rápida', 'Lê a tabela do sistema de arquivos (FAT32, exFAT, NTFS). Acha arquivos existentes e apagados com o nome e a pasta originais. Leva segundos.'],
  ['Verificação profunda', 'Lê o dispositivo inteiro procurando a “assinatura” de cada tipo de arquivo (todo JPEG começa com os mesmos bytes, todo MP4 tem “ftyp”…). Funciona até depois de formatar, mas os nomes originais se perdem (viram JPG_000001.jpg).'],
  [
    'Chance',
    <>
      <b style={{ color: 'var(--ok)' }}>boa</b>: área do arquivo intacta · <b style={{ color: 'var(--warn)' }}>média</b>: parte pode ter sido reutilizada ou o fim é incerto · <b style={{ color: 'var(--danger)' }}>baixa</b>: provavelmente sobrescrito.
    </>,
  ],
  ['Setores ilegíveis', 'Partes do dispositivo que não puderam ser lidas (defeito físico). Viram zeros no arquivo recuperado.'],
  ['Arquivo de referência', 'Um arquivo bom, do mesmo aparelho, de onde o reparo copia as informações que faltam no arquivo danificado (por exemplo, como o vídeo foi codificado).'],
]

const FAQ: [string, ReactNode][] = [
  ['O programa pode estragar meu cartão?', 'Não. O dispositivo de origem é aberto somente para leitura. Nada é gravado nele.'],
  ['Por que alguns arquivos recuperados não abrem?', 'Se a área foi sobrescrita por arquivos novos, os dados não existem mais. Arquivos fragmentados (comuns em HDs cheios) também podem sair incompletos na verificação profunda. Tente a aba Reparar.'],
  ['Funciona em SSD?', 'SSDs com TRIM apagam fisicamente os dados pouco depois da exclusão — a recuperação costuma ser impossível. Cartões SD e pendrives normalmente não fazem isso.'],
  ['Meus arquivos são enviados para algum lugar?', 'Nunca. O Fenec Recovery funciona 100% offline. Nada sai do seu computador.'],
  ['É gratuito mesmo?', 'Sim, para sempre. É software livre (GPL-3.0): qualquer pessoa pode usar, estudar, melhorar e compartilhar.'],
]

export function Help() {
  const info = useStore((s) => s.info)
  const fox = useRef<FoxLogoHandle>(null)
  return (
    <div className="absolute inset-0 overflow-y-auto">
      <div className="mx-auto flex max-w-[860px] flex-col gap-8 px-8 pt-4 pb-20">
        <header className="rise flex items-center gap-5">
          <button onClick={() => fox.current?.play('happy')} className="cursor-pointer" aria-label="Raposa">
            <FoxLogo ref={fox} size={64} idle />
          </button>
          <div>
            <h1 className="text-[30px] leading-tight font-bold tracking-[-0.02em]">Como posso ajudar?</h1>
            <p className="mt-1 text-[14px] text-[var(--fg-2)]">Escolha a situação que parece com a sua. Cada caminho tem poucos passos.</p>
          </div>
        </header>

        <section className="flex flex-col gap-3">
          {GUIDES.map((g, i) => (
            <Guide key={g.title} g={g} defaultOpen={i === 0} />
          ))}
        </section>

        <section>
          <SectionTitle>O que cada coisa quer dizer</SectionTitle>
          <div className="card divide-y divide-[var(--line)]">
            {GLOSSARY.map(([t, d]) => (
              <div key={t} className="grid gap-1 px-5 py-3.5 sm:grid-cols-[200px_1fr] sm:gap-5">
                <div className="text-[13.5px] font-semibold">{t}</div>
                <div className="text-[13px] leading-relaxed text-[var(--fg-2)]">{d}</div>
              </div>
            ))}
          </div>
        </section>

        <section>
          <SectionTitle>Perguntas frequentes</SectionTitle>
          <div className="card divide-y divide-[var(--line)]">
            {FAQ.map(([q, a]) => (
              <Faq key={q} q={q} a={a} />
            ))}
          </div>
        </section>

        <section>
          <SectionTitle>Atalhos</SectionTitle>
          <div className="card grid gap-x-8 gap-y-2.5 px-5 py-4 text-[13px] text-[var(--fg-2)] sm:grid-cols-2">
            {(
              [
                [['Ctrl', '1…4'], 'Trocar de aba'],
                [['Enter'], 'Começar a procurar'],
                [['Ctrl', 'F'], 'Buscar nos resultados'],
                [['Ctrl', 'A'], 'Marcar todos os visíveis'],
                [['Espaço'], 'Marcar o arquivo em foco'],
                [['← ↑ → ↓'], 'Andar pelos arquivos'],
              ] as [string[], string][]
            ).map(([keys, label]) => (
              <div key={label} className="flex items-center justify-between gap-3">
                <span>{label}</span>
                <span className="flex gap-1">
                  {keys.map((k) => (
                    <Kbd key={k}>{k}</Kbd>
                  ))}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="card flex flex-wrap items-center gap-5 p-6">
          <FoxLogo size={44} />
          <div className="min-w-0 flex-1">
            <div className="text-[16px] font-bold">
              Fenec <span className="text-fenec">Recovery</span> <span className="text-[13px] font-medium text-[var(--fg-3)]">versão {info?.version}</span>
            </div>
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--fg-2)]">
              Livre, gratuito e de código aberto (GPL-3.0) — feito para que ninguém precise pagar centenas de reais para ter as suas memórias de volta. Funciona 100% offline.
            </p>
          </div>
          <div className="flex gap-2">
            <Button kind="secondary" icon="github" onClick={() => api().open_url(REPO_URL)}>
              Código-fonte
            </Button>
            <Button kind="secondary" icon="heart" onClick={() => api().open_url(`${REPO_URL}/issues`)}>
              Sugerir melhoria
            </Button>
          </div>
        </section>
      </div>
    </div>
  )
}

function Guide({ g, defaultOpen }: { g: (typeof GUIDES)[number]; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className={`card overflow-hidden transition-shadow ${open ? 'shadow-[0_12px_30px_rgba(0,0,0,0.06)]' : ''}`}>
      <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full cursor-pointer items-center gap-4 px-5 py-4 text-left">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
          <Icon name={g.icon} size={21} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">{g.title}</span>
          <span className="block text-[12.5px] text-[var(--fg-3)]">{g.when}</span>
        </span>
        <Icon name="chevronDown" size={18} className={`shrink-0 text-[var(--fg-3)] transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
      </button>
      <div className={`reveal ${open ? 'reveal-open' : ''}`}>
        <div>
          <ol className="flex flex-col gap-2.5 px-5 pb-5 pl-[84px]">
            {g.steps.map((s, i) => (
              <li key={i} className="flex gap-3 text-[13.5px] leading-relaxed text-[var(--fg-2)]">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[var(--fill)] text-[11.5px] font-bold text-[var(--fg)]">{i + 1}</span>
                <span className="pt-0.5">{s}</span>
              </li>
            ))}
            {g.go && (
              <li className="pt-1">
                <Button kind="prominent" size="sm" iconEnd="arrowRight" onClick={() => set({ view: g.go! })}>
                  Começar agora
                </Button>
              </li>
            )}
          </ol>
        </div>
      </div>
    </div>
  )
}

function Faq({ q, a }: { q: string; a: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full cursor-pointer items-center gap-3 px-5 py-3.5 text-left text-[13.5px] font-semibold">
        <span className="flex-1">{q}</span>
        <Icon name="plus" size={16} className={`shrink-0 text-[var(--fg-3)] transition-transform duration-300 ${open ? 'rotate-45' : ''}`} />
      </button>
      <div className={`reveal ${open ? 'reveal-open' : ''}`}>
        <div>
          <p className="px-5 pb-4 text-[13px] leading-relaxed text-[var(--fg-2)]">{a}</p>
        </div>
      </div>
    </div>
  )
}
