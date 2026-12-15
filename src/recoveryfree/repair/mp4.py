"""Reparo de vídeos MP4 / MOV (celulares, câmeras, GoPro, drones).

Caso mais comum de vídeo corrompido em cartão SD: a câmera desligou, a
bateria acabou ou o cartão foi removido DURANTE a gravação. Os dados do
vídeo (bloco "mdat") estão no cartão, mas o índice (bloco "moov"), que é
gravado só no final, nunca foi escrito — e nenhum player abre o arquivo.

Como reparamos (técnica semelhante à do programa "untrunc"):
1. Você fornece um VÍDEO DE REFERÊNCIA que funciona, gravado pelo mesmo
   aparelho com as mesmas configurações (resolução/FPS).
2. Lemos dele as configurações do codificador (H.264 ou H.265) e a taxa de quadros.
3. Percorremos os dados brutos do vídeo corrompido identificando cada quadro.
4. Escrevemos um índice novo. O resultado é um MP4 que abre normalmente.
   (Nesta versão o áudio é descartado; apenas a imagem é reconstruída.)
"""
from __future__ import annotations

import mmap
import os
import struct

CONTAINERS = {b"moov", b"trak", b"mdia", b"minf", b"stbl", b"edts", b"dinf", b"udta"}
TOP = {b"ftyp", b"moov", b"mdat", b"free", b"skip", b"wide", b"uuid", b"meta", b"pdin",
       b"moof", b"mfra", b"styp", b"sidx", b"udta", b"junk", b"pnot", b"PICT"}


# --------------------------------------------------------------- caixas MP4
def iter_boxes(buf, start: int, end: int):
    pos = start
    while pos + 8 <= end:
        size, typ = struct.unpack_from(">I4s", buf, pos)
        hl = 8
        if size == 1:
            if pos + 16 > end:
                break
            size = struct.unpack_from(">Q", buf, pos + 8)[0]
            hl = 16
        elif size == 0:
            size = end - pos
        if size < hl:
            break
        yield typ, pos, hl, min(pos + size, end), pos + size > end
        pos += size


def find_box(buf, start, end, path):
    for typ, pos, hl, bend, _ in iter_boxes(buf, start, end):
        if typ == path[0]:
            if len(path) == 1:
                return pos, hl, bend
            r = find_box(buf, pos + hl, bend, path[1:])
            if r:
                return r
    return None


def top_level(buf):
    out = []
    for typ, pos, hl, bend, trunc in iter_boxes(buf, 0, len(buf)):
        if typ not in TOP:
            break
        out.append((typ, pos, hl, bend, trunc))
    return out


def box(typ: bytes, payload: bytes) -> bytes:
    return struct.pack(">I", 8 + len(payload)) + typ + payload


def fullbox(typ: bytes, version: int, flags: int, payload: bytes) -> bytes:
    return box(typ, struct.pack(">I", (version << 24) | flags) + payload)


# ---------------------------------------------------------- referência
class RefInfo:
    def __init__(self):
        self.codec = None
        self.stsd = None
        self.tkhd_wh = b"\0" * 8
        self.timescale = 30000
        self.delta = 1001
        self.length_size = 4
        self.ftyp = None
        self.max_sample = 32 * 1024 * 1024
        self.pps_ids = None


def read_reference(path: str) -> RefInfo | None:
    with open(path, "rb") as fh:
        buf = fh.read()
    info = RefInfo()
    moov = None
    for typ, pos, hl, bend, _ in top_level(buf):
        if typ == b"ftyp":
            info.ftyp = buf[pos:bend]
        if typ == b"moov":
            moov = (pos, hl, bend)
    if not moov:
        return None
    for typ, pos, hl, bend, _ in iter_boxes(buf, moov[0] + moov[1], moov[2]):
        if typ != b"trak":
            continue
        hdlr = find_box(buf, pos + hl, bend, [b"mdia", b"hdlr"])
        if not hdlr or buf[hdlr[0] + hdlr[1] + 8:hdlr[0] + hdlr[1] + 12] != b"vide":
            continue
        tkhd = find_box(buf, pos + hl, bend, [b"tkhd"])
        if tkhd:
            info.tkhd_wh = buf[tkhd[2] - 8:tkhd[2]]
        mdhd = find_box(buf, pos + hl, bend, [b"mdia", b"mdhd"])
        if mdhd:
            p = mdhd[0] + mdhd[1]
            ver = buf[p]
            info.timescale = struct.unpack_from(">I", buf, p + (20 if ver == 1 else 12))[0]
        stsd = find_box(buf, pos + hl, bend, [b"mdia", b"minf", b"stbl", b"stsd"])
        if stsd:
            info.stsd = buf[stsd[0]:stsd[2]]
            entry = info.stsd[20:24]
            info.codec = "hevc" if entry in (b"hvc1", b"hev1") else "avc" if entry in (b"avc1", b"avc3") else None
            k = info.stsd.find(b"avcC")
            if k > 0 and k + 9 <= len(info.stsd):
                info.length_size = (info.stsd[k + 8] & 3) + 1
            k = info.stsd.find(b"hvcC")
            if k > 0 and k + 26 <= len(info.stsd):
                info.length_size = (info.stsd[k + 4 + 21] & 3) + 1
        stsz = find_box(buf, pos + hl, bend, [b"mdia", b"minf", b"stbl", b"stsz"])
        if stsz:
            p = stsz[0] + stsz[1]
            fixed, cnt = struct.unpack_from(">II", buf, p + 4)
            if fixed:
                info.max_sample = fixed * 3
            elif cnt:
                sizes = struct.unpack_from(f">{cnt}I", buf, p + 12)
                info.max_sample = max(max(sizes) * 3, 256 * 1024)
        if info.stsd and info.codec == "avc":
            k = info.stsd.find(b"avcC")
            try:
                c = info.stsd[k + 4:]
                n_sps = c[5] & 0x1F
                q = 6
                for _ in range(n_sps):
                    q += 2 + struct.unpack_from(">H", c, q)[0]
                n_pps = c[q]
                q += 1
                ids = set()
                for _ in range(n_pps):
                    ln = struct.unpack_from(">H", c, q)[0]
                    v = NalParser._ue_values(bytes(c[q + 3:q + 11]), 1)
                    if v:
                        ids.add(v[0][0])
                    q += 2 + ln
                info.pps_ids = ids or None
            except (IndexError, struct.error):
                pass
        stts = find_box(buf, pos + hl, bend, [b"mdia", b"minf", b"stbl", b"stts"])
        if stts:
            p = stts[0] + stts[1]
            if struct.unpack_from(">I", buf, p + 4)[0] > 0:
                info.delta = struct.unpack_from(">I", buf, p + 12)[0] or info.delta
        break
    return info if info.codec and info.stsd else None


# ------------------------------------------------------ análise de quadros
class NalParser:
    def __init__(self, codec: str, ls: int, buf, end: int, max_size: int = 32 * 1024 * 1024, pps_ids=None):
        self.codec = codec
        self.ls = ls
        self.buf = buf
        self.end = end
        self.max_size = max_size
        self.pps_ids = pps_ids

    @staticmethod
    def _ue_values(data: bytes, count: int):
        """Lê `count` números exp-Golomb (ue) do início de `data`."""
        bits = "".join(f"{b:08b}" for b in data[:8])
        out = []
        i = 0
        for _ in range(count):
            z = 0
            while i < len(bits) and bits[i] == "0":
                z += 1
                i += 1
            if i >= len(bits) or z > 16:
                return None
            i += 1
            val = int(bits[i:i + z] or "0", 2) + (1 << z) - 1
            i += z
            out.append(val)
        return out, i

    def plausible(self, pos: int, r=None) -> bool:
        """Verificação extra do cabeçalho da fatia (evita confundir áudio com vídeo)."""
        r = r or self.at(pos)
        if not r:
            return False
        size, vcl, starts, key = r
        b = self.buf
        if b[pos + size - 1] == 0:
            return False  # um NAL sempre termina com o bit de parada
        ls = self.ls
        if not vcl:
            h0 = b[pos + ls]
            L = size - ls
            if self.codec == "avc":
                t, ref = h0 & 0x1F, (h0 >> 5) & 3
                limits = {7: (512, True), 8: (512, True), 9: (8, False), 6: (65536, False)}
                if t not in limits:
                    return False
                lim, need_ref = limits[t]
                if t == 6 and b[pos + size - 1] != 0x80:
                    return False  # SEI termina com o byte de alinhamento 0x80
                return L <= lim and (ref != 0) == need_ref
            t = (h0 >> 1) & 0x3F
            lim = {32: 1024, 33: 1024, 34: 1024, 35: 8, 39: 65536, 40: 65536}.get(t)
            if t in (39, 40) and b[pos + size - 1] != 0x80:
                return False
            return lim is not None and L <= lim
        if self.codec == "avc":
            v = self._ue_values(bytes(b[pos + ls + 1:pos + ls + 9]), 3)
            if not v:
                return False
            first_mb, slice_type, pps = v[0]
            pps_ok = pps in self.pps_ids if self.pps_ids else pps <= 8
            return slice_type <= 9 and pps_ok and (first_mb == 0 or not starts)
        t = (b[pos + ls] >> 1) & 0x3F
        bits = "".join(f"{x:08b}" for x in bytes(b[pos + ls + 2:pos + ls + 6]))
        skip = 2 if 16 <= t <= 23 else 1   # first_slice_segment (+ no_output_of_prior_pics)
        rest = bits[skip:] + "0" * skip
        if not rest:
            return False
        v = self._ue_values(int(rest, 2).to_bytes(len(rest) // 8, "big"), 1)
        return bool(v) and v[0][0] <= 63

    def at(self, pos: int):
        """(tamanho_total, vcl, inicia_quadro, chave) ou None."""
        b = self.buf
        ls = self.ls
        if pos + ls + 3 > self.end:
            return None
        L = int.from_bytes(b[pos:pos + ls], "big")
        if L < 2 or L > self.max_size or pos + ls + L > self.end:
            return None
        h0 = b[pos + ls]
        if h0 & 0x80:
            return None
        if self.codec == "avc":
            t = h0 & 0x1F
            if t == 0 or t > 12:
                return None
            vcl = 1 <= t <= 5
            first = bool(b[pos + ls + 1] & 0x80) if vcl else False
            starts = (t in (6, 7, 8, 9)) or (vcl and first)
            return ls + L, vcl, starts, t == 5
        h1 = b[pos + ls + 1]
        t = (h0 >> 1) & 0x3F
        layer = ((h0 & 1) << 5) | (h1 >> 3)
        if layer != 0 or (h1 & 7) == 0:
            return None
        vcl = t <= 9 or 16 <= t <= 21
        if not vcl and not (32 <= t <= 40):
            return None
        first = bool(b[pos + ls + 2] & 0x80) if vcl else False
        starts = (t in (32, 33, 34, 35, 39)) or (vcl and first)
        return ls + L, vcl, starts, 16 <= t <= 21

    def chain_ok(self, pos: int, k: int) -> bool:
        for _ in range(k):
            if pos == self.end:
                return True
            r = self.at(pos)
            if not r:
                return False
            pos += r[0]
        return True

    def resync(self, pos: int):
        b = self.buf
        while pos < self.end:
            z = b.find(b"\x00", pos, self.end)
            if z < 0:
                return None
            r = self.at(z)
            if r and r[2] and self.plausible(z, r):
                return z
            pos = z + 1
        return None

    def samples(self, start: int, progress=None):
        """Lista de quadros: [(posição, tamanho, é_quadro_chave)]."""
        out = []
        cur = None  # [inicio, fim, tem_vcl, chave]
        last_report = 0

        def close():
            if cur and cur[2]:
                out.append((cur[0], cur[1] - cur[0], cur[3]))

        pos = start
        r = self.at(pos)
        if not (r and r[2] and self.plausible(pos, r)):
            pos = self.resync(pos)
        while pos is not None and pos < self.end:
            r = self.at(pos)
            ok = r is not None and self.plausible(pos, r)
            if ok and cur is not None and cur[2] and not r[1] and not r[2]:
                ok = False  # após a imagem, só pode vir o início de outro quadro
            if not ok:
                close()
                cur = None
                pos = self.resync(pos + 1)
                continue
            size, vcl, starts, key = r
            if cur is not None and cur[2] and starts:
                close()
                cur = None
            if cur is None:
                if not starts:
                    pos = self.resync(pos + 1)
                    continue
                cur = [pos, pos, False, False]
            if vcl:
                cur[2] = True
                cur[3] = cur[3] or key
            pos += size
            cur[1] = pos
            if progress and pos - last_report > 16 * 1024 * 1024:
                last_report = pos
                progress(pos / self.end)
        close()
        # o vídeo precisa começar em um quadro-chave
        while out and not out[0][2]:
            out.pop(0)
        return out


# ----------------------------------------------------------- montagem
def build_moov(ref: RefInfo, sample_sizes, keys, offsets) -> bytes:
    n = len(sample_sizes)
    dur = n * ref.delta
    ts = ref.timescale
    matrix = struct.pack(">9I", 0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000)
    mvhd = fullbox(b"mvhd", 0, 0, struct.pack(">IIII", 0, 0, ts, dur) + struct.pack(">IH", 0x10000, 0x100)
                   + b"\0" * 10 + matrix + b"\0" * 24 + struct.pack(">I", 2))
    tkhd = fullbox(b"tkhd", 0, 3, struct.pack(">IIIII", 0, 0, 1, 0, dur) + b"\0" * 8
                   + struct.pack(">HHHH", 0, 0, 0, 0) + matrix + ref.tkhd_wh)
    mdhd = fullbox(b"mdhd", 0, 0, struct.pack(">IIIIHH", 0, 0, ts, dur, 0x55C4, 0))
    hdlr = fullbox(b"hdlr", 0, 0, b"\0" * 4 + b"vide" + b"\0" * 12 + b"VideoHandler\0")
    vmhd = fullbox(b"vmhd", 0, 1, b"\0" * 8)
    dinf = box(b"dinf", fullbox(b"dref", 0, 0, struct.pack(">I", 1) + fullbox(b"url ", 0, 1, b"")))
    stts = fullbox(b"stts", 0, 0, struct.pack(">III", 1, n, ref.delta))
    stss = fullbox(b"stss", 0, 0, struct.pack(">I", len(keys)) + b"".join(struct.pack(">I", k) for k in keys))
    stsc = fullbox(b"stsc", 0, 0, struct.pack(">IIII", 1, 1, 1, 1))
    stsz = fullbox(b"stsz", 0, 0, struct.pack(">II", 0, n) + struct.pack(f">{n}I", *sample_sizes))
    if offsets and offsets[-1] > 0xFFFFFFFF:
        stco = fullbox(b"co64", 0, 0, struct.pack(">I", n) + struct.pack(f">{n}Q", *offsets))
    else:
        stco = fullbox(b"stco", 0, 0, struct.pack(">I", n) + struct.pack(f">{n}I", *offsets))
    stbl = box(b"stbl", ref.stsd + stts + stss + stsc + stsz + stco)
    minf = box(b"minf", vmhd + dinf + stbl)
    mdia = box(b"mdia", mdhd + hdlr + minf)
    trak = box(b"trak", tkhd + mdia)
    return box(b"moov", mvhd + trak)


def analyze(buf):
    boxes = top_level(buf)
    types = [b[0] for b in boxes]
    problems = []
    start = 0
    if not boxes:
        k = bytes(buf[:1 << 20]).find(b"ftyp")
        if k >= 4:
            start = k - 4
            problems.append(f"{start} bytes de lixo antes do início do vídeo")
            boxes = top_level(memoryview(buf)[start:])
            types = [b[0] for b in boxes]
        else:
            problems.append("Estrutura MP4/MOV não reconhecida no início do arquivo")
    if boxes and b"moov" not in types:
        problems.append("Índice do vídeo (moov) ausente — a gravação foi interrompida. "
                        "Use um vídeo de referência do mesmo aparelho para reconstruir")
    for typ, pos, hl, bend, trunc in boxes:
        if trunc:
            problems.append(f"Bloco '{typ.decode(errors='replace')}' cortado: o arquivo está incompleto")
    return start, boxes, problems


def diagnose_path(path: str):
    with open(path, "rb") as fh:
        size = os.fstat(fh.fileno()).st_size
        if size == 0:
            return False, ["Arquivo vazio (0 bytes)"], False
        mm = mmap.mmap(fh.fileno(), 0, access=mmap.ACCESS_READ)
        try:
            start, boxes, problems = analyze(mm)
        finally:
            mm.close()
    needs_ref = any("moov" in p for p in problems)
    return not problems, problems, needs_ref


def repair_path(path: str, out_path: str, reference: str | None = None, progress=None):
    """Devolve (ok, ações)."""
    actions = []
    with open(path, "rb") as fh:
        mm = mmap.mmap(fh.fileno(), 0, access=mmap.ACCESS_READ)
        try:
            start, boxes, problems = analyze(mm)
            types = [b[0] for b in boxes]
            if boxes and b"moov" in types:
                # índice existe: corrige lixo inicial e tamanhos de blocos cortados
                with open(out_path, "wb") as out:
                    for typ, pos, hl, bend, trunc in boxes:
                        p = start + pos
                        e = start + bend
                        if trunc and typ == b"mdat":
                            size = e - p
                            if hl == 16:
                                out.write(struct.pack(">I4sQ", 1, b"mdat", size))
                            else:
                                out.write(struct.pack(">I4s", size, b"mdat"))
                            out.write(mm[p + hl:e])
                            actions.append("Tamanho do bloco de dados (mdat) corrigido")
                        elif trunc:
                            actions.append(f"Bloco cortado '{typ.decode(errors='replace')}' descartado")
                        else:
                            out.write(mm[p:e])
                if start:
                    actions.append(f"Removidos {start} bytes de lixo do início")
                if not actions:
                    actions.append("Nenhum problema estrutural encontrado")
                return True, actions
            if not reference:
                return False, ["O índice do vídeo (moov) está faltando. Selecione um VÍDEO DE REFERÊNCIA "
                               "(que funcione) gravado pelo mesmo aparelho com as mesmas configurações"]
            ref = read_reference(reference)
            if not ref:
                return False, ["O vídeo de referência não pôde ser lido ou não usa H.264/H.265"]
            mdat = None
            for typ, pos, hl, bend, trunc in boxes:
                if typ == b"mdat":
                    mdat = (start + pos + hl, len(mm))
            if mdat is None:
                k = mm.find(b"mdat")
                mdat = (k + 4 if k >= 4 else start, len(mm))
            parser = NalParser(ref.codec, ref.length_size, mm, mdat[1], ref.max_sample, ref.pps_ids)
            samples = parser.samples(mdat[0], progress)
            if len(samples) < 2:
                return False, ["Não foram encontrados quadros de vídeo compatíveis com a referência. "
                               "Confira se a referência é do mesmo aparelho e das mesmas configurações"]
            ftyp = ref.ftyp or box(b"ftyp", b"isom\0\0\x02\0isomiso2avc1mp41")
            total = sum(s[1] for s in samples)
            large = total + 16 > 0xFFFFFFFF
            hdr = struct.pack(">I4sQ", 1, b"mdat", total + 16) if large else struct.pack(">I4s", total + 8, b"mdat")
            pos = len(ftyp) + len(hdr)
            sizes, keys, offsets = [], [], []
            with open(out_path, "wb") as out:
                out.write(ftyp)
                out.write(hdr)
                for i, (s, ln, key) in enumerate(samples):
                    out.write(mm[s:s + ln])
                    sizes.append(ln)
                    offsets.append(pos)
                    if key:
                        keys.append(i + 1)
                    pos += ln
                out.write(build_moov(ref, sizes, keys or [1], offsets))
            secs = len(samples) * ref.delta / ref.timescale
            actions.append(f"Índice reconstruído: {len(samples)} quadros (~{secs:.0f} s de vídeo)")
            actions.append("Áudio não incluído nesta versão (apenas imagem)")
            return True, actions
        finally:
            mm.close()
