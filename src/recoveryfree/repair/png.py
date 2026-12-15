"""Reparo de imagens PNG.

- assinatura (8 primeiros bytes) danificada → restaurada;
- CRC incorreto nos blocos → recalculado (muitos programas se recusam a abrir);
- imagem cortada → os dados válidos são descomprimidos e a imagem é
  reconstruída; as linhas que faltam ficam pretas;
- bloco final IEND ausente → adicionado.
"""
from __future__ import annotations

import struct
import zlib

SIG = b"\x89PNG\r\n\x1a\n"
CHANNELS = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}


def _chunk(typ: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + typ + data + struct.pack(">I", zlib.crc32(typ + data) & 0xFFFFFFFF)


def parse(data: bytes):
    info = {"problems": [], "chunks": [], "ihdr": None, "truncated": False, "iend": False}
    start = data.find(b"IHDR")
    if start < 0:
        info["problems"].append("Bloco IHDR (dimensões) não encontrado")
        return info
    sig_pos = start - 12
    if sig_pos < 0 or data[sig_pos:sig_pos + 8] != SIG:
        info["problems"].append("Assinatura PNG danificada")
    pos = start - 4
    n = len(data)
    while pos + 8 <= n:
        ln = struct.unpack_from(">I", data, pos)[0]
        typ = data[pos + 4:pos + 8]
        if not typ.isalpha() or ln > 0x7FFFFFFF:
            # cabeçalho do bloco danificado: se o tamanho levar a um próximo bloco
            # válido, assume que era um bloco de dados (IDAT); senão ressincroniza
            nxt = pos + 12 + ln
            if ln <= n and nxt + 8 <= n and data[nxt + 4:nxt + 8].isalpha():
                info["problems"].append(f"Nome de bloco corrompido na posição {pos} (tratado como IDAT)")
                body = data[pos + 8:pos + 8 + ln]
                info["chunks"].append((b"IDAT", body, False))
                pos = nxt
                continue
            k = data.find(b"IDAT", pos + 4)
            k2 = data.find(b"IEND", pos + 4)
            info["problems"].append(f"Bloco corrompido na posição {pos}")
            cands = [x for x in (k, k2) if x >= 0]
            if not cands:
                info["truncated"] = True
                break
            pos = min(cands) - 4
            continue
        body = data[pos + 8:pos + 8 + ln]
        crc_b = data[pos + 8 + ln:pos + 12 + ln]
        if len(body) < ln or len(crc_b) < 4:
            info["problems"].append(f"Imagem cortada dentro do bloco {typ.decode()}")
            info["truncated"] = True
            info["chunks"].append((typ, body, False))
            break
        crc_ok = struct.unpack(">I", crc_b)[0] == (zlib.crc32(typ + body) & 0xFFFFFFFF)
        if not crc_ok:
            info["problems"].append(f"CRC incorreto no bloco {typ.decode()}")
        info["chunks"].append((typ, body, crc_ok))
        if typ == b"IHDR" and len(body) >= 13:
            info["ihdr"] = struct.unpack(">IIBBBBB", body[:13])
        pos += 12 + ln
        if typ == b"IEND":
            info["iend"] = True
            break
    if not info["iend"] and not info["truncated"]:
        info["problems"].append("Bloco final (IEND) ausente")
        info["truncated"] = True
    return info


def diagnose(data: bytes):
    info = parse(data)
    problems = info["problems"]
    if not problems:
        try:
            import io

            from PIL import Image
            Image.open(io.BytesIO(data)).load()
        except ImportError:
            pass
        except Exception as e:
            problems.append(f"Erro ao decodificar: {e}")
    return not problems, problems, False


def repair(data: bytes, reference: bytes | None = None):
    info = parse(data)
    actions = []
    if info["ihdr"] is None:
        return None, ["Não foi possível localizar as dimensões da imagem (IHDR)"], []
    w, h, depth, ctype, comp, filt, interlace = info["ihdr"]
    chunks = info["chunks"]
    idat = b"".join(body for typ, body, _ in chunks if typ == b"IDAT")
    if "Assinatura PNG danificada" in info["problems"]:
        actions.append("Assinatura PNG restaurada")
    bad_crc = [p for p in info["problems"] if p.startswith("CRC")]
    if bad_crc:
        actions.append(f"CRC recalculado em {len(bad_crc)} bloco(s)")

    # tenta descomprimir os dados da imagem
    d = zlib.decompressobj()
    try:
        raw = d.decompress(idat)
    except zlib.error:
        raw = b""
        # descomprime até onde for possível
        d = zlib.decompressobj()
        for k in range(0, len(idat), 1024):
            try:
                raw += d.decompress(idat[k:k + 1024])
            except zlib.error:
                break
    bpp_bits = CHANNELS.get(ctype, 1) * depth
    row = 1 + (w * bpp_bits + 7) // 8
    expected = row * h
    out_chunks = []
    if interlace == 0 and len(raw) < expected:
        good_rows = len(raw) // row
        raw = raw[:good_rows * row] + (b"\x00" * row) * (h - good_rows)
        new_idat = zlib.compress(raw, 9)
        actions.append(f"Imagem reconstruída: {good_rows} de {h} linhas recuperadas (o resto fica preto)")
        for typ, body, _ in chunks:
            if typ in (b"IDAT", b"IEND"):
                continue
            out_chunks.append((typ, body))
        out_chunks.append((b"IDAT", new_idat))
    else:
        for typ, body, _ in chunks:
            if typ == b"IEND":
                continue
            out_chunks.append((typ, body))
        if info["truncated"]:
            actions.append("Blocos danificados descartados")
    if not info["iend"]:
        actions.append("Bloco final IEND adicionado")
    out = SIG + b"".join(_chunk(t, b) for t, b in out_chunks) + _chunk(b"IEND", b"")
    if not actions:
        actions.append("Nenhum problema estrutural encontrado")
    return out, actions, []
