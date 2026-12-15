// Fotografa cada tela da interface REAL do app (a demonstração em docs/demo, idêntica ao app)
// e anota onde fica cada botão. O vídeo usa essas posições para mover o cursor e o zoom.
//   npm run capturas   →  public/telas/*.png  +  src/telas.json
// Pré-requisito: cd ../frontend && npm run build:demo
import { createRequire } from 'node:module'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const DEMO = path.resolve(AQUI, '../../docs/demo')
const SAIDA = path.resolve(AQUI, '../public/telas')
const JSON_OUT = path.resolve(AQUI, '../src/telas.json')
const W = 1440
const H = 900
fs.mkdirSync(SAIDA, { recursive: true })
fs.mkdirSync(path.dirname(JSON_OUT), { recursive: true })

// servidor estático simples para a demonstração
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' }
const server = http.createServer((req, res) => {
  const f = path.join(DEMO, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'))
  if (!f.startsWith(DEMO) || !fs.existsSync(f)) return res.writeHead(404).end()
  res.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' })
  fs.createReadStream(f).pipe(res)
})
await new Promise((r) => server.listen(0, r))
const URL = `http://localhost:${server.address().port}/index.html`

const telas = {}
const browser = await chromium.launch()
const p = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 })
await p.addInitScript(() => {
  localStorage.setItem('rf-theme', 'dark')
  localStorage.setItem('rf-view', 'grid')
})

const caixa = async (loc) => {
  const b = await loc.first().boundingBox()
  if (!b) throw new Error('elemento não encontrado: ' + loc)
  return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]
}
const semAvisos = async () => {
  for (const x of await p.locator('[aria-label="Fechar aviso"]').all()) await x.click().catch(() => {})
  await p.waitForTimeout(350)
}
async function foto(nome, alvos = {}) {
  const t = {}
  for (const [k, loc] of Object.entries(alvos)) t[k] = await caixa(loc)
  await p.mouse.move(W - 2, H - 2) // tira o hover de cima dos botões
  await p.waitForTimeout(250)
  await p.screenshot({ path: path.join(SAIDA, `${nome}.png`) })
  telas[nome] = t
  console.log('📸', nome, Object.keys(t).join(', '))
}

await p.goto(URL)
await p.waitForTimeout(3000)

// ── Recuperar ──────────────────────────────────────────────
const sd = p.locator('text=Cartão SD SanDisk').locator('xpath=ancestor::button[1]')
await foto('inicio', { sd, profunda: p.locator('text=Verificação profunda').locator('xpath=ancestor::label[1] | ancestor::button[1]') })
await sd.click()
await p.waitForTimeout(700)
await foto('inicio-sd', { sd, procurar: p.locator('button:has-text("Procurar arquivos")') })

await p.click('button:has-text("Procurar arquivos")')
for (const [i, ms] of [[1, 1300], [2, 1700], [3, 1800]]) {
  await p.waitForTimeout(ms)
  await foto(`busca-${i}`, {
    ilha: p.locator('header').getByText(/^\d+%$/).locator('xpath=..'),
    achados: p.locator('text=Acabou de aparecer').locator('xpath=..'),
  })
}
await p.waitForSelector('text=Nova busca', { timeout: 30000 })
await p.waitForTimeout(2600)
await semAvisos()
const checks = p.locator('[role=checkbox]')
await foto('resultados', {
  filtros: p.locator('aside').first(),
  apagados: p.locator('aside').first().locator('text=Apagados'),
  c0: checks.nth(0), c1: checks.nth(1), c2: checks.nth(2),
  foto: p.locator('text=IMG_2141.JPG').first(),
})
for (const i of [0, 1, 2]) await checks.nth(i).click()
await p.locator('text=IMG_2141.JPG').first().click()
await p.waitForTimeout(1800)
await foto('resultados-marcados', {
  previa: p.locator('aside').last(),
  recuperar: p.locator('button:has-text("Recuperar")').last(),
})

await p.click('button:has-text("Recuperar") >> nth=-1')
await p.waitForTimeout(800)
await foto('salvar', { escolher: p.locator('text=Escolher pasta') })
await p.click('text=Escolher pasta')
await p.waitForTimeout(800)
await foto('salvar-pasta', {
  pasta: p.locator('text=Pasta de destino').locator('xpath=ancestor::*[contains(@class,"rounded")][1]'),
  salvar: p.locator('button:has-text("Salvar arquivos")'),
})
await p.click('button:has-text("Salvar arquivos")')
await p.waitForSelector('text=Abrir pasta', { timeout: 20000 })
await p.waitForTimeout(3500) // deixa o confete assentar
await foto('pronto', { abrir: p.locator('button:has-text("Abrir pasta")') })
await p.keyboard.press('Escape')
await p.waitForTimeout(400)

// ── Reparar ────────────────────────────────────────────────
await p.keyboard.press('Control+2')
await p.waitForTimeout(900)
await foto('reparar', { soltar: p.locator('text=Arraste os arquivos para cá').locator('xpath=ancestor::*[contains(@class,"dropzone")][1]') })
await p.click('text=Arraste os arquivos para cá')
await p.waitForTimeout(1500)
await semAvisos()
await foto('reparar-diagnostico', {
  problemas: p.locator('text=2 problemas').first(),
  referencia: p.locator('button:has-text("Referência"):visible').first(),
  reparar: p.locator('button:has-text("Reparar 4 arquivos")'),
})
await p.click('button:has-text("Referência"):visible')
await p.waitForTimeout(300)
await p.click('button:has-text("Reparar 4 arquivos")')
await p.waitForTimeout(4300)
await semAvisos()
await foto('reparar-pronto', {
  reparado: p.locator('text=Reparado').first(),
  mostrar: p.locator('[aria-label="Mostrar na pasta"]').first(),
})

// ── Imagem do disco ────────────────────────────────────────
await p.keyboard.press('Control+3')
await p.waitForTimeout(800)
await p.click('text=Cartão SD SanDisk')
await p.click('text=Escolher arquivo de destino')
await p.waitForTimeout(500)
await foto('imagem', { criar: p.locator('button:has-text("Criar imagem")') })
await p.click('button:has-text("Criar imagem")')
await p.waitForTimeout(5200)
await semAvisos()
await foto('imagem-pronta', { recuperar: p.locator('button:has-text("Recuperar a partir da imagem")') })

await browser.close()
server.close()
fs.writeFileSync(JSON_OUT, JSON.stringify({ largura: W, altura: H, telas }, null, 2) + '\n')
console.log('✔', Object.keys(telas).length, 'telas →', path.relative(process.cwd(), SAIDA))
