<p align="center">
  <img src="assets/icon.png" width="110" alt="Recovery Free">
</p>

<h1 align="center">Recovery Free</h1>

<p align="center">
  <b>Recuperação e reparo de arquivos 100% gratuito e de código aberto.</b><br>
  Cartões SD, pendrives, HDs e SSDs — fotos, vídeos e documentos de volta, sem pagar licença.
</p>

<p align="center">
  <a href="https://github.com/DhionathanRibeiro/recovery-free/releases/latest"><b>⬇️ Baixar</b></a> ·
  <a href="#-como-usar-passo-a-passo">Como usar</a> ·
  <a href="#-o-que-ele-faz">Recursos</a> ·
  <a href="#-perguntas-frequentes">Dúvidas</a> ·
  <a href="CHANGELOG.md">Novidades</a>
</p>

<p align="center">
  <img src="docs/img/resultados.png" width="860" alt="Tela de resultados da recuperação">
</p>

---

## 💡 Por que este projeto existe

Perder as fotos de um cartão SD — de uma viagem, de um filho, de um trabalho — é desesperador. Os programas
de recuperação conhecidos cobram **centenas de reais** por uma licença, e muita gente simplesmente não tem esse
dinheiro. O **Recovery Free** faz o mesmo trabalho **de graça, para sempre**, com código aberto para qualquer
pessoa conferir, melhorar e distribuir.

## ⬇️ Download

Vá em **[Releases](https://github.com/DhionathanRibeiro/recovery-free/releases/latest)** e baixe:

| Sistema | Arquivo | Como abrir |
|---|---|---|
| **Windows 10/11** | `RecoveryFree-Windows.exe` | Dê dois cliques e clique em **Sim** quando o Windows pedir permissão de administrador. Se aparecer “O Windows protegeu o computador”, clique em *Mais informações → Executar assim mesmo* (o programa ainda não tem assinatura digital paga). |
| **macOS** | `RecoveryFree-macOS.zip` | Descompacte, clique com o botão direito em *RecoveryFree* → **Abrir**. Para ler discos: `sudo /caminho/RecoveryFree.app/Contents/MacOS/RecoveryFree` |
| **Linux** | `RecoveryFree-Linux` | `chmod +x RecoveryFree-Linux && sudo -E ./RecoveryFree-Linux` |

> Por que precisa de administrador? Para ler o cartão/disco **diretamente**, setor por setor — inclusive as
> áreas onde estão os arquivos apagados. O programa **nunca grava nada** no dispositivo de origem.

## 🧭 Como usar (passo a passo)

### ⚠️ Antes de tudo — 3 regras de ouro
1. **Pare de usar** o cartão/disco onde os arquivos estavam. Cada foto nova pode sobrescrever as antigas.
2. **Não formate**, mesmo que o Windows peça (“É preciso formatar o disco…” → clique em **Cancelar**).
3. Salve os arquivos recuperados em **outro disco** (ex.: o HD do computador).

### A) Recuperar arquivos apagados, formatados ou perdidos

| | |
|---|---|
| **1. Escolher o local** — conecte o cartão (leitor USB) e escolha-o na lista. Deixe marcada a *verificação profunda*. | <img src="docs/img/escolher-local.png" width="420"> |
| **2. Verificação** — a verificação rápida lê o “índice” do cartão (FAT32/exFAT/NTFS) e acha arquivos apagados com o **nome original**; a profunda varre o cartão inteiro procurando arquivos pela **assinatura** (funciona até depois de formatar). Você pode parar quando quiser. | |
| **3. Resultados** — filtre por *Apagados*, *Por tipo* ou *Pastas*, veja a **prévia** das fotos e marque o que quer. | <img src="docs/img/resultados.png" width="420"> |
| **4. Salvar** — escolha uma pasta em **outro disco** e clique em *Salvar arquivos*. | |

### B) Consertar arquivos que não abrem (corrompidos)

<img src="docs/img/reparar.png" width="860" alt="Tela de reparo">

1. Clique em **Reparar arquivos** e adicione os arquivos (ou arraste-os para a janela).
2. Veja o **diagnóstico**: o programa explica exatamente o que está errado em cada arquivo.
3. Para **foto com cabeçalho destruído** ou **vídeo interrompido** (a câmera desligou/bateria acabou durante a
   gravação), escolha um **arquivo de referência**: uma foto/vídeo bom, do **mesmo aparelho**, com a **mesma
   resolução e configurações**.
4. Clique em **Reparar**. Uma cópia consertada é salva como `nome_reparado.ext` — o original não é tocado.

### C) Cartão ou HD com defeito físico (lento, desconectando, com erros)

Use **Imagem de disco** para copiar o dispositivo inteiro **uma única vez** para um arquivo `.img` e depois
recupere a partir dele (*Recuperar arquivos → Abrir arquivo de imagem*). Assim você não força o dispositivo
doente a cada tentativa.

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
profissionais, retomada de verificação, tema escuro e instalador para Windows.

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

Gerar o executável: `pip install pyinstaller && python packaging/build.py` (saída em `dist/`).
Rodar os testes: `pip install pytest Pillow && python -m pytest`.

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
├── gui/                  # interface (PySide6/Qt)
└── cli.py                # linha de comando
tests/                    # testes com imagens reais de FAT32, exFAT e NTFS
```

## 🔄 Atualizações automáticas no GitHub

- A cada envio de código, os **testes** rodam no Windows, Linux e macOS (aba *Actions*).
- Sempre que a versão em `src/recoveryfree/__init__.py` muda, os **executáveis** de Windows, macOS e Linux são gerados e publicados em *Releases* automaticamente.
- O **site** do projeto (pasta `docs/`) é publicado no GitHub Pages.

## ❓ Perguntas frequentes

**O programa pode estragar meu cartão?** Não. A origem é aberta apenas para leitura.

**Por que o arquivo recuperado não abre?** A área pode ter sido sobrescrita ou o arquivo estava fragmentado.
Use a aba **Reparar arquivos** — muitas vezes ele volta a abrir.

**Os arquivos encontrados “por assinatura” estão sem nome.** É normal: após formatação o nome original se
perde, mas o conteúdo é o mesmo. Eles ficam como `JPG_000001.jpg`, `MP4_000002.mp4` etc.

**É gratuito mesmo?** Sim, para sempre — licença **GPL-3.0**. Funciona 100% offline; nada é enviado para a internet.

## 🤝 Contribua

Encontrou um bug, tem um arquivo que não foi reparado ou uma ideia? Abra uma
[issue](https://github.com/DhionathanRibeiro/recovery-free/issues). Pull requests são muito bem-vindos.

## 📜 Licença

[GNU GPL v3.0](LICENSE) — você pode usar, estudar, modificar e redistribuir, desde que mantenha o código aberto.
