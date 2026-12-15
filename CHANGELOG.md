# Histórico de versões

Todas as mudanças importantes do Fenec Recovery ficam registradas aqui.

## [1.2.0] — 2026-12-15

### Novo nome: **Fenec Recovery** 🦊
- O app agora se chama **Fenec Recovery**, irmão do Fenec Download. Os executáveis passam a se chamar
  `FenecRecovery-Windows.exe`, `FenecRecovery-macOS.zip` e `FenecRecovery-Linux`.

### Correções
- **Corrigido: o app não abria no Windows.** O ícone da janela era passado como PNG, e o Windows só aceita
  `.ico`. Isso gerava um erro interno do .NET que fechava o app antes da janela aparecer.
- **O app não fechava mais calado quando algo dava errado ao abrir.** Agora:
  - qualquer falha mostra uma janela com o motivo e o que fazer (por exemplo, instalar o Microsoft Edge WebView2 Runtime);
  - os detalhes ficam em `fenec-recovery.log`, na pasta de dados do app;
  - se a interface não carregar (janela em branco), o app avisa em vez de ficar parado.
- No Windows, o app sempre usa o motor moderno (Edge WebView2), nunca o antigo do Internet Explorer.
- No executável sem console, mensagens internas não derrubam mais o app.

### Tutorial
- **Vídeo de instrução** de 1 minuto, feito com Remotion sobre as telas reais do app (horizontal e vertical para celular), no README, no tutorial e no site. O projeto do vídeo fica em `video/`.
- Novo **[tutorial ilustrado](TUTORIAL.md)**: cada tela com marcadores numerados, tour animado, atalhos e “se algo der errado”.
- Capturas de tela atualizadas no README e no site, que também ganhou uma seção de tutorial.

### Por dentro
- Os executáveis de Windows, macOS e Linux agora são **abertos de verdade no GitHub Actions** (teste de fumaça)
  antes de cada publicação, e também sempre que a janela, a interface ou o empacotamento mudam.

## [1.1.0] — 2026-12-15

Interface completamente nova, com a identidade visual do **Fenec Download**. 🦊

### Interface
- Nova interface (React + Tailwind) aberta numa janela nativa: Edge WebView2 no Windows, WebKit no macOS e Qt WebEngine no Linux.
- **A raposa do Fenec** como mascote: mexe as orelhas, “fareja” durante a busca (com anéis animados) e comemora com confete quando os arquivos voltam.
- **Passo a passo sempre à vista** (Escolher o local → Procurar → Escolher os arquivos → Salvar) e a ação principal sempre numa barra flutuante.
- **Ilha de progresso** no topo, como a Dynamic Island: troque de aba à vontade sem perder a busca, o salvamento, o reparo ou a cópia do disco.
- Busca ao vivo: porcentagem grande, tempo restante, contadores por tipo e os arquivos que “acabaram de aparecer”.
- Resultados com **miniaturas das fotos**, grade ou lista, prévia grande (fotos, RAW, textos e documentos do Office), filtros por situação/tipo/pasta, busca e ordenação — rolagem virtual, fluida mesmo com centenas de milhares de arquivos.
- Salvar em uma folha de vidro com **alerta vermelho** se o destino estiver no mesmo dispositivo da origem.
- Reparo com **arrastar e soltar** em qualquer lugar da janela, diagnóstico por arquivo, referência por arquivo, “Abrir” e “Mostrar na pasta” no resultado.
- Imagem do disco com velocidade, tempo restante e setores ruins ao vivo, e o botão **Recuperar a partir da imagem**.
- Ajuda reescrita: guias por situação, glossário, perguntas frequentes e atalhos.
- **Tema escuro e claro**, atalhos de teclado (Ctrl+1…4, Enter, Ctrl+F, Ctrl+A, Espaço, setas), foco visível, leitores de tela e respeito a “reduzir movimento”.
- Mensagens de erro em português claro (ex.: falta de permissão de administrador, com botão para reabrir como administrador no Windows).
- Novo ícone do app (a raposa do Fenec).

### Site
- Página do projeto com o novo visual e uma **demonstração interativa** da interface, que roda no navegador com dados de exemplo.

### Por dentro
- Ponte Python ↔ interface (`gui/bridge.py`) com eventos agrupados e testes automáticos do caminho completo (verificar → prévia → salvar → reparar → imagem).
- O CI agora constrói a interface, confere os tipos e abre a janela de verdade num teste de fumaça.

## [1.0.0] — 2026-12-15

Primeira versão pública. 🎉

### Recuperação de arquivos
- Leitura **somente leitura** de cartões SD/microSD, pendrives, HDs, SSDs e imagens de disco (.img/.dd/.bin), no Windows, Linux e macOS.
- Tolerância a setores defeituosos (preenchidos com zeros e contabilizados).
- **Verificação rápida** com nomes e pastas originais: FAT12/16/32, exFAT e NTFS — arquivos existentes e **apagados**.
- Recuperação de volumes com setor de boot corrompido usando a **cópia de backup** (FAT32/exFAT) — caso típico do cartão “RAW” que pede formatação.
- **Verificação profunda** por assinatura (funciona após formatação): JPEG, PNG, GIF, BMP, TIFF, WEBP, HEIC, RAW (CR2, CR3, NEF, ARW, DNG, ORF, RW2, PEF, SRW), MP4, MOV, 3GP, M4A, AVI, MKV, WebM, MTS/M2TS, MP3, WAV, PDF, DOCX, XLSX, PPTX, ODT/ODS/ODP, DOC/XLS/PPT, ZIP, RAR, 7z, SQLite e outros.
- Indicação da **chance de recuperação** de cada arquivo.
- **Criação de imagem de disco** para dispositivos com defeito físico.

### Reparo de arquivos corrompidos
- **JPEG**: lixo no início/fim, segmentos corrompidos, foto cortada, cabeçalho destruído (com foto de referência), extração de miniaturas embutidas.
- **PNG**: assinatura e CRC danificados, imagem cortada (reconstrução das linhas válidas). **GIF** cortado.
- **MP4/MOV**: lixo inicial, bloco `mdat` com tamanho errado e **gravação interrompida** (índice `moov` ausente) reconstruída a partir de um vídeo de referência — H.264 e H.265.
- **DOCX/XLSX/PPTX/ODT/ZIP**: reconstrução do pacote, fechamento de textos cortados e exportação do texto em .txt.
- **PDF**: reconstrução da tabela xref (inclusive PDFs 1.5+ com object streams).

### Interface
- Interface em português, passo a passo, com explicação do que acontece em cada etapa.
- Linha de comando (`recoveryfree scan | repair | image | devices`).
