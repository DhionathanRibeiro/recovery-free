<p align="center">
  <img src="assets/icon.png" width="110" alt="Fenec Recovery">
</p>

<h1 align="center">Fenec Recovery</h1>

<p align="center">
  <b>Recuperação e reparo de arquivos 100% gratuito e de código aberto.</b><br>
  Cartões SD, pendrives, HDs e SSDs — fotos, vídeos e documentos de volta, sem pagar licença.
</p>

<p align="center">
  <a href="https://github.com/DhionathanRibeiro/recovery-free/releases/latest"><b>⬇️ Baixar</b></a> ·
  <a href="TUTORIAL.md"><b>📖 Tutorial</b></a> ·
  <a href="#-o-que-ele-faz">Recursos</a> ·
  <a href="#-perguntas-frequentes">Dúvidas</a> ·
  <a href="CHANGELOG.md">Novidades</a> ·
  <a href="https://dhionathanribeiro.github.io/recovery-free/demo/"><b>▶️ Experimente no navegador</b></a>
</p>

<p align="center">
  <img src="docs/img/inicio.webp" width="860" alt="Tela inicial do Fenec Recovery: a raposa e a escolha do cartão">
</p>

<p align="center">
  <img src="docs/img/resultados.webp" width="425" alt="Resultados com miniaturas das fotos encontradas">
  <img src="docs/img/procurando.webp" width="425" alt="A raposa farejando o cartão durante a verificação">
</p>

<p align="center">
  <a href="https://github.com/DhionathanRibeiro/recovery-free/blob/claude/busy-carson-oicu1q/docs/video/fenec-recovery-tutorial.mp4"><img src="docs/video/capa-play.webp" width="860" alt="Assista ao vídeo de instrução do Fenec Recovery"></a><br>
  <sub>▶️ <a href="https://github.com/DhionathanRibeiro/recovery-free/blob/claude/busy-carson-oicu1q/docs/video/fenec-recovery-tutorial.mp4"><b>Assista ao vídeo de instrução</b></a> (1 min) · <a href="docs/video/fenec-recovery-tutorial-vertical.mp4">versão vertical para celular</a></sub>
</p>

<p align="center">
  <a href="TUTORIAL.md"><img src="docs/img/tutorial/tour.webp" width="860" alt="Tour animado: escolher o cartão, procurar, escolher os arquivos, salvar e reparar"></a><br>
  <sub>Tour pela interface — veja o <a href="TUTORIAL.md"><b>tutorial completo com imagens</b></a>.</sub>
</p>

---

## 💡 Por que este projeto existe

Perder as fotos de um cartão SD — de uma viagem, de um filho, de um trabalho — é desesperador. Os programas
de recuperação conhecidos cobram **centenas de reais** por uma licença, e muita gente simplesmente não tem esse
dinheiro. O **Fenec Recovery** faz o mesmo trabalho **de graça, para sempre**, com código aberto para qualquer
pessoa conferir, melhorar e distribuir.

## ⬇️ Download

Vá em **[Releases](https://github.com/DhionathanRibeiro/recovery-free/releases/latest)** e baixe:

| Sistema | Arquivo | Como abrir |
|---|---|---|
| **Windows 10/11** | `FenecRecovery-Windows.exe` | Dê dois cliques e clique em **Sim** quando o Windows pedir permissão de administrador. Se aparecer “O Windows protegeu o computador”, clique em *Mais informações → Executar assim mesmo* (o programa ainda não tem assinatura digital paga). |
| **macOS** | `FenecRecovery-macOS.zip` | Descompacte, clique com o botão direito em *FenecRecovery* → **Abrir**. Para ler discos: `sudo /caminho/FenecRecovery.app/Contents/MacOS/FenecRecovery` |
| **Linux** | `FenecRecovery-Linux` | `chmod +x FenecRecovery-Linux && sudo -E ./FenecRecovery-Linux` |

> Por que precisa de administrador? Para ler o cartão/disco **diretamente**, setor por setor — inclusive as
> áreas onde estão os arquivos apagados. O programa **nunca grava nada** no dispositivo de origem.

## 🧭 Como usar (passo a passo)

> 📖 **Prefere ver com imagens?** O [**tutorial ilustrado**](TUTORIAL.md) mostra cada tela com marcadores
> numerados, do “perdi minhas fotos” ao “voltaram!”, e traz soluções para quando algo dá errado.

### ⚠️ Antes de tudo — 3 regras de ouro
1. **Pare de usar** o cartão/disco onde os arquivos estavam. Cada foto nova pode sobrescrever as antigas.
2. **Não formate**, mesmo que o Windows peça (“É preciso formatar o disco…” → clique em **Cancelar**).
3. Salve os arquivos recuperados em **outro disco** (ex.: o HD do computador).

### A) Recuperar arquivos apagados, formatados ou perdidos

| | |
|---|---|
| **1. Escolher o local** — conecte o cartão (leitor USB) e clique nele. Deixe ligada a *verificação profunda* e clique em **Procurar arquivos** (ou aperte *Enter*). | <img src="docs/img/inicio.webp" width="420"> |
| **2. Procurar** — a raposa “fareja” o cartão: a verificação rápida lê o “índice” (FAT32/exFAT/NTFS) e acha arquivos apagados com o **nome original**; a profunda varre o cartão inteiro pela **assinatura** dos arquivos (funciona até depois de formatar). Os arquivos aparecem ao vivo. Pode parar quando quiser. | <img src="docs/img/procurando.webp" width="420"> |
| **3. Escolher** — veja as **miniaturas** das fotos, filtre por *Apagados*, tipo ou pasta, busque pelo nome e clique para ver a **prévia**. Clique duas vezes (ou *Espaço*) para marcar. | <img src="docs/img/resultados.webp" width="420"> |
| **4. Salvar** — escolha uma pasta em **outro disco**. Se você escolher o mesmo cartão, o app avisa em vermelho antes de qualquer estrago. | <img src="docs/img/salvar.webp" width="420"> |

### B) Consertar arquivos que não abrem (corrompidos)

<img src="docs/img/reparar.webp" width="860" alt="Tela de reparo">

1. Na aba **Reparar**, arraste os arquivos para a janela (ou clique para escolher).
2. Veja o **diagnóstico**: o programa explica exatamente o que está errado em cada arquivo.
3. Para **foto com cabeçalho destruído** ou **vídeo interrompido** (a câmera desligou/bateria acabou durante a
   gravação), escolha um **arquivo de referência**: uma foto/vídeo bom, do **mesmo aparelho**, com a **mesma
   resolução e configurações**.
4. Clique em **Reparar**. Uma cópia consertada é salva como `nome_reparado.ext` — o original não é tocado.

### C) Cartão ou HD com defeito físico (lento, desconectando, com erros)

Use a aba **Imagem do disco** para copiar o dispositivo inteiro **uma única vez** para um arquivo `.img`. Ao
terminar, o botão **Recuperar a partir da imagem** já abre a busca na cópia. Assim você não força o dispositivo
doente a cada tentativa.

<img src="docs/img/imagem-disco.webp" width="860" alt="Criando a imagem de um cartão com defeito">

## ✨ A interface

Feita para quem está nervoso por ter perdido as fotos — clara, calma e bonita:

- **Passo a passo sempre à vista** (Escolher o local → Procurar → Escolher os arquivos → Salvar).
- **A raposa do Fenec** acompanha você: fareja durante a busca, comemora quando os arquivos voltam.
- **Ilha de progresso** no topo (como a Dynamic Island): troque de aba à vontade, a busca continua e você vê o andamento.
- **Miniaturas** das fotos encontradas, prévia grande, filtros e busca — fluida mesmo com centenas de milhares de arquivos.
- **Avisos que protegem você**: salvar no mesmo cartão, setores ilegíveis, falta de permissão de administrador.
- **Tema escuro e claro**, atalhos de teclado (*Ctrl+1…4*, *Ctrl+F*, *Ctrl+A*, *Espaço*, setas) e respeito a “reduzir movimento”.

<p align="center">
  <img src="docs/img/tema-claro.webp" width="860" alt="Tema claro">
</p>

## ✅ O que ele faz

### Recuperação
- **Dispositivos:** cartões SD/microSD/CF, pendrives, HDs, SSDs, HDs externos e imagens de disco (`.img`, `.dd`, `.bin`, `.raw`).
- **Sistemas de arquivos (verificação rápida, com nomes originais):** FAT12, FAT16, FAT32, exFAT e NTFS — arquivos existentes e apagados.
- **Cartão “RAW” / que pede para formatar:** usa as cópias de backup do setor de boot e a varredura de partições perdidas.
- **Verificação profunda (por assinatura), 40+ formatos:**
  - 📷 Fotos: JPG, PNG, GIF, BMP, TIFF, WEBP, HEIC
  - 🎞️ RAW de câmeras: CR2, CR3 (Canon), NEF (Nikon), ARW (Sony), DNG, ORF (Olympus), RW2 (Panasonic), PEF, SRW
  - 🎬 Vídeos: MP4, MOV, 3GP, AVI, MKV, WebM, MTS/M2TS (AVCHD)
  - 🎵 Áudio: MP3, WAV, M4A
  - 📄 Documentos: PDF, DOCX, XLSX, PPTX, ODT, ODS, ODP, DOC, XLS, PPT, SQLite
  - 🗜️ Compactados: ZIP, RAR, 7z, APK, JAR
- **Chance de recuperação** para cada arquivo (boa / média / baixa), **prévia** de imagens e filtros.
- **Setores defeituosos** não travam o processo: são pulados, preenchidos com zeros e contados.

### Reparo de arquivos corrompidos
| Formato | O que é consertado |
|---|---|
| **JPEG** | lixo antes/depois da foto · segmentos corrompidos · foto cortada (abre com a parte final cinza) · **cabeçalho destruído** (com foto de referência) · extração de miniaturas/prévias embutidas |
| **PNG** | assinatura e CRC danificados · imagem cortada (reconstrói as linhas válidas) |
| **GIF** | animação cortada |
| **MP4 / MOV** | lixo no início · bloco de dados com tamanho errado · **gravação interrompida** (índice `moov` ausente) reconstruída com vídeo de referência — H.264 e H.265 |
| **DOCX / XLSX / PPTX / ODT / ZIP** | reconstrução do pacote com tudo que está íntegro · fechamento de texto cortado · exportação do texto em `.txt` |
| **PDF** | reconstrução do índice (xref), inclusive PDF 1.5+ · remoção de lixo e de objetos incompletos |

### Limitações honestas (e o que vem por aí)
- Arquivos **sobrescritos** não podem ser recuperados por nenhum programa.
- **SSDs com TRIM** apagam fisicamente os dados pouco após a exclusão.
- Na verificação profunda, arquivos **fragmentados** (comuns em HDs cheios) podem sair incompletos.
- Vídeo interrompido: nesta versão a **imagem** é reconstruída; o **áudio** ainda não. Vídeos com quadros B podem
  ter pequenos saltos.
- Ainda não suportados: APFS/HFS+ (Mac) e ext4 (Linux) na verificação rápida — mas a verificação profunda funciona neles.

**Próximas versões:** áudio na reconstrução de vídeos, HFS+/APFS/ext4, reparo de RAW e de vídeos MOV de câmeras
profissionais, retomada de verificação e instalador para Windows.

## 🖥️ Linha de comando

```bash
recoveryfree devices                                   # lista discos e cartões
recoveryfree scan /dev/sdb --out ~/Recuperados          # recupera tudo (Linux/macOS)
recoveryfree scan E: --types image,video --out D:\Rec   # só fotos e vídeos (Windows)
recoveryfree image /dev/sdb cartao.img                  # cópia de segurança do cartão
recoveryfree repair video.mp4 --reference video_bom.mp4
```

## 🛠️ Rodar a partir do código-fonte

```bash
git clone https://github.com/DhionathanRibeiro/recovery-free.git
cd recovery-free
python -m pip install -e .
sudo -E recoveryfree          # Linux/macOS (no Windows: abra o terminal como Administrador)
```

A interface já vem construída em `src/recoveryfree/gui/web`. Para mexer nela (React + Vite + Tailwind):

```bash
cd frontend
npm install
npm run dev          # abre no navegador com dados de demonstração (http://localhost:5173)
npm run build        # gera src/recoveryfree/gui/web (a que o app usa)
npm run build:demo   # gera docs/demo (a demonstração do site)
```

Gerar o executável: `pip install pyinstaller && python packaging/build.py` (saída em `dist/`).
Rodar os testes: `pip install pytest Pillow && python -m pytest`.
Abrir com as ferramentas de desenvolvedor: `RECOVERYFREE_DEBUG=1 python -m recoveryfree`.

## 🏗️ Como o código está organizado

```
src/recoveryfree/
├── core/                 # motor de recuperação (sem dependência da interface)
│   ├── reader.py         # leitura segura, somente leitura, tolerante a setores ruins
│   ├── devices.py        # lista discos/cartões no Windows, Linux e macOS
│   ├── filesystems/      # FAT12/16/32, exFAT, NTFS, MBR/GPT, boot de backup
│   ├── carver.py         # verificação profunda por assinatura (40+ formatos)
│   ├── scanner.py        # orquestra a verificação completa
│   ├── recover.py        # grava os arquivos recuperados
│   └── imaging.py        # imagem de disco setor a setor
├── repair/               # diagnóstico e reparo (jpeg, png, gif, mp4, office, pdf)
├── gui/
│   ├── app.py            # janela nativa (pywebview: WebView2 / WebKit / Qt WebEngine)
│   ├── bridge.py         # ponte entre a interface e o motor (eventos de progresso)
│   └── web/              # interface construída (gerada a partir de frontend/)
└── cli.py                # linha de comando
frontend/                 # código da interface: React + Vite + Tailwind
├── src/views/            # Recuperar, Reparar, Imagem do disco, Ajuda
├── src/components/       # raposa animada, ilha de progresso, deserto, etapas
└── src/mock.ts           # dados de demonstração (desenvolvimento e site)
tests/                    # testes com imagens reais de FAT32, exFAT e NTFS (inclui a ponte)
```

## 🔄 Atualizações automáticas no GitHub

- A cada envio de código, os **testes** rodam no Windows, Linux e macOS (aba *Actions*).
- Sempre que a versão em `src/recoveryfree/__init__.py` muda, os **executáveis** de Windows, macOS e Linux são gerados e publicados em *Releases* automaticamente.
- O **site** do projeto (pasta `docs/`, com a demonstração interativa em `docs/demo`) é publicado no GitHub Pages.

## ❓ Perguntas frequentes

**O app não abre.** No Windows: clique com o botão direito no `.exe` → *Propriedades* → **Desbloquear**; se a
janela ficar em branco, instale o [Microsoft Edge WebView2 Runtime](https://go.microsoft.com/fwlink/p/?LinkId=2124703).
O app mostra o motivo de qualquer falha e grava os detalhes em `%APPDATA%\FenecRecovery\fenec-recovery.log` —
veja [Se algo der errado](TUTORIAL.md#se-algo-der-errado).

**O programa pode estragar meu cartão?** Não. A origem é aberta apenas para leitura.

**Por que o arquivo recuperado não abre?** A área pode ter sido sobrescrita ou o arquivo estava fragmentado.
Use a aba **Reparar** — muitas vezes ele volta a abrir.

**Os arquivos encontrados “por assinatura” estão sem nome.** É normal: após formatação o nome original se
perde, mas o conteúdo é o mesmo. Eles ficam como `JPG_000001.jpg`, `MP4_000002.mp4` etc.

**É gratuito mesmo?** Sim, para sempre — licença **GPL-3.0**. Funciona 100% offline; nada é enviado para a internet.

## 🤝 Contribua

Encontrou um bug, tem um arquivo que não foi reparado ou uma ideia? Abra uma
[issue](https://github.com/DhionathanRibeiro/recovery-free/issues). Pull requests são muito bem-vindos.

## 🖥️ Também neste repositório: Fenec Display

Acesso remoto gratuito e de código aberto, no estilo do AnyDesk: veja e controle outro computador pelo número dele,
com pedido de aceite, senha de acesso não supervisionado, transferência de arquivos, chat e gravação. Está na pasta
**[`fenec-display/`](fenec-display/README.md)**, com licença própria (MIT).

## 📜 Licença

[GNU GPL v3.0](LICENSE) — você pode usar, estudar, modificar e redistribuir, desde que mantenha o código aberto.

## 🦊 Créditos

Identidade visual (a raposa-do-deserto, cores e estilo) do **[Fenec Download](https://github.com/DhionathanRibeiro/Fenec-Download)**, projeto irmão do mesmo autor.
