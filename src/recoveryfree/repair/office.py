"""Reparo de arquivos ZIP e documentos do Office (DOCX, XLSX, PPTX) e
LibreOffice (ODT, ODS, ODP) — todos são pacotes ZIP por dentro.

Estratégia:
1. Ignora o "índice" do ZIP (diretório central), que costuma ser a primeira
   coisa perdida quando o arquivo é cortado.
2. Percorre os cabeçalhos locais de cada item e extrai tudo o que estiver íntegro.
3. Para o texto principal do Word/Excel que estiver cortado, fecha o XML
   no último parágrafo/linha completa para que o documento abra.
4. Monta um novo arquivo limpo e, para DOCX, gera também um .txt com o texto
   recuperado.
"""
from __future__ import annotations

import io
import re
import struct
import zipfile
import zlib

LOCAL = b"PK\x03\x04"


def _entries(data: bytes):
    """Gera (nome, conteúdo, íntegro?, data_dos) para cada item encontrado."""
    pos = 0
    n = len(data)
    while True:
        p = data.find(LOCAL, pos)
        if p < 0 or p + 30 > n:
            return
        (ver, flags, method, mtime, mdate, crc, csize, usize, nlen, xlen) = struct.unpack_from(
            "<HHHHHIIIHH", data, p + 4)
        name_b = data[p + 30:p + 30 + nlen]
        start = p + 30 + nlen + xlen
        if nlen == 0 or nlen > 1024 or start > n:
            pos = p + 4
            continue
        try:
            name = name_b.decode("utf-8")
        except UnicodeDecodeError:
            name = name_b.decode("cp437", "replace")
        content = b""
        consumed = 0
        intact = False
        if method == 8:
            d = zlib.decompressobj(-15)
            chunk = data[start:start + csize] if (csize and not flags & 0x08) else data[start:]
            try:
                content = d.decompress(chunk)
                consumed = len(chunk) - len(d.unused_data) if d.eof else len(chunk)
                intact = d.eof
            except zlib.error:
                # descomprime o máximo possível
                d = zlib.decompressobj(-15)
                content = b""
                for k in range(0, len(chunk), 4096):
                    try:
                        content += d.decompress(chunk[k:k + 4096])
                    except zlib.error:
                        break
                consumed = 0
            if flags & 0x08 and d.eof:
                dd = start + consumed
                if data[dd:dd + 4] == b"PK\x07\x08":
                    crc = struct.unpack_from("<I", data, dd + 4)[0]
                else:
                    crc = struct.unpack_from("<I", data, dd)[0] if dd + 4 <= n else 0
        elif method == 0:
            content = data[start:start + csize]
            consumed = len(content)
            intact = len(content) == csize
        else:
            pos = p + 4
            continue
        if intact:
            intact = (zlib.crc32(content) & 0xFFFFFFFF) == crc
        yield name, content, intact, (mdate, mtime)
        pos = start + max(consumed, 0) if consumed else p + 4


def diagnose(data: bytes):
    problems = []
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            bad = z.testzip()
            if bad:
                problems.append(f"Item corrompido dentro do pacote: {bad}")
    except zipfile.BadZipFile as e:
        problems.append(f"Estrutura do pacote ZIP danificada ({e})")
    except Exception as e:
        problems.append(f"Erro ao abrir: {e}")
    if data.find(LOCAL) > 0:
        problems.append("Há dados estranhos antes do início do pacote")
    return not problems, problems, False


def _close_xml(name: str, text: bytes) -> bytes | None:
    """Fecha um XML cortado no último elemento completo conhecido."""
    if name == "word/document.xml":
        k = text.rfind(b"</w:p>")
        if k > 0:
            return text[:k + 6] + b"</w:body></w:document>"
    if re.match(r"xl/worksheets/sheet\d+\.xml", name):
        k = text.rfind(b"</row>")
        if k > 0:
            return text[:k + 6] + b"</sheetData></worksheet>"
    if name == "xl/sharedStrings.xml":
        k = text.rfind(b"</si>")
        if k > 0:
            return text[:k + 5] + b"</sst>"
    if name == "content.xml":  # ODF
        k = text.rfind(b"</text:p>")
        if k > 0:
            tail = b"</office:text></office:body></office:document-content>"
            return text[:k + 9] + tail
    return None


DOCX_MIN = {
    "[Content_Types].xml": (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/word/document.xml" '
        'ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
        '</Types>'),
    "_rels/.rels": (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" '
        'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" '
        'Target="word/document.xml"/></Relationships>'),
}


def docx_text(xml: bytes) -> str:
    text = xml.decode("utf-8", "replace")
    text = re.sub(r"</w:p>", "\n", text)
    text = re.sub(r"<w:tab/>", "\t", text)
    text = re.sub(r"<[^>]+>", "", text)
    import html
    return html.unescape(text).strip()


def repair(data: bytes, reference: bytes | None = None):
    actions = []
    extras = []
    files: dict[str, bytes] = {}
    dates = {}
    lost = []
    for name, content, intact, dt in _entries(data):
        if name.endswith("/"):
            continue
        if intact:
            files[name] = content
            dates[name] = dt
        else:
            fixed = _close_xml(name, content) if content else None
            if fixed:
                files[name] = fixed
                actions.append(f"'{name}' estava cortado: recuperado até o último trecho completo")
            else:
                lost.append(name)
    if not files:
        return None, ["Nenhum conteúdo aproveitável foi encontrado no pacote"], extras
    if lost:
        actions.append(f"{len(lost)} item(ns) irrecuperável(is) descartado(s): " + ", ".join(lost[:5]))
    if "word/document.xml" in files:
        for k, v in DOCX_MIN.items():
            if k not in files:
                files[k] = v.encode()
                actions.append(f"Estrutura '{k}' recriada")
        txt = docx_text(files["word/document.xml"])
        if txt:
            extras.append(("_texto.txt", txt.encode("utf-8")))
            actions.append("Texto do documento salvo também em um arquivo .txt")
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        order = sorted(files, key=lambda k: (k != "mimetype", k != "[Content_Types].xml", k))
        for name in order:
            zi = zipfile.ZipInfo(name)
            d, t = dates.get(name, (0, 0))
            try:
                zi.date_time = (1980 + (d >> 9), max(1, (d >> 5) & 15), max(1, d & 31),
                                t >> 11, (t >> 5) & 63, (t & 31) * 2)
            except Exception:
                pass
            if zi.date_time[0] < 1980 or not (1 <= zi.date_time[1] <= 12):
                zi.date_time = (1980, 1, 1, 0, 0, 0)
            zi.compress_type = zipfile.ZIP_STORED if name == "mimetype" else zipfile.ZIP_DEFLATED
            z.writestr(zi, files[name])
    actions.insert(0, f"Pacote reconstruído com {len(files)} item(ns) íntegro(s)")
    return out.getvalue(), actions, extras
