"""Leitor de FAT12/FAT16/FAT32 (cartões SD, pendrives, câmeras).

Encontra arquivos existentes e APAGADOS (entradas marcadas com 0xE5).
Para arquivos apagados a cadeia de clusters é zerada pelo sistema, então
assumimos que o arquivo estava gravado de forma contínua — o que é verdade
na grande maioria das fotos e vídeos gravados por câmeras e celulares.
"""
from __future__ import annotations

import struct

from ..models import DELETED, EXISTING, FoundFile
from .common import Cancelled, clean_name, dos_datetime, merge_extents


def probe(boot: bytes) -> str | None:
    if len(boot) < 512 or boot[510:512] != b"\x55\xAA":
        return None
    bps = struct.unpack_from("<H", boot, 11)[0]
    spc = boot[13]
    if bps not in (512, 1024, 2048, 4096) or spc == 0 or (spc & (spc - 1)):
        return None
    if boot[3:11] in (b"NTFS    ", b"EXFAT   "):
        return None
    nfats = boot[16]
    if nfats not in (1, 2):
        return None
    try:
        return FatVolume.from_boot(None, 0, boot).fat_type
    except ValueError:
        return None


class FatVolume:
    def __init__(self):
        self.reader = None
        self.base = 0

    @classmethod
    def from_boot(cls, reader, base: int, boot: bytes) -> "FatVolume":
        v = cls()
        v.reader = reader
        v.base = base
        v.bps = struct.unpack_from("<H", boot, 11)[0]
        v.spc = boot[13]
        v.reserved = struct.unpack_from("<H", boot, 14)[0]
        v.nfats = boot[16]
        v.root_entries = struct.unpack_from("<H", boot, 17)[0]
        tot16 = struct.unpack_from("<H", boot, 19)[0]
        fatsz16 = struct.unpack_from("<H", boot, 22)[0]
        tot32 = struct.unpack_from("<I", boot, 32)[0]
        fatsz32 = struct.unpack_from("<I", boot, 36)[0]
        v.fatsz = fatsz16 or fatsz32
        v.total = tot16 or tot32
        if not v.bps or not v.spc or not v.fatsz or not v.total or v.reserved == 0:
            raise ValueError("BPB inválido")
        v.root_dir_sectors = (v.root_entries * 32 + v.bps - 1) // v.bps
        v.first_data_sector = v.reserved + v.nfats * v.fatsz + v.root_dir_sectors
        if v.first_data_sector >= v.total:
            raise ValueError("BPB inválido")
        v.cluster_count = (v.total - v.first_data_sector) // v.spc
        if v.cluster_count < 4085:
            v.fat_type = "FAT12"
        elif v.cluster_count < 65525:
            v.fat_type = "FAT16"
        else:
            v.fat_type = "FAT32"
        v.root_cluster = struct.unpack_from("<I", boot, 44)[0] if v.fat_type == "FAT32" else 0
        v.cluster_size = v.bps * v.spc
        if v.fat_type == "FAT32":
            label = boot[71:82]
        else:
            label = boot[43:54]
        v.label = label.decode("ascii", "replace").strip()
        v.fat = None
        return v

    # ------------------------------------------------------------- tabela FAT
    def load_fat(self):
        raw = self.reader.read(self.base + self.reserved * self.bps, self.fatsz * self.bps)
        n = self.cluster_count + 2
        if self.fat_type == "FAT32":
            cnt = min(n, len(raw) // 4)
            self.fat = [x & 0x0FFFFFFF for x in struct.unpack_from(f"<{cnt}I", raw)]
            self.eoc = 0x0FFFFFF8
        elif self.fat_type == "FAT16":
            cnt = min(n, len(raw) // 2)
            self.fat = list(struct.unpack_from(f"<{cnt}H", raw))
            self.eoc = 0xFFF8
        else:
            fat = []
            for c in range(n):
                i = c + c // 2
                if i + 1 >= len(raw):
                    break
                val = raw[i] | (raw[i + 1] << 8)
                fat.append(val >> 4 if c & 1 else val & 0x0FFF)
            self.fat = fat
            self.eoc = 0x0FF8

    def cluster_offset(self, cluster: int) -> int:
        return self.base + (self.first_data_sector + (cluster - 2) * self.spc) * self.bps

    def valid_cluster(self, c: int) -> bool:
        return 2 <= c < self.cluster_count + 2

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
            if nxt >= self.eoc or nxt < 2:
                break
            c = nxt
        return out

    def is_free(self, c: int) -> bool:
        return c < len(self.fat) and self.fat[c] == 0

    def clusters_to_extents(self, clusters):
        return merge_extents([(self.cluster_offset(c), self.cluster_size) for c in clusters])

    # --------------------------------------------------------- diretórios
    def read_dir_clusters(self, clusters) -> bytes:
        return b"".join(self.reader.read(self.cluster_offset(c), self.cluster_size) for c in clusters)

    def root_dir_data(self) -> bytes:
        if self.fat_type == "FAT32":
            return self.read_dir_clusters(self.chain(self.root_cluster))
        off = self.base + (self.reserved + self.nfats * self.fatsz) * self.bps
        return self.reader.read(off, self.root_dir_sectors * self.bps)

    @staticmethod
    def _lfn_checksum(short: bytes) -> int:
        s = 0
        for b in short:
            s = (((s & 1) << 7) + (s >> 1) + b) & 0xFF
        return s

    def parse_dir(self, data: bytes):
        """Gera tuplas (nome, attr, primeiro_cluster, tamanho, mtime, apagado)."""
        lfn_parts: list[tuple[int, str]] = []
        for i in range(0, len(data) - 31, 32):
            e = data[i:i + 32]
            first = e[0]
            if first == 0x00:
                break
            attr = e[11]
            deleted = first == 0xE5
            if attr == 0x0F:  # entrada de nome longo
                chk = e[13]
                raw = e[1:11] + e[14:26] + e[28:32]
                try:
                    part = raw.decode("utf-16-le")
                except UnicodeDecodeError:
                    part = ""
                part = part.split("\x00")[0].replace("￿", "")
                if not deleted and (first & 0x40):
                    lfn_parts = []
                lfn_parts.append((chk, part))
                continue
            if attr & 0x08:  # rótulo do volume
                lfn_parts = []
                continue
            short = e[0:11]
            name = None
            if lfn_parts:
                chks = {c for c, _ in lfn_parts}
                if len(chks) == 1:
                    chk = chks.pop()
                    if deleted:
                        # tenta descobrir o 1º caractere original do nome curto
                        for b in range(0x20, 0x7F):
                            if self._lfn_checksum(bytes([b]) + short[1:]) == chk:
                                short = bytes([b]) + short[1:]
                                break
                        name = "".join(p for _, p in reversed(lfn_parts))
                    elif self._lfn_checksum(short) == chk:
                        name = "".join(p for _, p in reversed(lfn_parts))
            lfn_parts = []
            if not name:
                base = short[0:8]
                if deleted and base[0] == 0xE5:
                    base = b"_" + base[1:]
                if base[0] == 0x05:
                    base = b"\xE5" + base[1:]
                n = base.decode("cp437", "replace").rstrip()
                ext = short[8:11].decode("cp437", "replace").rstrip()
                if e[12] & 0x08:
                    n = n.lower()
                if e[12] & 0x10:
                    ext = ext.lower()
                name = f"{n}.{ext}" if ext else n
            if name in (".", ".."):
                continue
            hi = struct.unpack_from("<H", e, 20)[0] if self.fat_type == "FAT32" else 0
            lo = struct.unpack_from("<H", e, 26)[0]
            cluster = (hi << 16) | lo
            size = struct.unpack_from("<I", e, 28)[0]
            mtime = dos_datetime(struct.unpack_from("<H", e, 24)[0], struct.unpack_from("<H", e, 22)[0])
            yield clean_name(name), attr, cluster, size, mtime, deleted

    # ------------------------------------------------------------- varredura
    def scan(self, cancel=None, progress=None):
        if self.fat is None:
            self.load_fat()
        results: list[FoundFile] = []
        visited: set[int] = set()
        stack = [("", self.root_dir_data(), False)]
        dirs_done = 0
        while stack:
            if cancel and cancel.is_set():
                raise Cancelled()
            path, data, parent_deleted = stack.pop()
            dirs_done += 1
            if progress and dirs_done % 20 == 0:
                progress(f"Lendo pastas… {dirs_done}")
            for name, attr, cluster, size, mtime, deleted in self.parse_dir(data):
                is_deleted = deleted or parent_deleted
                if attr & 0x10:  # diretório
                    if not self.valid_cluster(cluster) or cluster in visited:
                        continue
                    visited.add(cluster)
                    if deleted:
                        clusters = [cluster]
                        # diretórios apagados: assume clusters contíguos
                        while len(clusters) < 16 and self.is_free(clusters[-1] + 1):
                            clusters.append(clusters[-1] + 1)
                        sub = self.read_dir_clusters(clusters[:1])
                        if not sub.startswith(b".          "):
                            continue
                    else:
                        sub = self.read_dir_clusters(self.chain(cluster))
                    stack.append((f"{path}/{name}" if path else name, sub, is_deleted))
                    continue
                f = FoundFile(name=name, path=path, size=size, mtime=mtime,
                              status=DELETED if is_deleted else EXISTING, source=self.fat_type)
                if size == 0:
                    f.extents = []
                elif not self.valid_cluster(cluster):
                    continue  # sem cluster inicial válido: nada para recuperar
                elif is_deleted:
                    need = -(-size // self.cluster_size)
                    clusters = list(range(cluster, min(cluster + need, self.cluster_count + 2)))
                    used = sum(1 for c in clusters if not self.is_free(c))
                    f.extents = self.clusters_to_extents(clusters)
                    if used == 0:
                        f.chance = "boa"
                    elif used < len(clusters):
                        f.chance = "média"
                        f.note = "Parte do espaço já foi reutilizada"
                    else:
                        f.chance = "baixa"
                        f.note = "Espaço provavelmente sobrescrito"
                else:
                    need = -(-size // self.cluster_size)
                    clusters = self.chain(cluster, limit=need)
                    f.extents = self.clusters_to_extents(clusters)
                    if len(clusters) < need:
                        f.chance = "média"
                        f.note = "Cadeia de clusters incompleta (arquivo corrompido)"
                results.append(f)
        return results
