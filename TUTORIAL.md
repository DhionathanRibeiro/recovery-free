<p align="center">
  <img src="assets/icon.png" width="96" alt="Fenec Recovery">
</p>

<h1 align="center">Tutorial do Fenec Recovery</h1>

<p align="center">
  Do “perdi minhas fotos” ao “voltaram!” em 4 passos, e como consertar arquivos que não abrem.<br>
  <a href="README.md">Voltar ao início</a> ·
  <a href="https://github.com/DhionathanRibeiro/recovery-free/releases/latest"><b>⬇️ Baixar</b></a> ·
  <a href="https://dhionathanribeiro.github.io/recovery-free/demo/"><b>▶️ Treinar na demonstração</b></a>
</p>

<p align="center">
  <a href="https://github.com/DhionathanRibeiro/recovery-free/blob/claude/busy-carson-oicu1q/docs/video/fenec-recovery-tutorial.mp4"><img src="docs/video/capa-play.webp" width="860" alt="Assista ao vídeo de instrução"></a><br>
  <sub>▶️ <a href="https://github.com/DhionathanRibeiro/recovery-free/blob/claude/busy-carson-oicu1q/docs/video/fenec-recovery-tutorial.mp4"><b>Vídeo de instrução</b></a> (1 min) · <a href="docs/video/fenec-recovery-tutorial-vertical.mp4">vertical</a></sub>
</p>

<p align="center">
  <img src="docs/img/tutorial/tour.webp" width="860" alt="Tour animado pelo Fenec Recovery">
</p>

> 💡 Quer treinar sem medo? A [demonstração no navegador](https://dhionathanribeiro.github.io/recovery-free/demo/)
> é idêntica ao app, mas usa dados de exemplo. Nada do seu computador é lido.

## Sumário

- [Antes de começar: 3 regras de ouro](#antes-de-começar-3-regras-de-ouro)
- [Instalar e abrir](#instalar-e-abrir)
- [Parte 1: recuperar arquivos apagados ou perdidos](#parte-1-recuperar-arquivos-apagados-ou-perdidos)
- [Parte 2: consertar arquivos que não abrem](#parte-2-consertar-arquivos-que-não-abrem)
- [Parte 3: cartão ou HD com defeito](#parte-3-cartão-ou-hd-com-defeito)
- [Atalhos de teclado](#atalhos-de-teclado)
- [Se algo der errado](#se-algo-der-errado)

---

## Antes de começar: 3 regras de ouro

| | Regra | Por quê |
|---|---|---|
| 🛑 | **Pare de usar** o cartão ou disco onde os arquivos estavam | Cada foto ou arquivo novo pode ser gravado por cima dos antigos |
| 🚫 | **Não formate**, mesmo que o Windows peça (“É preciso formatar…” → **Cancelar**) | Formatar não apaga as fotos, mas tudo o que vier depois apaga |
| 💾 | Salve o que recuperar em **outro disco** (ex.: o HD do computador) | Salvar no mesmo cartão sobrescreve o que você ainda está tentando salvar |

O Fenec Recovery **só lê** o cartão ou disco de origem e nunca grava nada nele.

## Instalar e abrir

1. Baixe o arquivo do seu sistema em **[Releases](https://github.com/DhionathanRibeiro/recovery-free/releases/latest)**.
2. Abra:
   - **Windows 10/11**: `FenecRecovery-Windows.exe`.
     - Se aparecer *“O Windows protegeu o computador”*, clique em **Mais informações → Executar assim mesmo**. Isso aparece porque o app ainda não tem assinatura digital paga.
     - Depois clique em **Sim** no pedido de administrador.
   - **macOS**: descompacte o `.zip`, clique com o **botão direito** em *FenecRecovery* → **Abrir** → **Abrir**.
   - **Linux**: `chmod +x FenecRecovery-Linux && sudo -E ./FenecRecovery-Linux`.

> **Por que administrador?** Para ler o cartão **setor por setor**, inclusive as áreas onde estão os arquivos
> apagados. Sem essa permissão o app ainda abre, mas só consegue ler arquivos de imagem de disco (`.img`).

---

## Parte 1: recuperar arquivos apagados ou perdidos

Serve para fotos apagadas sem querer, cartões formatados, o “cartão pede para formatar”, pendrives que sumiram
com tudo e HDs com partição perdida. A barra no topo mostra sempre em que passo você está.

### Passo 1: escolha onde os arquivos estavam

<img src="docs/img/tutorial/01-escolher-local.webp" width="860" alt="Passo 1: escolher o cartão">

1. **Clique no cartão, pendrive ou HD.** Conecte o cartão com um leitor USB e ele aparece na lista. Não achou? Clique em *Atualizar lista*.
2. **Deixe a verificação profunda ligada.** Ela procura arquivo por arquivo, mesmo depois de formatar.
3. **Clique em Procurar arquivos** ou aperte `Enter`.

### Passo 2: a raposa procura

<img src="docs/img/tutorial/02-procurando.webp" width="860" alt="Passo 2: procurando arquivos">

1. **O progresso fica no topo**, em qualquer aba. Pode olhar outras telas enquanto espera.
2. **Porcentagem e tempo restante** são atualizados ao vivo. A contagem por tipo mostra o que já foi encontrado: fotos, vídeos, documentos…
3. **Os arquivos aparecem enquanto a busca acontece.** Já viu o que queria? Pode **parar** e ver o que foi encontrado até ali.

> **Rápida × profunda:**
> - A **rápida** lê o “índice” do cartão (FAT32, exFAT ou NTFS) e acha arquivos apagados com o **nome e a pasta originais**.
> - A **profunda** varre o cartão inteiro procurando a “assinatura” de cada tipo de arquivo. Funciona até em cartão formatado ou corrompido, mas os nomes viram `JPG_000001.jpg` etc.

### Passo 3: escolha o que quer de volta

<img src="docs/img/tutorial/03-resultados.webp" width="860" alt="Passo 3: resultados com miniaturas">

1. **Filtre** por situação:
   - *Apagados*;
   - *Ainda no dispositivo*;
   - *Achados por assinatura*.

   Também dá para filtrar por tipo (fotos, vídeos…) ou por pasta (`DCIM`, `WhatsApp`…). Para buscar pelo nome, use `Ctrl + F`.
2. **Marque** os arquivos clicando no círculo. Também funciona com `Espaço`, ou `Ctrl + A` para marcar todos.
3. **Clique num arquivo para ver a prévia** grande e a **chance de recuperar**:
   - 🟢 boa: o arquivo está inteiro;
   - 🟡 média: talvez falte um pedaço;
   - 🔴 baixa: a área provavelmente já foi sobrescrita.
4. Clique em **Recuperar**.

### Passo 4: salve em outro disco

<img src="docs/img/tutorial/04-salvar.webp" width="860" alt="Passo 4: escolher a pasta de destino">

1. **Escolha uma pasta em outro disco.** Se você escolher o mesmo cartão de onde os arquivos vieram, o app mostra um **alerta vermelho** antes de qualquer estrago.
2. Clique em **Salvar arquivos**. Com *Manter as pastas originais* ligado, a estrutura do cartão é recriada (ex.: `DCIM/100CANON`).

<img src="docs/img/tutorial/05-pronto.webp" width="860" alt="Pronto! Seus arquivos voltaram">

Pronto, seus arquivos voltaram! 🎉 Clique em **Abrir pasta** para vê-los. Algum arquivo recuperado não abre?
Passe para a Parte 2.

---

## Parte 2: consertar arquivos que não abrem

Serve para fotos cinzas, cortadas ou que dão erro, vídeos que não tocam (a câmera desligou durante a gravação)
e documentos do Word, Excel ou PDF que “estão corrompidos”. O app cria uma **cópia consertada**; o **original
fica intacto**.

### Passo 1: arraste os arquivos

<img src="docs/img/tutorial/06-reparar-escolher.webp" width="860" alt="Reparar: arraste os arquivos">

1. Na aba **Reparar** (`Ctrl + 2`), **arraste** as fotos, vídeos ou documentos para qualquer lugar da janela, ou clique para escolher. Pode mandar vários de uma vez.

| Tipo | O que o app conserta |
|---|---|
| Fotos JPEG | cabeçalho destruído, foto cortada, lixo no fim do arquivo |
| PNG e GIF | blocos danificados, CRC inválido |
| Vídeos MP4/MOV | gravação interrompida (bateria acabou, câmera desligou) |
| PDF | índice (*xref*) quebrado, arquivo cortado |
| Word, Excel, PowerPoint | DOCX, XLSX e PPTX que “não abrem” |

### Passo 2: veja o diagnóstico e repare

<img src="docs/img/tutorial/07-reparar-diagnostico.webp" width="860" alt="Reparar: diagnóstico">

1. **O diagnóstico explica o que está errado** em cada arquivo. Clique na setinha para ver os detalhes.
2. **Vídeo interrompido ou foto sem cabeçalho?** Clique em **Referência** e escolha um arquivo **bom**, gravado pelo **mesmo aparelho** e com as **mesmas configurações** (resolução, FPS). O app copia dele a “receita” que falta.
3. Clique em **Reparar**.

<img src="docs/img/tutorial/08-reparar-pronto.webp" width="860" alt="Reparar: resultado">

1. A **cópia consertada** é salva ao lado do original como `nome_reparado.ext`. O original não é tocado.
2. Use **Abrir** ou **Mostrar na pasta**. Se não deu certo, o app explica por quê e o que tentar.

---

## Parte 3: cartão ou HD com defeito

Use quando o cartão está **lento**, **desconecta sozinho**, faz **barulho** (HD) ou dá **erro de leitura**. Cada
leitura pode piorar o defeito, então a ideia é copiá-lo **uma única vez** e trabalhar na cópia.

<img src="docs/img/tutorial/09-imagem-disco.webp" width="860" alt="Imagem do disco">

1. Na aba **Imagem do disco** (`Ctrl + 3`), escolha o dispositivo com problema.
2. Escolha onde salvar a cópia (`.img`). Ela precisa de um disco com **espaço livre igual ao tamanho do cartão**.
3. Clique em **Criar imagem**. Setores ilegíveis são pulados e preenchidos com zeros, e a cópia continua.
4. Ao terminar, clique em **Recuperar a partir da imagem**: a busca da Parte 1 acontece na cópia, com calma e sem risco.

---

## Atalhos de teclado

| Atalho | O que faz |
|---|---|
| `Ctrl + 1` … `Ctrl + 4` | Recuperar · Reparar · Imagem do disco · Ajuda |
| `Enter` | Começar a busca ou confirmar |
| `Ctrl + F` | Buscar nos resultados pelo nome |
| `Ctrl + A` | Marcar todos os arquivos visíveis |
| `Espaço` | Marcar ou desmarcar o arquivo selecionado |
| `← ↑ → ↓` | Andar pelos resultados |
| `Esc` | Fechar janelas e prévias |

No macOS, use `⌘` no lugar de `Ctrl`.

---

## Se algo der errado

<details open>
<summary><b>O app não abre (Windows)</b></summary>

1. **Nada acontece ao clicar?** O Windows pode estar bloqueando:
   - clique com o botão direito no `.exe` → **Propriedades** → marque **Desbloquear** → **OK**;
   - abra de novo e clique em **Sim** no pedido de administrador.
2. **Apareceu “O Windows protegeu o computador”?** Clique em **Mais informações → Executar assim mesmo**.
3. **A janela abre em branco, ou aparece um aviso sobre WebView2?** Instale o
   [Microsoft Edge WebView2 Runtime](https://go.microsoft.com/fwlink/p/?LinkId=2124703). É gratuito e da Microsoft, e já vem no Windows 11.
4. **O antivírus apagou o arquivo?** Isso acontece com programas novos sem assinatura paga. Restaure o arquivo da quarentena ou adicione uma exceção. Todo o código é aberto e pode ser conferido aqui.
5. **Ainda não abriu?** Desde a versão 1.2 o app **nunca fecha calado**: ele mostra uma janela com o motivo e grava os detalhes em:
   - Windows: `%APPDATA%\FenecRecovery\fenec-recovery.log`
   - macOS: `~/Library/Application Support/FenecRecovery/fenec-recovery.log`
   - Linux: `~/.local/share/fenecrecovery/fenec-recovery.log`

   [Abra uma issue](https://github.com/DhionathanRibeiro/recovery-free/issues) com esse arquivo que a gente resolve.
</details>

<details>
<summary><b>O app não abre (macOS)</b></summary>

“Não é possível abrir porque o desenvolvedor não pode ser verificado”: clique com o **botão direito** no app →
**Abrir** → **Abrir**. Ou vá em *Ajustes do Sistema → Privacidade e Segurança* → **Abrir Mesmo Assim**.
</details>

<details>
<summary><b>Meu cartão não aparece na lista</b></summary>

- Abra o app **como administrador** (Windows) ou com **sudo** (Linux/macOS). O app avisa e, no Windows, tem um botão para reabrir como administrador.
- Teste outro leitor de cartão ou outra porta USB e clique em **Atualizar lista**.
- Se o cartão não aparece nem no *Gerenciamento de Disco* do Windows, o problema é físico. Procure um laboratório de recuperação.
</details>

<details>
<summary><b>Recuperei, mas a foto ou o vídeo não abre</b></summary>

A área pode ter sido parcialmente sobrescrita, ou o arquivo estava fragmentado. Leve-o para a aba **Reparar**:
muitas vezes ele volta a abrir. Para vídeos, use um arquivo de **referência** da mesma câmera.
</details>

<details>
<summary><b>Os arquivos encontrados estão sem o nome original</b></summary>

É normal para arquivos achados **por assinatura** (verificação profunda): depois de formatar, o nome se perde,
mas o conteúdo é o mesmo. Eles ficam como `JPG_000001.jpg`, `MP4_000002.mp4` etc.
</details>

---

<p align="center">
  Ficou alguma dúvida? Veja a aba <b>Ajuda</b> dentro do app (<code>Ctrl + 4</code>) ou
  <a href="https://github.com/DhionathanRibeiro/recovery-free/issues">pergunte aqui</a>. 🦊
</p>
