"""Reparo de fotos JPEG.

Problemas tratados:
- lixo antes do início da foto (bytes antes de FFD8);
- segmentos de cabeçalho corrompidos (são descartados/ressincronizados);
- foto cortada (sem marcador final FFD9) → fecha o arquivo para que abra;
- dados extras depois do fim da foto → removidos;
- cabeçalho destruído → "transplante" do cabeçalho de uma foto de referência
  tirada pela MESMA câmera, com as mesmas configurações;
- extração das pré-visualizações embutidas (miniaturas EXIF / prévia de RAW).
"""
from __future__ import annotations

import struct

SOF = {0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF}
HEADER_KEEP = {0xC4, 0xDB, 0xDD, 0xCC} | SOF


def _scan_end(data: bytes, pos: int):
    """A partir dos dados comprimidos, devolve (posição do próximo marcador, marcador) ou (None, None)."""
    n = len(data)
    while True:
        j = data.find(b"\xFF", pos)
        if j < 0 or j + 1 >= n:
            return None, None
        nb = data[j + 1]
        if nb == 0x00 or nb == 0xFF or 0xD0 <= nb <= 0xD7:
            pos = j + 1
            continue
        return j, nb


def parse(data: bytes):
    """Analisa a estrutura. Devolve dict com segmentos, posições e problemas."""
    info = {"start": data.find(b"\xFF\xD8\xFF"), "segments": [], "sos": [], "eoi": None,
            "problems": [], "sof": False, "dqt": False, "dht": False}
    st = info["start"]
    if st < 0:
        info["problems"].append("Cabeçalho JPEG (FFD8) não encontrado — início do arquivo destruído")
        return info
    if st > 0:
        info["problems"].append(f"{st} bytes de lixo antes do início da foto")
    pos = st + 2
    n = len(data)
    while pos < n - 1:
        if data[pos] != 0xFF:
            # ressincroniza no próximo marcador de cabeçalho conhecido
            nxt = -1
            for m in (b"\xFF\xDB", b"\xFF\xC4", b"\xFF\xC0", b"\xFF\xC2", b"\xFF\xDA"):
                k = data.find(m, pos)
                if k >= 0 and (nxt < 0 or k < nxt):
                    nxt = k
            info["problems"].append(f"Segmento corrompido na posição {pos}")
            if nxt < 0:
                break
            pos = nxt
            continue
        m = data[pos + 1]
        if m == 0xFF:
            pos += 1
            continue
        if m == 0xD9:
            info["eoi"] = pos
            break
        if 0xD0 <= m <= 0xD7 or m == 0x01:
            pos += 2
            continue
        if pos + 4 > n:
            break
        ln = struct.unpack_from(">H", data, pos + 2)[0]
        if ln < 2 or pos + 2 + ln > n or not (0xC0 <= m <= 0xFE):
            info["problems"].append(f"Segmento 0x{m:02X} com tamanho inválido na posição {pos}")
            pos += 2
            continue
        info["segments"].append((m, pos, 2 + ln))
        if m in SOF:
            info["sof"] = True
        elif m == 0xDB:
            info["dqt"] = True
        elif m == 0xC4:
            info["dht"] = True
        if m == 0xDA:
            info["sos"].append(pos)
            nxt, mk = _scan_end(data, pos + 2 + ln)
            if nxt is None:
                break
            pos = nxt
            continue
        pos += 2 + ln
    if not info["sos"]:
        info["problems"].append("Não há dados de imagem (marcador SOS ausente)")
    if not info["sof"]:
        info["problems"].append("Faltam informações de dimensão da imagem (SOF)")
    if not info["dqt"]:
        info["problems"].append("Faltam tabelas de quantização (DQT)")
    if info["eoi"] is None and info["sos"]:
        info["problems"].append("Foto cortada: marcador de fim (FFD9) ausente — a parte final pode ficar cinza")
    elif info["eoi"] is not None and len(data) - (info["eoi"] + 2) > 0:
        extra = len(data) - (info["eoi"] + 2)
        if data[info["eoi"] + 2:].strip(b"\0\xFF"):
            info["problems"].append(f"{extra} bytes de dados extras após o fim da foto")
    return info


def _decode_ok(data: bytes) -> tuple[bool, str]:
    try:
        import io

        from PIL import Image
        im = Image.open(io.BytesIO(data))
        im.load()
        return True, ""
    except ImportError:
        return True, ""
    except Exception as e:
        return False, str(e)


def diagnose(data: bytes):
    info = parse(data)
    problems = list(info["problems"])
    if not problems:
        ok, err = _decode_ok(data)
        if not ok:
            problems.append(f"Erro ao decodificar a imagem: {err}")
    needs_ref = info["start"] < 0 or not info["sof"] or not info["dqt"] or not info["sos"]
    return not problems, problems, needs_ref


def header_of(ref: bytes) -> bytes | None:
    """Cabeçalho completo (do FFD8 até o fim do primeiro segmento SOS) da foto de referência."""
    info = parse(ref)
    if info["start"] < 0 or not info["sos"]:
        return None
    sos = info["sos"][0]
    for m, p, ln in info["segments"]:
        if p == sos:
            return ref[info["start"]:p + ln]
    return None


def extract_embedded(data: bytes, min_size: int = 4096) -> list[bytes]:
    """Extrai JPEGs embutidos (miniatura EXIF, prévia de arquivos RAW)."""
    out = []
    pos = 3
    while True:
        k = data.find(b"\xFF\xD8\xFF", pos)
        if k < 0:
            break
        info = parse(data[k:])
        if info["eoi"] is not None and info["sof"] and info["sos"]:
            end = k + info["eoi"] + 2
            if end - k >= min_size:
                out.append(data[k:end])
            pos = end
        else:
            pos = k + 3
    return out


def repair(data: bytes, reference: bytes | None = None):
    actions: list[str] = []
    extras: list[tuple[str, bytes]] = []
    info = parse(data)

    if info["start"] < 0 or not info["sof"] or not info["dqt"] or not info["sos"]:
        if reference is None:
            for i, emb in enumerate(extract_embedded(data, 2048)):
                extras.append((f"_previa{i + 1}.jpg", emb))
            if extras:
                actions.append(f"{len(extras)} pré-visualização(ões) embutida(s) extraída(s)")
            return None, actions + ["O cabeçalho está destruído: selecione uma foto de REFERÊNCIA "
                                    "(tirada pela mesma câmera/celular, mesma resolução) para reconstruí-lo"], extras
        hdr = header_of(reference)
        if not hdr:
            return None, ["A foto de referência também está danificada"], extras
        sos = info["sos"][0] if info["sos"] else -1
        if sos < 0:
            # restos do cabeçalho original: procura o marcador SOS diretamente
            k = data.find(b"\xFF\xDA", 0, 256 * 1024)
            if k >= 0 and k + 4 <= len(data) and 6 <= struct.unpack_from(">H", data, k + 2)[0] <= 20:
                sos = k
        if sos >= 0:
            ln = struct.unpack_from(">H", data, sos + 2)[0]
            body = data[sos + 2 + ln:]
        else:
            # pula a região inicial destruída (zeros) e usa o restante como dados da imagem
            k = 0
            while k < len(data) and data[k] in (0x00, 0xFF):
                k += 1
            # sem zeros no início: o cabeçalho original (sobrescrito por lixo) tinha
            # aproximadamente o mesmo tamanho do cabeçalho da referência
            start = k if k > 0 else min(len(hdr), len(data) // 4)
            body = data[start:]
        out = bytearray(hdr) + body
        actions.append("Cabeçalho reconstruído a partir da foto de referência")
    else:
        st = info["start"]
        if st > 0:
            actions.append(f"Removidos {st} bytes de lixo do início")
        out = bytearray(b"\xFF\xD8")
        bad = [p for p in info["problems"] if "Segmento" in p]
        sos0 = info["sos"][0]
        for m, p, ln in info["segments"]:
            if p >= sos0:
                break
            out += data[p:p + ln]
        end = info["eoi"] + 2 if info["eoi"] is not None else len(data)
        out += data[sos0:end]
        if bad:
            actions.append(f"{len(bad)} segmento(s) de cabeçalho corrompido(s) descartado(s)")
        if info["eoi"] is not None and len(data) > info["eoi"] + 2:
            actions.append("Dados extras após o fim da foto removidos")

    # garante o fechamento correto
    while out.endswith(b"\xFF") and not out.endswith(b"\xFF\xD9"):
        out = out[:-1]
    if not out.endswith(b"\xFF\xD9"):
        out += b"\xFF\xD9"
        actions.append("Marcador de fim (FFD9) adicionado — a foto agora abre (parte perdida aparece cinza)")
    emb = extract_embedded(bytes(out))
    for i, e in enumerate(emb):
        extras.append((f"_previa{i + 1}.jpg", e))
    if emb:
        actions.append(f"{len(emb)} pré-visualização(ões) embutida(s) extraída(s) como arquivo extra")
    if not actions:
        actions.append("Nenhum problema estrutural encontrado")
    return bytes(out), actions, extras
