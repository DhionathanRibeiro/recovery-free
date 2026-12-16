<p align="center">
  <img src="renderer/public/assets/icon.png" width="110" alt="Fenec Display">
</p>

<h1 align="center">Fenec Display</h1>

<p align="center">
  <b>Acesso remoto gratuito e de código aberto.</b><br>
  Veja e controle outro computador pelo número dele — para ajudar a família, atender um cliente ou usar o PC do escritório de casa.
</p>

<p align="center">
  <img src="docs/img/inicio.webp" width="860" alt="Tela inicial: a raposa no deserto, o número deste computador e o campo para conectar a outro">
</p>

<p align="center">
  <img src="docs/img/sessao.webp" width="560" alt="Sessão: a tela do outro computador com a barra de ferramentas">
  <img src="docs/img/pedido.webp" width="260" alt="Pedido de acesso com as permissões">
</p>

---

Irmão do [Fenec Download](https://github.com/DhionathanRibeiro/Fenec-Download) e do Fenec Recovery: a mesma raposa,
o mesmo deserto, os mesmos controles de vidro. Faz o trabalho que se espera de programas como o AnyDesk, sem conta, sem
licença e sem servidor de terceiros no meio.

## ✨ O que ele faz

| Recurso | Como funciona no Fenec Display |
|---|---|
| **Número do computador (ID)** | Cada computador tem um número fixo de 9 dígitos, gerado da sua chave secreta. Passe o número, a outra pessoa digita e conecta. |
| **Ver e controlar a tela** | Imagem em tempo real (WebRTC, até 30 qps), mouse, rolagem e teclado. Acentos, Ç e ABNT2 funcionam: as teclas vão por posição e o layout de lá interpreta. |
| **Aceitar ou recusar** | Quem é acessado vê um pedido com o nome e o número de quem chama, escolhe o que liberar e tem 60 s para aceitar. |
| **Permissões ao vivo** | Mouse e teclado, área de transferência, arquivos e som — liga e desliga durante a sessão, vale na hora. |
| **Acesso não supervisionado** | Defina uma senha e entre no seu computador sem ninguém do outro lado para aceitar. A senha nunca passa pela rede. |
| **Só visualizar** | Um clique e o controle vira apenas visualização. |
| **Área de transferência** | Copiou de um lado, cola do outro — nos dois sentidos. |
| **Arquivos** | Gerenciador de arquivos do outro computador: navegue nas pastas, baixe, envie, ou arraste arquivos para a janela. |
| **Chat** | Mensagens entre as duas pontas durante a sessão. |
| **Som** | Ouça o som do computador acessado (quando ele é Windows). |
| **Vários monitores** | Escolha qual tela do outro computador ver. |
| **Qualidade** | Melhor qualidade, equilibrada ou mais rápida; ajustar à janela, tamanho original ou esticar; tela cheia. |
| **Atalhos** | Alt+Tab, Win, Win+L, Ctrl+Shift+Esc, ⌘+Espaço e outros que o seu sistema não deixaria passar. |
| **Gravar e capturar** | Grave a sessão em vídeo (WebM) e salve capturas da tela remota (PNG). |
| **Contatos** | Catálogo de computadores com nome, observação, status online e senha guardada criptografada. |
| **Recentes** | Registro das sessões feitas e recebidas, com data e duração. |
| **Rede local sem configurar nada** | Os computadores da mesma rede se acham sozinhos e conectam direto, sem internet. Também dá para conectar pelo IP. |
| **Pela internet** | Os dois lados apontam para o mesmo servidor de sinalização — que você mesmo roda, em qualquer máquina, com um comando. |
| **Lista de permitidos** | Só os números da lista podem pedir acesso. |
| **Na bandeja** | Fechar a janela deixa o app na bandeja, pronto para receber conexões; pode abrir junto com o sistema. |
| **Tema claro e escuro** | Automático, claro ou escuro. |

<p align="center">
  <img src="docs/img/arquivos.webp" width="560" alt="Gerenciador de arquivos e chat durante a sessão">
  <img src="docs/img/senha.webp" width="260" alt="Senha de acesso não supervisionado">
</p>

## 🔒 Segurança

- **Criptografia de ponta a ponta.** Imagem, som, teclado, mouse, arquivos e chat vão direto de um computador ao outro
  por WebRTC (DTLS-SRTP). O servidor de sinalização só apresenta um computador ao outro e nunca vê o conteúdo.
- **Nada acontece sem permissão.** Sem senha definida, toda conexão precisa de alguém clicar em **Aceitar** do outro lado.
  Quem é acessado vê sempre um painel com quem está conectado, há quanto tempo, e o botão **Desconectar**.
- **A senha não trafega.** O computador acessado guarda só uma derivação *scrypt* da senha. A cada pedido ele manda um
  desafio aleatório e quem conecta responde com um HMAC dele — uma resposta gravada não serve de novo.
  5 erros em 10 minutos bloqueiam aquele número por 10 minutos.
- **O número não pode ser roubado.** Ele sai de uma chave secreta guardada no computador; o servidor recusa outra chave
  com o mesmo número.
- **Permissões conferidas nas duas pontas.** Mesmo que alguém altere o próprio app, o computador acessado só aplica
  mouse, teclado, arquivos e área de transferência que a pessoa liberou.

## ⬇️ Rodar

Precisa de [Node.js 22](https://nodejs.org).

```bash
cd fenec-display
npm install
npm start
```

Para gerar o instalador do seu sistema (Windows `.exe`, macOS `.dmg`, Linux `.AppImage`/`.deb`):

```bash
npm run dist
```

Para testar sozinho, abra um segundo "computador" na mesma máquina:

```bash
npx electron . --profile=teste
```

### Permissões por sistema

- **Windows:** nada a configurar. Janelas que pedem administrador (UAC) não recebem mouse e teclado de um programa comum.
- **macOS:** libere o Fenec Display em *Ajustes do Sistema › Privacidade e Segurança* em **Gravação de Tela** (para ser
  visto) e **Acessibilidade** (para ser controlado). O app avisa e leva até lá.
- **Linux:** funciona em sessões X11. Para ser controlado, instale o `xdotool` (`sudo apt install xdotool`).
  No Wayland a captura e o controle dependem do XWayland.

## 🌍 Acessar pela internet

Na mesma rede (casa, escritório) não precisa de nada. Para computadores em redes diferentes, os dois lados usam o
mesmo **servidor de sinalização**. Ele é minúsculo, não guarda nada além dos números já vistos, e roda em qualquer
máquina com IP público (uma VPS barata, um Raspberry Pi com a porta liberada no roteador…):

```bash
node server/relay.js --port 21118 --data ids.json
```

ou com Docker:

```bash
docker build -t fenec-display-server -f server/Dockerfile .
```

```bash
docker run -d --name fenec -p 21118:21118 -v fenec-dados:/dados fenec-display-server
```

Depois, em **Ajustes › Rede › Servidor na internet**, coloque `ws://seu-servidor:21118` (ou `wss://` atrás de um proxy
com HTTPS) nos dois computadores.

Redes muito fechadas (alguns 4G, redes corporativas) podem impedir o caminho direto entre os computadores. Nesses casos,
configure um servidor TURN (por exemplo o [coturn](https://github.com/coturn/coturn)) em **Ajustes › Rede**.

## 🧩 Como funciona

```
 Computador que acessa                 Servidor de sinalização                 Computador acessado
 ┌──────────────────┐   pedido, desafio,   ┌──────────────┐   pedido, desafio,   ┌──────────────────┐
 │ janela da sessão │ ───────────────────► │  relay.js    │ ───────────────────► │ pedido de acesso │
 │  (vídeo + barra) │ ◄─── oferta/ICE ──── │ (só combina) │ ◄─── oferta/ICE ──── │ captura da tela  │
 └────────┬─────────┘                      └──────────────┘                      └────────┬─────────┘
          │            imagem, som, mouse, teclado, arquivos, chat (WebRTC, criptografado)  │
          └─────────────────────────────────────────────────────────────────────────────────┘
```

| Parte | Arquivo |
|---|---|
| Servidor de sinalização (embutido em cada app e avulso) | `server/relay.js` |
| Processo principal: janelas, sessões, senha, permissões | `src/main/main.js` |
| Conexão com servidores e descoberta na rede local (UDP) | `src/main/signaling.js` |
| Mouse e teclado no computador acessado, sem módulos nativos | `src/main/input.js`, `src/main/keymap.js` |
| Senha não supervisionada (scrypt + desafio HMAC) | `src/main/auth.js` |
| Arquivos (listar, ler e gravar em pedaços) | `src/main/files.js` |
| Interface (React + Tailwind + Liquid Glass do Fenec Download) | `renderer/src/` |
| WebRTC, qualidade e estatísticas | `renderer/src/rtc.ts` |
| Transferência de arquivos | `renderer/src/transfers.ts` |

## 🧪 Testes

```bash
npm test        # servidor, senha, tabela de teclas
npm run e2e     # Linux com Xvfb: dois computadores virtuais conectados de verdade
```

O teste ponta a ponta abre dois Fenec Display, cada um com a sua tela virtual, conecta um no outro pela rede local e
confere: a imagem chega, o mouse remoto anda, a área de transferência atravessa (com acentos), o chat chega, um arquivo
baixado é idêntico ao original, a captura e a gravação são salvas, a senha errada é recusada e a certa entra.

## ⚠️ Limitações conhecidas

- **Ctrl+Alt+Del e telas de administrador (UAC) do Windows** precisam de um serviço do sistema; ainda não há.
- **Sem servidor público:** para acessar pela internet é preciso rodar um servidor de sinalização (veja acima).
- **Sem apps para celular** por enquanto.
- **Instaladores sem assinatura digital paga:** o Windows e o macOS vão avisar na primeira abertura.

## 📄 Licença

MIT. Os controles de vidro (`renderer/src/components/liquid-glass`) são de Bilal Abdullah Gürşen, também MIT.
