"""Detecção de partições e sistemas de arquivos."""
from __future__ import annotations

import struct

from ..models import Partition
from . import exfat, fat, ntfs

GPT_TYPES = {
    "EBD0A0A2-B9E5-4433-87C0-68B6B72699C7": "Dados (Windows)",
    "C12A7328-F81F-11D2-BA4B-00A0C93EC93B": "Sistema EFI",
    "E3C9E316-0B5C-4DB8-817D-F92DF00215AE": "Reservada Microsoft",
    "DE94BBA4-06D1-4D40-A16A-BFD50179D6AC": "Recuperação Windows",
    "0FC63DAF-8483-4772-8E79-3D69D8477DE4": "Dados Linux",
    "48465300-0000-11AA-AA11-00306543ECAC": "Apple HFS+",
    "7C3457EF-0000-11AA-AA11-00306543ECAC": "Apple APFS",
}

MBR_TYPES = {
    0x01: "FAT12", 0x04: "FAT16", 0x06: "FAT16", 0x07: "NTFS/exFAT", 0x0B: "FAT32",
    0x0C: "FAT32 (LBA)", 0x0E: "FAT16 (LBA)", 0x83: "Linux", 0xAF: "Apple HFS",
    0x27: "Recuperação", 0x17: "NTFS oculto",
}


def _guid(b: bytes) -> str:
    d1, d2, d3 = struct.unpack_from("<IHH", b, 0)
    rest = b[8:16].hex().upper()
    return f"{d1:08X}-{d2:04X}-{d3:04X}-{rest[:4]}-{rest[4:]}"


def probe_fs(boot: bytes) -> str | None:
    for p in (ntfs.probe, exfat.probe, fat.probe):
        r = p(boot)
        if r:
            return r
    return None


def open_volume(reader, base: int):
    """Abre o sistema de arquivos que começa em `base`, ou devolve None."""
    boot = reader.read(base, 512)
    kind = probe_fs(boot)
    try:
        if kind == "NTFS":
            return ntfs.NtfsVolume(reader, base, boot)
        if kind == "exFAT":
            return exfat.ExfatVolume(reader, base, boot)
        if kind in ("FAT12", "FAT16", "FAT32"):
            return fat.FatVolume.from_boot(reader, base, boot)
    except (ValueError, struct.error):
        return None
    return None


def list_partitions(reader) -> list[Partition]:
    """Lê a tabela de partições (MBR ou GPT). Se o setor 0 já for um volume
    (comum em pendrives/cartões formatados sem partição) devolve um item só."""
    s0 = reader.read(0, 512)
    size = reader.size
    fs0 = probe_fs(s0)
    if fs0:
        return [Partition(0, 0, size, "Volume inteiro", fs0)]
    parts: list[Partition] = []
    if len(s0) < 512 or s0[510:512] != b"\x55\xAA":
        return parts
    entries = [s0[446 + 16 * i:446 + 16 * (i + 1)] for i in range(4)]
    if any(e[4] == 0xEE for e in entries):
        hdr = reader.read(512, 512)
        if hdr[:8] == b"EFI PART":
            lba = struct.unpack_from("<Q", hdr, 72)[0]
            num = min(struct.unpack_from("<I", hdr, 80)[0], 256)
            esz = struct.unpack_from("<I", hdr, 84)[0] or 128
            table = reader.read(lba * 512, num * esz)
            for i in range(num):
                e = table[i * esz:(i + 1) * esz]
                if len(e) < 128 or e[:16] == b"\0" * 16:
                    continue
                first, last = struct.unpack_from("<QQ", e, 32)
                tname = GPT_TYPES.get(_guid(e[:16]), "Partição GPT")
                try:
                    label = e[56:128].decode("utf-16-le").split("\x00")[0]
                except UnicodeDecodeError:
                    label = ""
                parts.append(Partition(len(parts), first * 512, (last - first + 1) * 512, tname, label=label))
    else:
        def add_mbr(e, base_lba=0):
            t = e[4]
            start, count = struct.unpack_from("<II", e, 8)
            if t == 0 or count == 0:
                return None
            return t, base_lba + start, count

        ext_base = None
        for e in entries:
            r = add_mbr(e)
            if not r:
                continue
            t, start, count = r
            if t in (0x05, 0x0F, 0x85):
                ext_base = start
                continue
            parts.append(Partition(len(parts), start * 512, count * 512, MBR_TYPES.get(t, f"Tipo 0x{t:02X}")))
        # partições lógicas (EBR)
        ebr = ext_base
        seen = set()
        while ebr and ebr not in seen and len(seen) < 64:
            seen.add(ebr)
            s = reader.read(ebr * 512, 512)
            if len(s) < 512 or s[510:512] != b"\x55\xAA":
                break
            e1 = s[446:462]
            e2 = s[462:478]
            r = add_mbr(e1, ebr)
            if r:
                parts.append(Partition(len(parts), r[1] * 512, r[2] * 512, "Lógica " + MBR_TYPES.get(r[0], "")))
            nxt = struct.unpack_from("<I", e2, 8)[0]
            ebr = ext_base + nxt if e2[4] and nxt else None
    for p in parts:
        boot = reader.read(p.offset, 512)
        p.fs = probe_fs(boot) or "RAW / danificado"
    return parts


def _fat_table_ok(reader, base: int, boot: bytes, kind: str) -> bool:
    try:
        if kind == "exFAT":
            bps = 1 << boot[108]
            fat_off = struct.unpack_from("<I", boot, 80)[0]
            head = reader.read(base + fat_off * bps, 8)
            return head[:4] == b"\xF8\xFF\xFF\xFF"
        bps = struct.unpack_from("<H", boot, 11)[0]
        reserved = struct.unpack_from("<H", boot, 14)[0]
        media = boot[21]
        head = reader.read(base + reserved * bps, 4)
        return len(head) >= 3 and head[0] == media and head[1:3] == b"\xFF\xFF"
    except Exception:
        return False


def find_lost_volumes(reader, max_bytes: int = 512 * 1024 * 1024, cancel=None) -> list[tuple[int, str, int]]:
    """Procura setores de boot (inclusive cópias de backup) quando a tabela de
    partições ou o boot principal estão corrompidos — caso típico de cartão SD
    que o Windows diz "precisa ser formatado"."""
    found: dict[int, tuple[str, int]] = {}
    step = 4 * 1024 * 1024
    limit = min(max_bytes, reader.size or max_bytes)
    pos = 0
    while pos < limit:
        if cancel and cancel.is_set():
            break
        buf = reader.read(pos, step)
        if not buf:
            break
        for k in range(0, len(buf) - 511, 512):
            if buf[k + 510:k + 512] != b"\x55\xAA" and buf[k + 3:k + 11] not in (b"EXFAT   ", b"NTFS    "):
                continue
            boot = buf[k:k + 512]
            kind = probe_fs(boot)
            if not kind:
                continue
            off = pos + k
            if kind == "NTFS":
                found.setdefault(off, (kind, off))
                continue
            backup_dist = 12 if kind == "exFAT" else 6
            bps = 1 << boot[108] if kind == "exFAT" else struct.unpack_from("<H", boot, 11)[0]
            for base in (off, off - backup_dist * bps):
                if base >= 0 and _fat_table_ok(reader, base, boot, kind):
                    found.setdefault(base, (kind, off))
                    break
        pos += step
    # devolve (início_do_volume, tipo, posição_do_setor_de_boot_utilizável)
    return [(b, k, o) for b, (k, o) in sorted(found.items())]


def open_volume_with_boot(reader, base: int, boot: bytes):
    """Abre um volume usando um setor de boot fornecido (ex.: cópia de backup)."""
    kind = probe_fs(boot)
    try:
        if kind == "exFAT":
            return exfat.ExfatVolume(reader, base, boot)
        if kind in ("FAT12", "FAT16", "FAT32"):
            return fat.FatVolume.from_boot(reader, base, boot)
        if kind == "NTFS":
            return ntfs.NtfsVolume(reader, base, boot)
    except (ValueError, struct.error):
        return None
    return None
