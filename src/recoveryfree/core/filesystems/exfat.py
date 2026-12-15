"""Leitor de exFAT (padrão de cartões SDXC de 64 GB ou mais).

No exFAT, apagar um arquivo apenas desliga o bit "em uso" das entradas do
diretório (0x85→0x05, 0xC0→0x40, 0xC1→0x41). O tamanho e o primeiro cluster
continuam lá — por isso a recuperação costuma ser excelente.
"""
from __future__ import annotations

import struct

from ..models import DELETED, EXISTING, FoundFile
from .common import Cancelled, clean_name, dos_datetime, merge_extents


def probe(boot: bytes) -> str | None:
    if len(boot) >= 512 and boot[3:11] == b"EXFAT   ":
        return "exFAT"
    return None


class ExfatVolume:
    def __init__(self, reader, base: int, boot: bytes):
        self.reader = reader
        self.base = base
        self.bps = 1 << boot[108]
        self.spc = 1 << boot[109]
        self.cluster_size = self.bps * self.spc
        self.fat_offset = struct.unpack_from("<I", boot, 80)[0]
        self.fat_length = struct.unpack_from("<I", boot, 84)[0]
        self.heap_offset = struct.unpack_from("<I", boot, 88)[0]
        self.cluster_count = struct.unpack_from("<I", boot, 92)[0]
        self.root_cluster = struct.unpack_from("<I", boot, 96)[0]
        self.fat_type = "exFAT"
        self.label = ""
        self.fat = None
        self.bitmap = None

    def load_fat(self):
        raw = self.reader.read(self.base + self.fat_offset * self.bps,
                               min(self.fat_length * self.bps, (self.cluster_count + 2) * 4))
        cnt = len(raw) // 4
        self.fat = struct.unpack_from(f"<{cnt}I", raw)

    def valid_cluster(self, c: int) -> bool:
        return 2 <= c < self.cluster_count + 2

    def cluster_offset(self, c: int) -> int:
        return self.base + self.heap_offset * self.bps + (c - 2) * self.cluster_size

    def chain(self, start: int, limit: int | None = None) -> list[int]:
        out, seen = [], set()
        c = start
        while self.valid_cluster(c) and c not in seen:
            out.append(c)
            seen.add(c)
            if limit and len(out) >= limit:
                break
            if c >= len(self.fat):
                break
            nxt = self.fat[c]
            if nxt >= 0xFFFFFFF7 or nxt < 2:
                break
            c = nxt
        return out

    def is_free(self, c: int) -> bool:
        if self.bitmap is None:
            return True
        i = c - 2
        if i < 0 or i // 8 >= len(self.bitmap):
            return True
        return not (self.bitmap[i // 8] >> (i % 8)) & 1

    def clusters_for(self, first: int, length: int, no_fat_chain: bool, deleted: bool):
        need = max(1, -(-length // self.cluster_size))
        if no_fat_chain:
            return list(range(first, min(first + need, self.cluster_count + 2)))
        ch = self.chain(first, limit=need)
        if len(ch) >= need:
            return ch
        if deleted:
            return list(range(first, min(first + need, self.cluster_count + 2)))
        return ch

    def read_clusters(self, clusters) -> bytes:
        ext = merge_extents([(self.cluster_offset(c), self.cluster_size) for c in clusters])
        return b"".join(self.reader.read(o, ln) for o, ln in ext)

    def parse_dir(self, data: bytes):
        """Gera (nome, is_dir, first_cluster, data_len, no_fat_chain, mtime, deleted)."""
        i = 0
        n = len(data)
        while i + 32 <= n:
            t = data[i]
            if t == 0x00:
                break
            if t == 0x81 and self.bitmap is None:
                first = struct.unpack_from("<I", data, i + 20)[0]
                ln = struct.unpack_from("<Q", data, i + 24)[0]
                self._bitmap_loc = (first, ln)
            if t == 0x83:
                cnt = data[i + 1]
                try:
                    self.label = data[i + 2:i + 2 + cnt * 2].decode("utf-16-le")
                except UnicodeDecodeError:
                    pass
            if t in (0x85, 0x05):
                deleted = t == 0x05
                sec = data[i + 1]
                if sec < 2 or i + 32 * (sec + 1) > n:
                    i += 32
                    continue
                attrs = struct.unpack_from("<H", data, i + 4)[0]
                ts = struct.unpack_from("<I", data, i + 12)[0]
                mtime = dos_datetime(ts >> 16, ts & 0xFFFF)
                st = i + 32
                st_type = data[st]
                if st_type not in (0xC0, 0x40) or (not deleted and st_type != 0xC0):
                    i += 32
                    continue
                flags = data[st + 1]
                name_len = data[st + 3]
                first = struct.unpack_from("<I", data, st + 20)[0]
                length = struct.unpack_from("<Q", data, st + 24)[0]
                chars = []
                for k in range(2, sec + 1):
                    e = i + 32 * k
                    if data[e] not in (0xC1, 0x41):
                        break
                    chars.append(data[e + 2:e + 32])
                try:
                    name = b"".join(chars).decode("utf-16-le", "replace")[:name_len]
                except Exception:
                    name = ""
                yield (clean_name(name), bool(attrs & 0x10), first, length,
                       bool(flags & 0x02), mtime, deleted)
                i += 32 * (sec + 1)
                continue
            i += 32

    def scan(self, cancel=None, progress=None):
        if self.fat is None:
            self.load_fat()
        root = self.read_clusters(self.chain(self.root_cluster))
        self._bitmap_loc = None
        list(self.parse_dir(root))  # primeira passada: localiza bitmap e rótulo
        if self._bitmap_loc:
            first, ln = self._bitmap_loc
            ext = [(self.cluster_offset(c), self.cluster_size)
                   for c in range(first, first + max(1, -(-ln // self.cluster_size)))]
            self.bitmap = b"".join(self.reader.read(o, l) for o, l in merge_extents(ext))[:ln]
        results: list[FoundFile] = []
        stack = [("", root, False)]
        visited = {self.root_cluster}
        count = 0
        while stack:
            if cancel and cancel.is_set():
                raise Cancelled()
            path, data, parent_deleted = stack.pop()
            count += 1
            if progress and count % 20 == 0:
                progress(f"Lendo pastas… {count}")
            for name, is_dir, first, length, nfc, mtime, deleted in self.parse_dir(data):
                is_deleted = deleted or parent_deleted
                if is_dir:
                    if not self.valid_cluster(first) or first in visited:
                        continue
                    visited.add(first)
                    clusters = self.clusters_for(first, length or self.cluster_size, nfc, is_deleted)
                    sub = self.read_clusters(clusters[:256])
                    stack.append((f"{path}/{name}" if path else name, sub, is_deleted))
                    continue
                f = FoundFile(name=name, path=path, size=length, mtime=mtime,
                              status=DELETED if is_deleted else EXISTING, source="exFAT")
                if length and self.valid_cluster(first):
                    clusters = self.clusters_for(first, length, nfc, is_deleted)
                    f.extents = merge_extents([(self.cluster_offset(c), self.cluster_size) for c in clusters])
                    if is_deleted:
                        used = sum(1 for c in clusters if not self.is_free(c))
                        if used == 0:
                            f.chance = "boa"
                        elif used < len(clusters):
                            f.chance = "média"
                            f.note = "Parte do espaço já foi reutilizada"
                        else:
                            f.chance = "baixa"
                            f.note = "Espaço provavelmente sobrescrito"
                elif length:
                    continue
                results.append(f)
        return results
