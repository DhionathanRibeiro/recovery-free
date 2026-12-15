// Roteiro do vídeo de instrução, em segundos. As cenas (Tutorial.tsx) e a trilha (scripts/trilha.mts)
// leem daqui, para cada clique, legenda e som cair no mesmo quadro.
// As posições dos botões vêm de telas.json, gerado a partir da interface real (npm run capturas).
import telasJson from './telas.json' with { type: 'json' }

export const FPS = 30
export const DURACAO = 67

export const TELA_L = telasJson.largura // 1440
export const TELA_A = telasJson.altura // 900

type Telas = typeof telasJson.telas
export type NomeTela = keyof Telas
type Caixa = [number, number, number, number]
export type Ponto = [number, number]
/** Um botão de uma tela ([tela, alvo]) ou um ponto qualquer da tela, em pixels da interface. */
export type Alvo = Ponto | readonly [NomeTela, string]

export function caixa(tela: NomeTela, alvo: string): Caixa {
  const c = (telasJson.telas[tela] as Record<string, number[]>)[alvo]
  if (!c) throw new Error(`alvo desconhecido: ${String(tela)}.${alvo}`)
  return c as Caixa
}
export function ponto(a: Alvo): Ponto {
  if (typeof a[0] === 'number') return a as Ponto
  const [x, y, w, h] = caixa(a[0] as NomeTela, a[1] as string)
  return [x + w / 2, y + h / 2]
}
const CENTRO: Ponto = [TELA_L / 2, TELA_A / 2]

// ── Blocos ────────────────────────────────────────────────
export const T = {
  intro: 0,
  regras: 4.5,
  app: 10.5,
  parte2: 43.6,
  extra: 55.8,
  fim: 61,
} as const

// ── Telas do app (troca com fusão curta) ──────────────────
export const TELAS: { t: number; tela: NomeTela }[] = [
  { t: 10.5, tela: 'inicio-sd' },
  { t: 18.0, tela: 'busca-1' },
  { t: 20.3, tela: 'busca-2' },
  { t: 22.4, tela: 'busca-3' },
  { t: 24.8, tela: 'resultados' },
  { t: 29.8, tela: 'resultados-marcados' },
  { t: 33.6, tela: 'salvar' },
  { t: 35.7, tela: 'salvar-pasta' },
  { t: 39.3, tela: 'pronto' },
  { t: 43.6, tela: 'reparar' },
  { t: 47.1, tela: 'reparar-diagnostico' },
  { t: 52.0, tela: 'reparar-pronto' },
  { t: 55.8, tela: 'imagem' },
  { t: 57.4, tela: 'imagem-pronta' },
]

// ── Capítulos (selo no canto e cartão de abertura) ─────────
export const CAPITULOS = [
  { t: 10.5, selo: 'Passo 1 de 4', titulo: 'Escolha onde os arquivos estavam' },
  { t: 18.0, selo: 'Passo 2 de 4', titulo: 'A raposa procura' },
  { t: 24.8, selo: 'Passo 3 de 4', titulo: 'Escolha o que quer de volta' },
  { t: 33.6, selo: 'Passo 4 de 4', titulo: 'Salve em outro disco' },
  { t: 43.6, selo: 'Reparar', titulo: 'Consertar arquivos que não abrem', cartao: true },
  { t: 55.8, selo: 'Extra', titulo: 'Cartão ou HD com defeito', cartao: true },
] as const

// ── Cursor ────────────────────────────────────────────────
// Chega ao alvo no instante t (o deslocamento ocupa até 0,9 s antes). clique: anel + som.
// arrasta: leva um arquivo junto (reparo).
export type Passo = { t: number; alvo: Alvo; clique?: boolean; arrasta?: boolean; some?: boolean }
export const CURSOR: Passo[] = [
  { t: 10.5, alvo: [760, 640] },
  { t: 12.2, alvo: ['inicio-sd', 'sd'], clique: true },
  { t: 14.6, alvo: ['inicio', 'profunda'] },
  { t: 17.6, alvo: ['inicio-sd', 'procurar'], clique: true },
  { t: 19.0, alvo: [1320, 860], some: true },
  { t: 25.6, alvo: [1320, 860] },
  { t: 26.4, alvo: ['resultados', 'apagados'], clique: true },
  { t: 27.6, alvo: ['resultados', 'c0'], clique: true },
  { t: 28.2, alvo: ['resultados', 'c1'], clique: true },
  { t: 28.8, alvo: ['resultados', 'c2'], clique: true },
  { t: 29.7, alvo: ['resultados', 'foto'], clique: true },
  { t: 31.2, alvo: [1250, 300] },
  { t: 33.3, alvo: ['resultados-marcados', 'recuperar'], clique: true },
  { t: 35.4, alvo: ['salvar', 'escolher'], clique: true },
  { t: 37.4, alvo: ['salvar-pasta', 'pasta'] },
  { t: 39.0, alvo: ['salvar-pasta', 'salvar'], clique: true },
  { t: 42.2, alvo: ['pronto', 'abrir'] },
  { t: 44.7, alvo: [1400, 870] },
  { t: 46.6, alvo: ['reparar', 'soltar'], arrasta: true },
  { t: 49.4, alvo: ['reparar-diagnostico', 'referencia'], clique: true },
  { t: 51.6, alvo: ['reparar-diagnostico', 'reparar'], clique: true },
  { t: 53.6, alvo: ['reparar-pronto', 'mostrar'] },
  { t: 57.1, alvo: ['imagem', 'criar'], clique: true },
  { t: 59.8, alvo: ['imagem-pronta', 'recuperar'], clique: true },
]
/** O arquivo arrastado no reparo aparece aqui e é solto no fim do passo com `arrasta`. */
export const ARRASTO = { pega: 44.7, solta: 46.6, nome: 'IMG_2154.JPG' }

// Marcas que surgem quando o cursor clica nas caixinhas (antes da tela já marcada).
export const MARCAS: { t: number; alvo: Alvo }[] = [
  { t: 27.6, alvo: ['resultados', 'c0'] },
  { t: 28.2, alvo: ['resultados', 'c1'] },
  { t: 28.8, alvo: ['resultados', 'c2'] },
]

// ── Câmera ────────────────────────────────────────────────
// zoom 1 = janela inteira. foco = ponto da interface que fica no centro.
export type Quadro = { t: number; zoom: number; foco: Alvo }
export const CAMERA: Quadro[] = [
  { t: 10.5, zoom: 1, foco: CENTRO },
  { t: 11.3, zoom: 1, foco: CENTRO },
  { t: 12.2, zoom: 1.75, foco: ['inicio-sd', 'sd'] },
  { t: 13.8, zoom: 1.75, foco: ['inicio-sd', 'sd'] },
  { t: 14.6, zoom: 1.65, foco: ['inicio', 'profunda'] },
  { t: 16.0, zoom: 1.65, foco: ['inicio', 'profunda'] },
  { t: 17.0, zoom: 1.45, foco: ['inicio-sd', 'procurar'] },
  { t: 17.7, zoom: 1.45, foco: ['inicio-sd', 'procurar'] },
  { t: 18.3, zoom: 1, foco: CENTRO },
  { t: 19.3, zoom: 1.4, foco: [720, 430] },
  { t: 21.8, zoom: 1.45, foco: [720, 470] },
  { t: 22.7, zoom: 1.75, foco: ['busca-3', 'ilha'] },
  { t: 24.0, zoom: 1.75, foco: ['busca-3', 'ilha'] },
  { t: 24.8, zoom: 1, foco: CENTRO },
  { t: 25.8, zoom: 1.6, foco: [330, 330] },
  { t: 26.8, zoom: 1.6, foco: [330, 330] },
  { t: 27.6, zoom: 1.7, foco: ['resultados', 'c1'] },
  { t: 29.2, zoom: 1.7, foco: ['resultados', 'c1'] },
  { t: 30.4, zoom: 1.7, foco: ['resultados-marcados', 'previa'] },
  { t: 32.4, zoom: 1.7, foco: ['resultados-marcados', 'previa'] },
  { t: 33.3, zoom: 1.35, foco: ['resultados-marcados', 'recuperar'] },
  { t: 33.9, zoom: 1, foco: CENTRO },
  { t: 34.6, zoom: 1, foco: CENTRO },
  { t: 35.4, zoom: 1.55, foco: ['salvar', 'escolher'] },
  { t: 36.3, zoom: 1.55, foco: ['salvar', 'escolher'] },
  { t: 37.0, zoom: 1.7, foco: ['salvar-pasta', 'pasta'] },
  { t: 38.3, zoom: 1.7, foco: ['salvar-pasta', 'pasta'] },
  { t: 39.0, zoom: 1.45, foco: ['salvar-pasta', 'salvar'] },
  { t: 39.7, zoom: 1, foco: CENTRO },
  { t: 40.5, zoom: 1.35, foco: [720, 440] },
  { t: 42.8, zoom: 1.35, foco: [720, 440] },
  { t: 43.6, zoom: 1, foco: CENTRO },
  { t: 46.9, zoom: 1, foco: CENTRO },
  { t: 47.8, zoom: 1.6, foco: ['reparar-diagnostico', 'problemas'] },
  { t: 48.8, zoom: 1.6, foco: ['reparar-diagnostico', 'problemas'] },
  { t: 49.4, zoom: 1.6, foco: ['reparar-diagnostico', 'referencia'] },
  { t: 50.8, zoom: 1.6, foco: ['reparar-diagnostico', 'referencia'] },
  { t: 51.6, zoom: 1.3, foco: ['reparar-diagnostico', 'reparar'] },
  { t: 52.3, zoom: 1, foco: CENTRO },
  { t: 53.1, zoom: 1.55, foco: ['reparar-pronto', 'reparado'] },
  { t: 55.0, zoom: 1.55, foco: ['reparar-pronto', 'reparado'] },
  { t: 55.8, zoom: 1, foco: CENTRO },
  { t: 56.5, zoom: 1.35, foco: ['imagem', 'criar'] },
  { t: 57.2, zoom: 1.35, foco: ['imagem', 'criar'] },
  { t: 57.8, zoom: 1, foco: CENTRO },
  { t: 58.7, zoom: 1.45, foco: [720, 480] },
  { t: 60.4, zoom: 1.45, foco: [720, 480] },
  { t: 61.0, zoom: 1.1, foco: CENTRO },
]

// ── Legendas ──────────────────────────────────────────────
export const LEGENDAS: { de: number; ate: number; texto: string }[] = [
  { de: 11.0, ate: 13.9, texto: 'Conecte o cartão e clique nele' },
  { de: 14.1, ate: 16.5, texto: 'Deixe a verificação profunda ligada' },
  { de: 16.6, ate: 18.0, texto: 'Clique em Procurar arquivos' },
  { de: 18.5, ate: 22.1, texto: 'Os arquivos aparecem enquanto a raposa procura' },
  { de: 22.3, ate: 24.6, texto: 'O progresso fica no topo, em qualquer aba' },
  { de: 25.2, ate: 27.2, texto: 'Filtre por apagados, fotos, vídeos ou pasta' },
  { de: 27.4, ate: 29.7, texto: 'Marque o que você quer de volta' },
  { de: 30.0, ate: 32.6, texto: 'Veja a prévia e a chance de recuperar' },
  { de: 32.7, ate: 33.7, texto: 'Clique em Recuperar' },
  { de: 34.1, ate: 36.4, texto: 'Escolha a pasta onde salvar' },
  { de: 36.5, ate: 39.1, texto: 'Sempre em OUTRO disco, nunca no mesmo cartão' },
  { de: 39.6, ate: 43.2, texto: 'Pronto! Seus arquivos voltaram 🎉' },
  { de: 44.6, ate: 47.0, texto: 'Arraste a foto, o vídeo ou o documento que não abre' },
  { de: 47.4, ate: 49.2, texto: 'O diagnóstico explica o que está errado' },
  { de: 49.3, ate: 51.4, texto: 'Vídeo? Indique um vídeo bom da mesma câmera' },
  { de: 51.5, ate: 52.2, texto: 'Clique em Reparar' },
  { de: 52.4, ate: 55.5, texto: 'Uma cópia consertada é criada, e o original fica intacto' },
  { de: 56.2, ate: 57.6, texto: 'Cartão lento ou com defeito? Copie-o uma única vez' },
  { de: 57.8, ate: 60.8, texto: 'Depois, recupere a partir da cópia, sem desgastar o cartão' },
]

// ── Comemorações ──────────────────────────────────────────
export const CONFETE = [39.3]
export const SININHOS = [39.4, 52.1, 57.5]

// Cenas de abertura e encerramento
export const REGRAS = {
  titulo: 4.8,
  cartoes: [5.4, 6.3, 7.2],
  saida: 10.1,
}
export const FINAL = {
  logo: 61.2,
  nome: 61.9,
  selos: 62.6,
  link: 63.4,
  orelhas: [62.2, 64.6],
}
export const INTRO = { logo: 0.35, orelhas: [1.5, 3.2], nome: 1.0, sub: 1.6 }
