// Teste ponta a ponta: dois "computadores" (perfis a e b), cada um com a sua tela virtual (Xvfb),
// conectados pela rede local. Confere imagem, mouse, área de transferência, chat, arquivos,
// captura, gravação e a senha de acesso não supervisionado. Rode com: npm run e2e (Linux).
const { _electron: electron } = require('playwright');
const path = require('path');
const fs = require('fs');
const assert = require('assert');
const APP = path.resolve(__dirname, '../..');
const OUT = process.env.E2E_OUT || fs.mkdtempSync(path.join(require('os').tmpdir(), 'fenec-e2e-'));
const EXE = require(path.join(APP, 'node_modules/electron'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch(profile, display) {
  const app = await electron.launch({ executablePath: EXE, args: [APP, `--profile=${profile}`, '--no-sandbox'], env: { ...process.env, DISPLAY: display, ELECTRON_ENABLE_LOGGING: '1', FENEC_DEBUG: process.env.FENEC_DEBUG || '' } });
  app.process().stdout.on('data', (d) => process.stdout.write(`[${profile}] ${d}`));
  app.process().stderr.on('data', (d) => { const s = String(d); if (!/dbus|Fontconfig|GPU|gles|viz|ALSA|libva|vaapi/i.test(s)) process.stdout.write(`[${profile}!] ${s}`) });
  const main = await app.firstWindow();
  main.on('pageerror', (e) => console.log(`[${profile} main ERROR]`, e.message, e.stack?.split('\n').slice(0, 4).join(' | ')));
  main.on('console', (m) => m.type() === 'error' && console.log(`[${profile} main console]`, m.text().slice(0, 3000)));
  await main.waitForLoadState('domcontentloaded');
  return { app, main };
}

async function windowWith(app, frag, timeout = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    for (const w of app.windows()) if (w.url().includes(frag)) return w;
    await sleep(200);
  }
  throw new Error('janela não apareceu: ' + frag);
}

(async () => {
  for (const p of ['a', 'b']) fs.rmSync(path.join(process.env.HOME, '.config', `Fenec Display-${p}`), { recursive: true, force: true });
  const A = await launch('a', ':91');
  const B = await launch('b', ':92');
  await sleep(2500);
  const aInit = await A.main.evaluate(() => window.fenec.init());
  const bInit = await B.main.evaluate(() => window.fenec.init());
  console.log('A id', aInit.id, 'net', JSON.stringify(aInit.net));
  console.log('B id', bInit.id, 'net', JSON.stringify(bInit.net));
  await A.main.evaluate(() => window.fenec.setSettings({ name: 'Computador A' }));
  await B.main.evaluate(() => window.fenec.setSettings({ name: 'Notebook B' }));
  await sleep(5000);
  const peersB = (await B.main.evaluate(() => window.fenec.init())).peers;
  console.log('B vê na rede:', JSON.stringify(peersB));
  await B.main.setViewportSize?.({ width: 1080, height: 720 });
  await B.main.screenshot({ path: `${OUT}/01-home.png` });

  // B conecta em A
  const r = await B.main.evaluate((id) => window.fenec.connect(id), aInit.id);
  console.log('connect', JSON.stringify(r));
  const viewer = await windowWith(B.app, '#view/');
  viewer.on('console', (m) => console.log('[viewer console]', m.type(), m.text()));
  viewer.on('pageerror', (e) => console.log('[viewer error]', e.message));
  viewer.on('crash', () => console.log('[viewer CRASH]'));
  await sleep(1500);
  await viewer.screenshot({ path: `${OUT}/02-esperando.png` });
  const host = await windowWith(A.app, '#host/');
  host.on('console', (m) => console.log('[host console]', m.type(), m.text()));
  host.on('pageerror', (e) => console.log('[host error]', e.message));
  await sleep(1200);
  await host.screenshot({ path: `${OUT}/03-pedido.png` });
  await host.getByRole('button', { name: 'Aceitar' }).click();

  // Espera a imagem chegar
  const t0 = Date.now();
  let vw = 0;
  while (Date.now() - t0 < 20000) {
    vw = await viewer.evaluate(() => document.querySelector('video')?.videoWidth || 0).catch(() => 0);
    if (vw) break;
    await sleep(300);
  }
  console.log('vídeo recebido, largura', vw, 'em', Date.now() - t0, 'ms');
  assert.ok(vw > 0, 'a imagem não chegou');
  await sleep(2500);
  await viewer.screenshot({ path: `${OUT}/04-sessao.png` });
  await host.screenshot({ path: `${OUT}/05-painel.png` });

  // Mouse: move o ponteiro remoto e confere com xdotool
  const box = await viewer.locator('video').boundingBox();
  await viewer.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.5);
  await sleep(150);
  await viewer.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.6);
  await sleep(600);
  const { execSync } = require('child_process');
  console.log('posição do mouse no X:', execSync('xdotool getmouselocation', { env: { ...process.env, DISPLAY: ':91' } }).toString().trim());

  // Área de transferência: B copia, volta para a sessão, e o texto chega em A
  await B.main.evaluate(() => window.fenec.writeClipboard('olá do B, com acentuação ç'));
  await B.main.focus('body').catch(() => {});
  await B.app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('#view/')); w.blur(); w.focus(); });
  await sleep(1500);
  const clipA = await A.app.evaluate(({ clipboard }) => clipboard.readText());
  console.log('área de transferência em A:', JSON.stringify(clipA));
  assert.strictEqual(clipA, 'olá do B, com acentuação ç');

  await viewer.screenshot({ path: `${OUT}/04b-depois-clip.png` });
  // Chat
  await viewer.getByRole('button', { name: 'Chat' }).click();
  await viewer.getByLabel('Mensagem').fill('Oi! Sou o B.');
  await viewer.getByLabel('Mensagem').press('Enter');
  await sleep(800);
  await host.getByText('Chat (1)').click().catch(() => {});
  await sleep(500);
  const hostChat = await host.getByText('Oi! Sou o B.').count();
  console.log('chat chegou no host:', hostChat > 0);
  assert.ok(hostChat > 0, 'o chat não chegou');

  // Arquivos: lista a pasta pessoal de A e baixa um arquivo
  const TESTE = path.join(process.env.HOME, 'fenec-teste.txt');
  fs.writeFileSync(TESTE, 'conteúdo de teste '.repeat(20000));
  await viewer.getByRole('button', { name: 'Arquivos' }).click();
  await sleep(1500);
  await viewer.screenshot({ path: `${OUT}/06-arquivos.png` });
  const row = viewer.locator('div.group', { hasText: 'fenec-teste.txt' }).first();
  await row.hover();
  await row.getByRole('button', { name: 'Baixar' }).click();
  await sleep(2500);
  const dl = path.join(await B.app.evaluate(({ app }) => app.getPath('downloads')), 'Fenec Display');
  const newest = fs.readdirSync(dl).filter((f) => f.startsWith('fenec-teste')).map((f) => path.join(dl, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
  const same = !!newest && fs.readFileSync(newest).equals(fs.readFileSync(TESTE));
  console.log('download ok:', same, newest);
  assert.ok(same, 'o arquivo baixado não confere');
  fs.rmSync(newest);
  fs.rmSync(TESTE);
  await viewer.screenshot({ path: `${OUT}/07-transferencia.png` });

  // Estatísticas

  // Captura e gravação
  const recDir = path.join(await B.app.evaluate(({ app }) => app.getPath('videos')), 'Fenec Display');
  const before = new Set(fs.existsSync(recDir) ? fs.readdirSync(recDir) : []);
  await viewer.getByRole('button', { name: 'Capturar a tela' }).click();
  await viewer.getByRole('button', { name: 'Gravar a sessão' }).click();
  await sleep(3000);
  await viewer.screenshot({ path: `${OUT}/07b-gravando.png` });
  await viewer.getByRole('button', { name: 'Parar gravação' }).click();
  await sleep(1500);
  const fresh = fs.readdirSync(recDir).filter((f) => !before.has(f));
  console.log('captura e gravação:', JSON.stringify(fresh.map((f) => `${f} (${fs.statSync(path.join(recDir, f)).size} bytes)`)));
  assert.ok(fresh.some((f) => f.endsWith('.png')) && fresh.some((f) => f.endsWith('.webm')), 'faltou a captura ou a gravação');
  for (const f of fresh) fs.rmSync(path.join(recDir, f));

  // Desconectar
  await viewer.getByRole('button', { name: 'Desconectar' }).click();
  await sleep(1500);
  await viewer.screenshot({ path: `${OUT}/08-fim.png` });

  // Senha de acesso não supervisionado
  await A.main.evaluate(() => window.fenec.setPassword('segredo123'));
  await viewer.evaluate(() => { window.fenec.window.close() }).catch(() => {});
  await sleep(500);
  await B.main.evaluate((id) => window.fenec.connect(id), aInit.id);
  const viewer2 = await windowWith(B.app, '#view/');
  await sleep(1500);
  await viewer2.getByLabel('Senha de acesso').fill('errada');
  await viewer2.getByRole('button', { name: 'Entrar' }).click();
  await sleep(1200);
  const wrong = (await viewer2.getByText('Senha incorreta').count()) > 0;
  console.log('senha errada avisada:', wrong);
  assert.ok(wrong, 'a senha errada não foi recusada');
  await viewer2.screenshot({ path: `${OUT}/09-senha.png` });
  await viewer2.getByLabel('Senha de acesso').fill('segredo123');
  await viewer2.getByRole('button', { name: 'Entrar' }).click();
  const t1 = Date.now();
  let vw2 = 0;
  while (Date.now() - t1 < 20000) {
    vw2 = await viewer2.evaluate(() => document.querySelector('video')?.videoWidth || 0).catch(() => 0);
    if (vw2) break;
    await sleep(300);
  }
  console.log('entrou com senha, vídeo:', vw2);
  assert.ok(vw2 > 0, 'não entrou com a senha certa');
  await sleep(1000);
  await viewer2.getByRole('button', { name: 'Desconectar' }).click();
  await sleep(800);

  // Telas da janela principal
  await B.main.bringToFront();
  for (const [i, tab, n] of [['10', 'Contatos', 2], ['11', 'Recentes', 3], ['12', 'Ajustes', 4]]) {
    await B.main.keyboard.press(`Control+${n}`);
    await sleep(700);
    await B.main.screenshot({ path: `${OUT}/${i}-${tab.toLowerCase()}.png`, fullPage: false });
  }
  await B.main.evaluate(() => window.fenec.setSettings({ theme: 'dark' }));
  await B.main.keyboard.press('Control+1');
  await sleep(1200);
  await B.main.screenshot({ path: `${OUT}/13-escuro.png` });
  await A.app.close();
  await B.app.close();
  console.log('FIM · capturas em', OUT);
})().catch(async (e) => {
  console.error('ERRO', e);
  process.exit(1);
});
