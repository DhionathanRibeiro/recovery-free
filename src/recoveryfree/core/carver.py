"""Varredura profunda (file carving).

Quando o sistema de arquivos está corrompido, formatado ou "RAW", ainda é
possível encontrar arquivos procurando suas ASSINATURAS (os primeiros bytes
que todo JPEG, MP4, PDF… possuem) e calculando onde cada arquivo termina
lendo a própria estrutura interna do formato.

Arquivos sempre começam no início de um setor (múltiplo de 512 bytes), então
só os inícios de setor são verificados — isso deixa a busca muito mais rápida.
"""
from __future__ import annotations

import re
import struct

from .filesystems.common import Cancelled
from .models import CARVED, FoundFile

SECTOR = 512
MB = 1024 * 1024
GB = 1024 * MB


class Src:
    """Acesso com cache a partir de um deslocamento absoluto do dispositivo."""

    BLOCK = 1 * MB

    def __init__(self, reader, base: int):
        self.reader = reader
        self.base = base
        self.limit = max(0, (reader.size or 0) - base) if reader.size else 1 << 62
        self._cache: dict[int, bytes] = {}

    def read(self, pos: int, n: int) -> bytes:
        if pos < 0 or n <= 0 or pos >= self.limit:
            return b""
        n = min(n, self.limit - pos)
        out = []
        while n > 0:
            blk = pos // self.BLOCK
            data = self._cache.get(blk)
            if data is None:
                if len(self._cache) > 16:
                    self._cache.clear()
                data = self.reader.read(self.base + blk * self.BLOCK, self.BLOCK)
                self._cache[blk] = data
            o = pos - blk * self.BLOCK
            piece = data[o:o + n]
            if not piece:
                break
            out.append(piece)
            pos += len(piece)
            n -= len(piece)
        return b"".join(out)

    def find(self, needle: bytes, start: int, end: int) -> int:
        step = 4 * MB
        pos = start
        end = min(end, self.limit)
        while pos < end:
            buf = self.read(pos, min(step + len(needle), end - pos))
            if not buf:
                return -1
            i = buf.find(needle)
            if i >= 0:
                return pos + i
            pos += step
        return -1


# --------------------------------------------------------------------------
#  Medidores de tamanho: devolvem (tamanho|None, extensão, completo?) ou None
# --------------------------------------------------------------------------

def m_jpeg(s: Src):
    pos = 2
    seen_sof = False
    max_size = 120 * MB
    while pos < max_size:
        hdr = s.read(pos, 4)
        if len(hdr) < 2:
            return None
        if hdr[0] != 0xFF:
            return None
        m = hdr[1]
        if m == 0xFF:
            pos += 1
            continue
        if m == 0xD9:
            return pos + 2, "jpg", True
        if 0xD0 <= m <= 0xD7 or m == 0x01:
            pos += 2
            continue
        if len(hdr) < 4:
            return None
        ln = struct.unpack(">H", hdr[2:4])[0]
        if ln < 2:
            return None
        if m in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
            seen_sof = True
        if m == 0xDA:
            if not seen_sof:
                return None
            pos += 2 + ln
            # dados comprimidos: procura o próximo marcador real
            while pos < max_size:
                buf = s.read(pos, 1 * MB)
                if not buf:
                    return (pos, "jpg", False) if pos > 1024 else None
                i = 0
                found = None
                while True:
                    j = buf.find(b"\xFF", i)
                    if j < 0 or j + 1 >= len(buf):
                        break
                    nb = buf[j + 1]
                    if nb == 0x00 or nb == 0xFF or 0xD0 <= nb <= 0xD7:
                        i = j + 1
                        continue
                    found = j
                    break
                if found is not None:
                    pos += found
                    break
                pos += max(1, len(buf) - 1)
            continue
        if not (0xC0 <= m <= 0xFE):
            return None
        pos += 2 + ln
    return None


def m_png(s: Src):
    pos = 8
    first = True
    while pos < 200 * MB:
        h = s.read(pos, 8)
        if len(h) < 8:
            return (pos, "png", False) if not first else None
        ln = struct.unpack(">I", h[:4])[0]
        typ = h[4:8]
        if not typ.isalpha() or ln > 100 * MB:
            return (pos, "png", False) if not first else None
        if first and typ != b"IHDR":
            return None
        first = False
        pos += 12 + ln
        if typ == b"IEND":
            return pos, "png", True
    return None


def m_gif(s: Src):
    h = s.read(0, 13)
    if len(h) < 13:
        return None
    flags = h[10]
    pos = 13
    if flags & 0x80:
        pos += 3 * (2 ** ((flags & 7) + 1))
    frames = 0
    while pos < 60 * MB:
        b = s.read(pos, 1)
        if not b:
            return None
        t = b[0]
        if t == 0x3B:
            return (pos + 1, "gif", True) if frames else None
        if t == 0x2C:
            d = s.read(pos, 10)
            if len(d) < 10:
                return None
            pos += 10
            if d[9] & 0x80:
                pos += 3 * (2 ** ((d[9] & 7) + 1))
            pos += 1  # LZW min code size
            frames += 1
        elif t == 0x21:
            pos += 2
        else:
            return None
        # sub-blocos
        while True:
            b = s.read(pos, 1)
            if not b:
                return None
            pos += 1 + b[0]
            if b[0] == 0:
                break
    return None


def m_bmp(s: Src):
    h = s.read(0, 30)
    if len(h) < 30:
        return None
    size, res, off, dib = struct.unpack_from("<IIII", h, 2)
    if res != 0 or dib not in (12, 40, 52, 56, 108, 124) or not (26 <= off < size) or size > 300 * MB:
        return None
    return size, "bmp", True


def m_pdf(s: Src):
    pos = 5
    end = None
    limit = 500 * MB
    while pos < limit:
        i = s.find(b"%%EOF", pos, limit)
        if i < 0:
            break
        end = i + 5
        tail = s.read(end, 64)
        k = 0
        while k < len(tail) and tail[k] in b"\r\n \t":
            k += 1
        end += min(k, 2)
        rest = tail[k:k + 8]
        if rest[:1].isdigit() or rest.startswith(b"xref") or rest.startswith(b"%"):
            pos = end
            continue  # atualização incremental: continua
        return end, "pdf", True
    return (end, "pdf", True) if end else None


def _zip_kind(s: Src, size: int) -> str:
    h = s.read(0, 30)
    nlen = struct.unpack_from("<H", h, 26)[0]
    first = s.read(30, nlen)
    sample = s.read(max(0, size - 256 * 1024), min(size, 256 * 1024))
    if first == b"mimetype":
        xlen = struct.unpack_from("<H", h, 28)[0]
        mt = s.read(30 + nlen + xlen, 60)
        for key, ext in ((b"opendocument.text", "odt"), (b"opendocument.spreadsheet", "ods"),
                         (b"opendocument.presentation", "odp"), (b"epub", "epub")):
            if key in mt:
                return ext
    if b"word/" in sample:
        return "docx"
    if b"xl/" in sample:
        return "xlsx"
    if b"ppt/" in sample:
        return "pptx"
    if b"AndroidManifest.xml" in sample:
        return "apk"
    if b"META-INF/MANIFEST.MF" in sample:
        return "jar"
    return "zip"


def m_zip(s: Src):
    h = s.read(0, 30)
    if len(h) < 30:
        return None
    ver = struct.unpack_from("<H", h, 4)[0]
    if ver > 100:
        return None
    pos = 0
    limit = 4 * GB
    while pos < limit:
        i = s.find(b"PK\x05\x06", pos, limit)
        if i < 0:
            return None
        e = s.read(i, 22)
        if len(e) < 22:
            return None
        cd_size, cd_off, clen = struct.unpack_from("<IIH", e, 12)
        if cd_off + cd_size == i or cd_off == 0xFFFFFFFF:
            size = i + 22 + clen
            return size, _zip_kind(s, size), True
        pos = i + 4
    return None


def m_7z(s: Src):
    h = s.read(0, 32)
    if len(h) < 32:
        return None
    off, sz = struct.unpack_from("<QQ", h, 12)
    total = 32 + off + sz
    if sz == 0 or total > 64 * GB:
        return None
    return total, "7z", True


def _vint(s: Src, pos: int):
    v = 0
    shift = 0
    for k in range(10):
        b = s.read(pos + k, 1)
        if not b:
            return None, pos
        v |= (b[0] & 0x7F) << shift
        shift += 7
        if not b[0] & 0x80:
            return v, pos + k + 1
    return None, pos


def m_rar(s: Src):
    sig = s.read(0, 8)
    limit = 16 * GB
    if sig.startswith(b"Rar!\x1a\x07\x01\x00"):
        pos = 8
        while pos < limit:
            hsize, p = _vint(s, pos + 4)
            if hsize is None or hsize == 0 or hsize > 2 * MB:
                return None
            htype, q = _vint(s, p)
            flags, q = _vint(s, q)
            data = 0
            if flags is None:
                return None
            if flags & 1:
                _, q = _vint(s, q)
            if flags & 2:
                data, q = _vint(s, q)
            pos = p + hsize + (data or 0)
            if htype == 5:
                return pos, "rar", True
        return None
    pos = 7
    while pos < limit:
        h = s.read(pos, 11)
        if len(h) < 7:
            return None
        typ = h[2]
        flags, hsize = struct.unpack_from("<HH", h, 3)
        if hsize < 7 or typ < 0x72 or typ > 0x7B:
            return None
        add = struct.unpack_from("<I", h, 7)[0] if (flags & 0x8000 and len(h) >= 11) else 0
        pos += hsize + add
        if typ == 0x7B:
            return pos, "rar", True
    return None


ISO_TOP = {b"ftyp", b"moov", b"mdat", b"free", b"skip", b"wide", b"uuid", b"meta", b"pdin",
           b"moof", b"mfra", b"styp", b"sidx", b"ssix", b"prft", b"emsg", b"pnot", b"PICT",
           b"udta", b"junk", b"ltyp"}


def m_isobmff(s: Src):
    h = s.read(0, 16)
    if len(h) < 12:
        return None
    brand = h[8:12]
    pos = 0
    seen = set()
    while True:
        b = s.read(pos, 16)
        if len(b) < 8:
            break
        size, typ = struct.unpack_from(">I4s", b)
        if typ not in ISO_TOP:
            break
        if size == 1:
            if len(b) < 16:
                break
            size = struct.unpack_from(">Q", b, 8)[0]
        elif size == 0:
            size = s.limit - pos
        if size < 8:
            break
        seen.add(typ)
        pos += size
        if pos >= s.limit:
            pos = s.limit
            break
    if pos <= 8 or not (seen & {b"moov", b"mdat", b"meta", b"moof"}):
        return None
    if brand.startswith(b"qt"):
        ext = "mov"
    elif brand in (b"heic", b"heix", b"mif1", b"msf1", b"hevc", b"heim", b"heis"):
        ext = "heic"
    elif brand == b"crx ":
        ext = "cr3"
    elif brand.startswith(b"M4A") or brand.startswith(b"M4B"):
        ext = "m4a"
    elif brand.startswith(b"3g"):
        ext = "3gp"
    else:
        ext = "mp4"
    complete = (b"moov" in seen or b"meta" in seen or b"moof" in seen) and pos < s.limit
    return pos, ext, complete


def m_riff(s: Src):
    h = s.read(0, 12)
    if len(h) < 12:
        return None
    size = struct.unpack_from("<I", h, 4)[0] + 8
    form = h[8:12]
    ext = {b"AVI ": "avi", b"WAVE": "wav", b"WEBP": "webp", b"RMID": "mid"}.get(form)
    if not ext or size < 16:
        return None
    if ext == "avi":
        pos = size
        while True:
            n = s.read(pos, 12)
            if len(n) < 12 or n[:4] != b"RIFF" or n[8:12] != b"AVIX":
                break
            pos += struct.unpack_from("<I", n, 4)[0] + 8
        size = pos
    return size, ext, size <= s.limit


_MP3_BR = {
    (1, 1): [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
    (1, 2): [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
    (1, 3): [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
    (2, 1): [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
    (2, 2): [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
}
_MP3_SR = {3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000]}


def m_mp3(s: Src):
    h = s.read(0, 10)
    if len(h) < 10 or h[3] > 4:
        return None
    sz = (h[6] & 0x7F) << 21 | (h[7] & 0x7F) << 14 | (h[8] & 0x7F) << 7 | (h[9] & 0x7F)
    pos = 10 + sz + (10 if h[5] & 0x10 else 0)
    frames = 0
    while pos < 400 * MB:
        f = s.read(pos, 4)
        if len(f) < 4 or f[0] != 0xFF or (f[1] & 0xE0) != 0xE0:
            # quadros podem começar após preenchimento com zeros
            if frames == 0 and f[:1] == b"\0":
                pos += 1
                if pos > 10 + sz + 64 * 1024:
                    return None
                continue
            break
        ver_bits = (f[1] >> 3) & 3
        layer_bits = (f[1] >> 1) & 3
        bri = f[2] >> 4
        sri = (f[2] >> 2) & 3
        pad = (f[2] >> 1) & 1
        if ver_bits == 1 or layer_bits == 0 or bri in (0, 15) or sri == 3:
            break
        layer = 4 - layer_bits
        v = 1 if ver_bits == 3 else 2
        key = (v, layer) if v == 1 else (2, 1 if layer == 1 else 2)
        br = _MP3_BR[key][bri] * 1000
        sr = _MP3_SR[ver_bits][sri]
        if layer == 1:
            flen = (12 * br // sr + pad) * 4
        elif layer == 3 and v == 2:
            flen = 72 * br // sr + pad
        else:
            flen = 144 * br // sr + pad
        if flen < 21:
            break
        pos += flen
        frames += 1
    if frames < 8:
        return None
    if s.read(pos, 3) == b"TAG":
        pos += 128
    return pos, "mp3", True


def _ebml_vint(s: Src, pos: int, is_id: bool = False):
    b = s.read(pos, 1)
    if not b or b[0] == 0:
        return None, pos
    first = b[0]
    ln = 1
    mask = 0x80
    while not (first & mask):
        mask >>= 1
        ln += 1
    data = s.read(pos, ln)
    if len(data) < ln:
        return None, pos
    v = int.from_bytes(data, "big")
    if not is_id:
        v &= (1 << (7 * ln)) - 1
        if v == (1 << (7 * ln)) - 1:
            v = -1  # tamanho desconhecido
    return v, pos + ln


def m_ebml(s: Src):
    _, p = _ebml_vint(s, 0, True)
    hsize, p = _ebml_vint(s, p)
    if hsize is None or hsize < 0 or hsize > 4096:
        return None
    header = s.read(p, hsize)
    ext = "webm" if b"webm" in header else "mkv"
    p += hsize
    sid, q = _ebml_vint(s, p, True)
    if sid != 0x18538067:
        return None
    ssize, q = _ebml_vint(s, q)
    if ssize is None:
        return None
    if ssize < 0:
        return None, ext, False
    return q + ssize, ext, q + ssize <= s.limit


def m_sqlite(s: Src):
    h = s.read(0, 100)
    if len(h) < 100:
        return None
    ps = struct.unpack_from(">H", h, 16)[0]
    ps = 65536 if ps == 1 else ps
    count = struct.unpack_from(">I", h, 28)[0]
    if ps < 512 or ps & (ps - 1) or count == 0:
        return None
    return ps * count, "sqlite", True


def m_ole(s: Src):
    h = s.read(0, 512)
    if len(h) < 512:
        return None
    shift = struct.unpack_from("<H", h, 30)[0]
    if shift not in (9, 12):
        return None
    ss = 1 << shift
    nfat = struct.unpack_from("<I", h, 44)[0]
    dir_start = struct.unpack_from("<I", h, 48)[0]
    difat = struct.unpack_from("<109I", h, 76)
    max_idx = 0
    per = ss // 4
    for k, sec in enumerate(difat[:min(nfat, 109)]):
        if sec >= 0xFFFFFFFA:
            continue
        data = s.read((sec + 1) * ss, ss)
        if len(data) < ss:
            return None
        vals = struct.unpack_from(f"<{per}I", data)
        for j in range(per - 1, -1, -1):
            if vals[j] != 0xFFFFFFFF:
                max_idx = max(max_idx, k * per + j)
                break
    size = (max_idx + 2) * ss
    d = s.read((dir_start + 1) * ss, ss)
    names = d.decode("utf-16-le", "ignore")
    if "WordDocument" in names:
        ext = "doc"
    elif "Workbook" in names or "Book" in names:
        ext = "xls"
    elif "PowerPoint" in names:
        ext = "ppt"
    elif "__substg1.0" in names:
        ext = "msg"
    else:
        ext = "ole"
    return size, ext, nfat <= 109


def m_tiff(s: Src):
    h = s.read(0, 16)
    if len(h) < 16:
        return None
    le = h[:2] == b"II"
    E = "<" if le else ">"
    magic = struct.unpack_from(E + "H", h, 2)[0]
    if magic not in (42, 0x4F52, 0x5352, 0x55):
        return None
    ext = "tif"
    if h[8:10] == b"CR":
        ext = "cr2"
    elif magic in (0x4F52, 0x5352):
        ext = "orf"
    elif magic == 0x55:
        ext = "rw2"
    end = 8
    todo = [struct.unpack_from(E + "I", h, 4)[0]]
    seen = set()
    make = b""
    is_dng = False
    sizes = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4}
    while todo and len(seen) < 64:
        off = todo.pop()
        if off in seen or off < 8 or off > 512 * MB:
            continue
        seen.add(off)
        cnt_b = s.read(off, 2)
        if len(cnt_b) < 2:
            continue
        cnt = struct.unpack(E + "H", cnt_b)[0]
        if cnt == 0 or cnt > 1000:
            continue
        ifd = s.read(off + 2, cnt * 12 + 4)
        if len(ifd) < cnt * 12 + 4:
            continue
        end = max(end, off + 2 + cnt * 12 + 4)
        tags = {}
        for k in range(cnt):
            tag, typ, count = struct.unpack_from(E + "HHI", ifd, k * 12)
            unit = sizes.get(typ, 1)
            nbytes = unit * count
            if nbytes > 4:
                voff = struct.unpack_from(E + "I", ifd, k * 12 + 8)[0]
                end = max(end, voff + nbytes)
                raw = s.read(voff, min(nbytes, 4096 * 4)) if tag in (273, 279, 324, 325, 330, 271) else b""
            else:
                raw = ifd[k * 12 + 8:k * 12 + 8 + nbytes]
            if typ in (3, 4) and raw:
                fmt = "H" if typ == 3 else "I"
                n = min(count, len(raw) // (2 if typ == 3 else 4))
                tags[tag] = list(struct.unpack_from(E + fmt * n, raw))
            elif tag == 271:
                make = raw
            if tag == 50706:
                is_dng = True
        for a, b in ((273, 279), (324, 325), (513, 514)):
            if a in tags and b in tags:
                for o, l in zip(tags[a], tags[b]):
                    end = max(end, o + l)
        for t in (330, 34665):
            if t in tags:
                todo.extend(tags[t])
        nxt = struct.unpack_from(E + "I", ifd, cnt * 12)[0]
        if nxt:
            todo.append(nxt)
    if ext == "tif":
        mk = make.upper()
        if is_dng:
            ext = "dng"
        elif mk.startswith(b"NIKON"):
            ext = "nef"
        elif mk.startswith(b"SONY"):
            ext = "arw"
        elif mk.startswith(b"PENTAX"):
            ext = "pef"
        elif mk.startswith(b"SAMSUNG"):
            ext = "srw"
    if end <= 64 or end > 1 * GB:
        return None
    return end, ext, True


def _ts(s: Src, pkt: int, lead: int):
    pos = 0
    count = 0
    while pos < 8 * GB:
        b = s.read(pos + lead, 1)
        if b != b"\x47":
            break
        pos += pkt
        count += 1
    if count < 32:
        return None
    return pos, ("mts" if pkt == 188 else "m2ts"), True


def m_ts(s: Src):
    return _ts(s, 188, 0)


def m_m2ts(s: Src):
    return _ts(s, 192, 4)


# (offset da assinatura, bytes, medidor, descrição)
SIGNATURES = [
    (0, b"\xFF\xD8\xFF", m_jpeg, "Foto JPEG"),
    (0, b"\x89PNG\r\n\x1a\n", m_png, "Imagem PNG"),
    (0, b"GIF87a", m_gif, "Imagem GIF"),
    (0, b"GIF89a", m_gif, "Imagem GIF"),
    (0, b"BM", m_bmp, "Imagem BMP"),
    (0, b"%PDF-", m_pdf, "Documento PDF"),
    (0, b"PK\x03\x04", m_zip, "ZIP / Office"),
    (0, b"7z\xBC\xAF\x27\x1C", m_7z, "Arquivo 7z"),
    (0, b"Rar!\x1a\x07", m_rar, "Arquivo RAR"),
    (4, b"ftyp", m_isobmff, "Vídeo MP4/MOV/HEIC"),
    (0, b"RIFF", m_riff, "AVI/WAV/WEBP"),
    (0, b"ID3", m_mp3, "Música MP3"),
    (0, b"\x1A\x45\xDF\xA3", m_ebml, "Vídeo MKV/WebM"),
    (0, b"SQLite format 3\x00", m_sqlite, "Banco SQLite"),
    (0, b"\xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1", m_ole, "Office antigo (doc/xls/ppt)"),
    (0, b"II*\x00", m_tiff, "TIFF / RAW"),
    (0, b"MM\x00*", m_tiff, "TIFF / RAW"),
    (0, b"IIRO", m_tiff, "RAW Olympus"),
    (0, b"IIRS", m_tiff, "RAW Olympus"),
    (0, b"IIU\x00", m_tiff, "RAW Panasonic"),
    (0, b"\x47", m_ts, "Vídeo MTS (AVCHD)"),
    (4, b"\x47", m_m2ts, "Vídeo M2TS (AVCHD)"),
]

# extensões → tipos selecionáveis na interface
TYPE_GROUPS = {
    "image": {"jpg", "png", "gif", "bmp", "heic", "webp", "tif"},
    "raw": {"cr2", "cr3", "nef", "arw", "dng", "orf", "rw2", "pef", "srw"},
    "video": {"mp4", "mov", "3gp", "avi", "mkv", "webm", "mts", "m2ts"},
    "audio": {"mp3", "wav", "m4a", "mid"},
    "document": {"pdf", "docx", "xlsx", "pptx", "odt", "ods", "odp", "doc", "xls", "ppt",
                 "sqlite", "msg", "epub"},
    "archive": {"zip", "7z", "rar", "apk", "jar", "ole"},
}


def _build_tables():
    by_anchor: dict[int, dict[int, list]] = {}
    for anchor, magic, fn, desc in SIGNATURES:
        by_anchor.setdefault(anchor, {}).setdefault(magic[0], []).append((magic, fn, desc))
    tables = {}
    for anchor, d in by_anchor.items():
        tbl = bytearray(256)
        for b in d:
            tbl[b] = 1
        tables[anchor] = (bytes(tbl), d)
    return tables


_TABLES = _build_tables()
_NONZERO = re.compile(rb"[^\x00]")


class Carver:
    def __init__(self, reader, start: int = 0, end: int | None = None, groups: set | None = None,
                 skip: set | None = None):
        self.reader = reader
        self.start = (start // SECTOR) * SECTOR
        self.end = end if end is not None else reader.size
        self.groups = groups  # None = todos os tipos
        self.skip = skip or set()   # offsets já conhecidos (encontrados pelo sistema de arquivos)
        self.allowed_exts = None
        if groups:
            self.allowed_exts = set().union(*(TYPE_GROUPS.get(g, set()) for g in groups))

    def _check(self, buf: bytes, k: int, anchor: int):
        tbl, d = _TABLES[anchor]
        for magic, fn, desc in d.get(buf[k + anchor], ()):
            if buf[k + anchor:k + anchor + len(magic)] == magic:
                yield fn, desc

    def scan(self, cancel=None, progress=None, on_found=None):
        chunk = 8 * MB
        pos = self.start
        next_allowed = pos
        counter = 0
        results = []
        total = max(1, self.end - self.start)
        while pos < self.end:
            if cancel and cancel.is_set():
                raise Cancelled()
            buf = self.reader.read(pos, min(chunk, self.end - pos) + 16)
            if not buf:
                break
            usable = min(len(buf), self.end - pos)
            candidates = set()
            for anchor, (tbl, _) in _TABLES.items():
                col = buf[anchor:usable:SECTOR].translate(tbl)
                for m in _NONZERO.finditer(col):
                    candidates.add((m.start() * SECTOR, anchor))
            for k, anchor in sorted(candidates):
                absolute = pos + k
                if absolute < next_allowed or absolute in self.skip:
                    continue
                if k + 16 > len(buf):
                    continue
                for fn, desc in self._check(buf, k, anchor):
                    src = Src(self.reader, absolute)
                    try:
                        r = fn(src)
                    except (struct.error, IndexError, ValueError, KeyError, ZeroDivisionError):
                        r = None
                    if not r:
                        continue
                    size, ext, complete = r
                    if size is None:
                        size = min(64 * MB, self.end - absolute)
                        complete = False
                    size = min(size, self.end - absolute)
                    if size <= 0:
                        continue
                    if self.allowed_exts is not None and ext not in self.allowed_exts:
                        next_allowed = absolute + size
                        break
                    counter += 1
                    f = FoundFile(
                        name=f"{ext.upper()}_{counter:06d}.{ext}",
                        path=f"Arquivos encontrados por assinatura/{ext.upper()}",
                        size=size, extents=[(absolute, size)], status=CARVED, source="Assinatura",
                        chance="boa" if complete else "média",
                        note=desc + ("" if complete else " — pode estar incompleto/cortado"))
                    results.append(f)
                    if on_found:
                        on_found(f)
                    if complete:
                        next_allowed = absolute + size
                    break
            pos += chunk
            if progress:
                progress((pos - self.start) / total, len(results))
        return results
