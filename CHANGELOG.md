# Histórico de versões

Todas as mudanças importantes do Recovery Free ficam registradas aqui.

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
