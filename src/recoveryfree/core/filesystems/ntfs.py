"""Leitor de NTFS (HDs, SSDs e HDs externos formatados no Windows).

No NTFS, apagar um arquivo apenas marca o registro da MFT como "livre".
A lista de clusters (data runs) continua intacta, então até arquivos
fragmentados podem ser recuperados — desde que não tenham sido sobrescritos.
"""
from __future__ import annotations

import struct

from ..models import DELETED, EXISTING, FoundFile
from .common import Cancelled, clean_name, filetime_to_ts, merge_extents

ROOT_RECORD = 5
ORPHAN_DIR = "Arquivos órfãos"


def probe(boot: bytes) -> str | None:
    if len(boot) >= 512 and boot[3:11] == b"NTFS    ":
        return "NTFS"
    return None


def parse_runs(data: bytes, pos: int):
    """Decodifica data runs → [(lcn|None, num_clusters)]."""
    runs = []
    lcn = 0
    n = len(data)
    while pos < n:
        h = data[pos]
        if h == 0:
            break
        ls, os_ = h & 0x0F, h >> 4
        pos += 1
        if ls == 0 or pos + ls + os_ > n:
            break
        length = int.from_bytes(data[pos:pos + ls], "little")
        pos += ls
        if os_ == 0:
            runs.append((None, length))
        else:
            delta = int.from_bytes(data[pos:pos + os_], "little", signed=True)
            lcn += delta
            runs.append((lcn, length))
        pos += os_
    return runs


class NtfsVolume:
    def __init__(self, reader, base: int, boot: bytes):
        self.reader = reader
        self.base = base
        self.bps = struct.unpack_from("<H", boot, 11)[0]
        spc = boot[13]
        self.spc = 1 << (256 - spc) if spc > 0x80 else spc
        self.cluster_size = self.bps * self.spc
        self.total_sectors = struct.unpack_from("<Q", boot, 40)[0]
        self.mft_lcn = struct.unpack_from("<Q", boot, 48)[0]
        v = struct.unpack_from("<b", boot, 64)[0]
        self.record_size = v * self.cluster_size if v > 0 else 1 << (-v)
        self.fat_type = "NTFS"
        self.label = ""
        self.bitmap = None
        if self.bps not in (512, 1024, 2048, 4096) or self.record_size not in (1024, 2048, 4096):
            raise ValueError("Setor de boot NTFS inválido")

    def runs_to_extents(self, runs):
        return merge_extents([
            (None if lcn is None else self.base + lcn * self.cluster_size, n * self.cluster_size)
            for lcn, n in runs])

    def fixup(self, rec: bytearray) -> bool:
        if rec[0:4] != b"FILE":
            return False
        usa_off, usa_cnt = struct.unpack_from("<HH", rec, 4)
        if usa_off + usa_cnt * 2 > len(rec):
            return False
        usn = rec[usa_off:usa_off + 2]
        for i in range(1, usa_cnt):
            end = i * self.bps - 2
            if end + 2 > len(rec):
                break
            if rec[end:end + 2] != usn:
                pass  # setor danificado: mantém o que der
            rec[end:end + 2] = rec[usa_off + 2 * i:usa_off + 2 * i + 2]
        return True

    def attributes(self, rec: bytes):
        pos = struct.unpack_from("<H", rec, 20)[0]
        n = len(rec)
        while pos + 16 <= n:
            atype, alen = struct.unpack_from("<II", rec, pos)
            if atype == 0xFFFFFFFF or alen < 16 or pos + alen > n:
                break
            yield atype, rec[pos:pos + alen]
            pos += alen

    def parse_record(self, rec: bytes):
        info = {"names": [], "data": None, "mtime": None, "flags": struct.unpack_from("<H", rec, 22)[0],
                "base": struct.unpack_from("<Q", rec, 32)[0] & 0xFFFFFFFFFFFF}
        for atype, a in self.attributes(rec):
            nonres = a[8]
            name_len = a[9]
            if atype == 0x10 and not nonres:
                voff = struct.unpack_from("<H", a, 20)[0]
                if voff + 16 <= len(a):
                    info["mtime"] = filetime_to_ts(struct.unpack_from("<Q", a, voff + 8)[0])
            elif atype == 0x30 and not nonres:
                voff = struct.unpack_from("<H", a, 20)[0]
                v = a[voff:]
                if len(v) < 66:
                    continue
                parent = struct.unpack_from("<Q", v, 0)[0] & 0xFFFFFFFFFFFF
                nlen = v[64]
                ns = v[65]
                try:
                    name = v[66:66 + nlen * 2].decode("utf-16-le")
                except UnicodeDecodeError:
                    name = v[66:66 + nlen * 2].decode("utf-16-le", "replace")
                info["names"].append((ns, name, parent))
            elif atype == 0x80 and name_len == 0:
                aflags = struct.unpack_from("<H", a, 12)[0]
                if nonres:
                    start_vcn = struct.unpack_from("<Q", a, 16)[0]
                    roff = struct.unpack_from("<H", a, 32)[0]
                    real = struct.unpack_from("<Q", a, 48)[0]
                    info.setdefault("parts", []).append(
                        (start_vcn, parse_runs(a, roff), real if start_vcn == 0 else None, aflags))
                else:
                    vlen = struct.unpack_from("<I", a, 16)[0]
                    voff = struct.unpack_from("<H", a, 20)[0]
                    info["data"] = bytes(a[voff:voff + vlen])
        return info

    def iter_records(self, mft_extents, total: int, cancel=None, progress=None):
        rs = self.record_size
        idx = 0
        chunk_records = 1024
        for off, ln in mft_extents:
            if off is None:
                idx += ln // rs
                continue
            pos = 0
            while pos < ln and idx < total:
                if cancel and cancel.is_set():
                    raise Cancelled()
                n = min(chunk_records * rs, ln - pos)
                buf = self.reader.read(off + pos, n)
                for k in range(0, len(buf) - rs + 1, rs):
                    if idx >= total:
                        break
                    yield idx, bytearray(buf[k:k + rs])
                    idx += 1
                if progress:
                    progress(f"Lendo MFT… {idx:,}/{total:,} registros".replace(",", "."))
                pos += n

    def _load_bitmap(self, info):
        try:
            parts = sorted(info.get("parts", []))
            runs = [r for p in parts for r in p[1]]
            real = parts[0][2] if parts else 0
            data = b"".join(self.reader.read(o, l) if o is not None else b"\0" * l
                            for o, l in self.runs_to_extents(runs))
            self.bitmap = data[:real] if real else data
        except Exception:
            self.bitmap = None

    def lcn_free(self, lcn: int) -> bool:
        if self.bitmap is None:
            return True
        i = lcn // 8
        if i >= len(self.bitmap):
            return True
        return not (self.bitmap[i] >> (lcn % 8)) & 1

    def scan(self, cancel=None, progress=None):
        rs = self.record_size
        rec0 = bytearray(self.reader.read(self.base + self.mft_lcn * self.cluster_size, rs))
        if not self.fixup(rec0):
            raise ValueError("MFT danificada: registro 0 ilegível")
        info0 = self.parse_record(rec0)
        parts = sorted(info0.get("parts", []))
        if not parts:
            raise ValueError("MFT sem dados")
        mft_runs = [r for p in parts for r in p[1]]
        mft_size = parts[0][2] or sum(n for _, n in mft_runs) * self.cluster_size
        total = mft_size // rs
        mft_extents = self.runs_to_extents(mft_runs)

        records = {}
        ext_parts: dict[int, list] = {}
        for idx, rec in self.iter_records(mft_extents, total, cancel, progress):
            if not self.fixup(rec):
                continue
            try:
                info = self.parse_record(rec)
            except (struct.error, IndexError):
                continue
            if info["base"] and info["base"] != idx:
                if info.get("parts"):
                    ext_parts.setdefault(info["base"], []).extend(info["parts"])
                continue
            if idx == 6:
                self._load_bitmap(info)
            if not info["names"]:
                continue
            records[idx] = info

        def best_name(info):
            names = info["names"]
            for pref in (1, 3, 0, 2):
                for ns, name, parent in names:
                    if ns == pref:
                        return name, parent
            return names[0][1], names[0][2]

        name_parent = {i: best_name(r) for i, r in records.items()}
        path_cache: dict[int, str] = {ROOT_RECORD: ""}

        def path_of(i: int, depth=0) -> str:
            if i in path_cache:
                return path_cache[i]
            if depth > 64 or i not in name_parent:
                return ORPHAN_DIR
            name, parent = name_parent[i]
            if parent == i:
                return ORPHAN_DIR
            pp = path_of(parent, depth + 1)
            p = f"{pp}/{clean_name(name)}" if pp else clean_name(name)
            path_cache[i] = p
            return p

        results = []
        for idx, info in records.items():
            if idx < 24:
                continue
            flags = info["flags"]
            if flags & 0x02:  # diretório
                continue
            name, parent = name_parent[idx]
            if name.startswith("$") and parent == ROOT_RECORD:
                continue
            deleted = not (flags & 0x01)
            folder = path_of(parent)
            if folder.startswith("$"):
                continue  # arquivos internos do NTFS
            f = FoundFile(name=clean_name(name), path=folder, size=0, mtime=info["mtime"],
                          status=DELETED if deleted else EXISTING, source="NTFS")
            dparts = sorted(info.get("parts", []) + ext_parts.get(idx, []), key=lambda p: p[0])
            if info["data"] is not None:
                f.inline = info["data"]
                f.size = len(info["data"])
            elif dparts:
                if dparts[0][3] & 0x0001:
                    continue  # arquivo comprimido pelo NTFS: não suportado ainda
                runs = [r for p in dparts for r in p[1]]
                f.size = dparts[0][2] or 0
                f.extents = self.runs_to_extents(runs)
                if deleted and self.bitmap is not None:
                    total_c = used = 0
                    for lcn, n in runs:
                        if lcn is None:
                            continue
                        for c in range(lcn, lcn + min(n, 64)):
                            total_c += 1
                            used += 0 if self.lcn_free(c) else 1
                    if used and used >= total_c:
                        f.chance = "baixa"
                        f.note = "Espaço provavelmente sobrescrito"
                    elif used:
                        f.chance = "média"
                        f.note = "Parte do espaço já foi reutilizada"
            results.append(f)
        return results
