"""Reparo de PDF.

O defeito mais comum em PDFs corrompidos é a tabela de referência cruzada
(xref) — o "índice" que diz onde fica cada objeto — estar errada ou faltando
(arquivo cortado, transferência interrompida). O reparo:
1. remove lixo antes de "%PDF";
2. corta objetos incompletos no final;
3. localiza todos os objetos (inclusive dentro de "object streams");
4. escreve uma tabela xref nova e um trailer apontando para o catálogo.
"""
from __future__ import annotations

import re
import struct
import zlib

OBJ_RE = re.compile(rb"(?<![0-9])(\d{1,7})\s+(\d{1,5})\s+obj\b")


def _find_root(data: bytes, objs: dict) -> int | None:
    for m in re.finditer(rb"/Root\s+(\d+)\s+\d+\s+R", data):
        n = int(m.group(1))
        if n in objs:
            return n
    for m in re.finditer(rb"/Type\s*/Catalog", data):
        # objeto que contém esta posição
        best = None
        for num, off in objs.items():
            if off < m.start() and (best is None or off > objs[best]):
                best = num
        if best is not None:
            return best
    return None


def _objstm_members(data: bytes, objs: dict):
    """Objetos compactados dentro de /ObjStm → {num: (num_stream, índice)}"""
    out = {}
    for num, off in objs.items():
        head = data[off:off + 1024]
        if b"/ObjStm" not in head:
            continue
        mN = re.search(rb"/N\s+(\d+)", head)
        mF = re.search(rb"/First\s+(\d+)", head)
        s = data.find(b"stream", off)
        if not (mN and mF) or s < 0:
            continue
        s += 6
        if data[s:s + 2] == b"\r\n":
            s += 2
        elif data[s:s + 1] in (b"\n", b"\r"):
            s += 1
        e = data.find(b"endstream", s)
        if e < 0:
            continue
        raw = data[s:e]
        try:
            dec = zlib.decompressobj().decompress(raw) if b"/FlateDecode" in head else raw
        except zlib.error:
            continue
        nums = dec[:int(mF.group(1))].split()
        for i in range(0, min(len(nums), 2 * int(mN.group(1))) - 1, 2):
            try:
                out[int(nums[i])] = (num, i // 2)
            except ValueError:
                pass
    return out


def diagnose(data: bytes):
    problems = []
    st = data.find(b"%PDF")
    if st < 0:
        problems.append("Cabeçalho %PDF não encontrado")
        return False, problems, False
    if st > 0:
        problems.append(f"{st} bytes de lixo antes do início do PDF")
    tail = data[-2048:]
    if b"%%EOF" not in tail:
        problems.append("Arquivo cortado: marcador final %%EOF ausente")
    m = re.findall(rb"startxref\s+(\d+)", tail)
    if not m:
        problems.append("Índice (startxref) ausente")
    else:
        x = int(m[-1]) + st
        if x >= len(data) or not (data[x:x + 4] == b"xref" or OBJ_RE.match(data, x)):
            problems.append("Índice de objetos (xref) aponta para posição inválida")
    try:
        import io

        import pypdf  # opcional
        pypdf.PdfReader(io.BytesIO(data), strict=True)
    except ImportError:
        pass
    except Exception as e:
        problems.append(f"Erro de leitura: {e}")
    return not problems, problems, False


def repair(data: bytes, reference: bytes | None = None):
    actions = []
    st = data.find(b"%PDF")
    if st < 0:
        return None, ["Cabeçalho %PDF não encontrado — não é possível reparar"], []
    if st > 0:
        data = data[st:]
        actions.append(f"Removidos {st} bytes de lixo do início")
    last_end = data.rfind(b"endobj")
    if last_end < 0:
        return None, ["Nenhum objeto completo encontrado"], []
    body = data[:last_end + 6]
    if len(body) < len(data) - 64 and b"%%EOF" not in data[last_end:]:
        actions.append("Objeto incompleto no final do arquivo removido")
    objs = {}
    for m in OBJ_RE.finditer(body):
        objs[int(m.group(1))] = m.start()
    if not objs:
        return None, ["Nenhum objeto encontrado"], []
    root = _find_root(body, objs)
    if root is None:
        return None, ["Catálogo do documento (/Root) não encontrado"], []
    members = _objstm_members(body, objs)
    info_m = re.search(rb"/Info\s+(\d+)\s+0\s+R", data)
    out = bytearray(body)
    out += b"\n"
    size = max(list(objs) + list(members)) + 1
    info_ref = f" /Info {int(info_m.group(1))} 0 R" if info_m and int(info_m.group(1)) in objs else ""
    if members:
        # tabela em formato "xref stream" (PDF 1.5+), necessária para objetos compactados
        xnum = size
        size += 1
        rows = bytearray()
        for i in range(size):
            if i == xnum:
                rows += struct.pack(">BIH", 1, len(out), 0)
            elif i in objs:
                rows += struct.pack(">BIH", 1, objs[i], 0)
            elif i in members:
                rows += struct.pack(">BIH", 2, members[i][0], members[i][1])
            else:
                rows += struct.pack(">BIH", 0, 0, 65535 if i == 0 else 0)
        comp = zlib.compress(bytes(rows))
        xpos = len(out)
        out += (f"{xnum} 0 obj\n<< /Type /XRef /Size {size} /W [1 4 2] /Root {root} 0 R{info_ref}"
                f" /Filter /FlateDecode /Length {len(comp)} >>\nstream\n").encode()
        out += comp + b"\nendstream\nendobj\n"
        out += f"startxref\n{xpos}\n%%EOF\n".encode()
    else:
        xpos = len(out)
        out += f"xref\n0 {size}\n".encode()
        for i in range(size):
            if i in objs:
                out += f"{objs[i]:010d} 00000 n \n".encode()
            else:
                out += b"0000000000 65535 f \n"
        out += f"trailer\n<< /Size {size} /Root {root} 0 R{info_ref} >>\nstartxref\n{xpos}\n%%EOF\n".encode()
    actions.append(f"Índice (xref) reconstruído com {len(objs) + len(members)} objetos")
    return bytes(out), actions, []
