"""Orquestra a verificação completa de um dispositivo:

1. Lê a tabela de partições (MBR/GPT).
2. Verificação rápida: lê o sistema de arquivos (FAT/exFAT/NTFS) de cada
   partição e lista arquivos existentes e apagados.
3. Se o sistema de arquivos estiver danificado, procura cópias de backup do
   setor de boot.
4. Verificação profunda (opcional): procura arquivos por assinatura em todo
   o dispositivo, inclusive em áreas formatadas.
"""
from __future__ import annotations

import os
import threading
import time
from dataclasses import dataclass, field

from . import filesystems
from .carver import Carver
from .filesystems.common import Cancelled
from .models import FoundFile
from .reader import SafeReader


@dataclass
class ScanResult:
    files: list[FoundFile] = field(default_factory=list)
    volumes: list[str] = field(default_factory=list)
    log: list[str] = field(default_factory=list)
    cancelled: bool = False
    seconds: float = 0.0
    bad_sectors: int = 0


class Scanner:
    """Executa a verificação. Os callbacks são opcionais:

    - on_stage(texto): etapa atual (para mostrar ao usuário)
    - on_progress(fração 0..1, texto)
    - on_found(FoundFile)
    """

    def __init__(self, source: str, deep: bool = True, groups: set | None = None,
                 on_stage=None, on_progress=None, on_found=None):
        self.source = source
        self.deep = deep
        self.groups = groups
        self.cancel_event = threading.Event()
        self.on_stage = on_stage or (lambda t: None)
        self.on_progress = on_progress or (lambda f, t: None)
        self.on_found = on_found or (lambda f: None)
        self.reader: SafeReader | None = None

    def cancel(self):
        self.cancel_event.set()

    def _log(self, res: ScanResult, msg: str):
        res.log.append(msg)
        self.on_stage(msg)

    def run(self) -> ScanResult:
        t0 = time.time()
        res = ScanResult()
        self.reader = SafeReader(self.source)
        r = self.reader
        try:
            self._log(res, "Lendo tabela de partições…")
            parts = filesystems.list_partitions(r)
            volumes = []
            for p in parts:
                vol = filesystems.open_volume(r, p.offset)
                if vol:
                    volumes.append((p.offset, vol))
            if not volumes:
                self._log(res, "Sistema de arquivos não reconhecido — procurando cópias de backup do setor de boot…")
                for base, kind, boot_off in filesystems.find_lost_volumes(r, cancel=self.cancel_event):
                    vol = filesystems.open_volume_with_boot(r, base, r.read(boot_off, 512))
                    if vol:
                        volumes.append((base, vol))
                        self._log(res, f"Volume {kind} recuperado na posição {base:,} bytes".replace(",", "."))
            known_offsets: set[int] = set()
            for base, vol in volumes:
                if self.cancel_event.is_set():
                    raise Cancelled()
                name = f"{vol.fat_type}" + (f" “{vol.label}”" if getattr(vol, "label", "") else "")
                res.volumes.append(name)
                self._log(res, f"Verificação rápida no volume {name}…")
                try:
                    files = vol.scan(cancel=self.cancel_event,
                                     progress=lambda t: self.on_progress(0.0, t))
                except Cancelled:
                    raise
                except Exception as e:  # sistema de arquivos muito danificado
                    self._log(res, f"Falha ao ler {name}: {e}. A verificação profunda continuará.")
                    continue
                if self.groups:
                    files = [f for f in files if f.category in self.groups]
                for f in files:
                    off = f.first_offset
                    if off is not None:
                        known_offsets.add(off)
                    res.files.append(f)
                    self.on_found(f)
                self._log(res, f"{len(files)} arquivos encontrados em {name}")
            if self.deep:
                self._log(res, "Verificação profunda: procurando arquivos por assinatura em todo o dispositivo…")
                carver = Carver(r, groups=self.groups, skip=known_offsets)

                def prog(frac, n):
                    self.on_progress(frac, f"{frac * 100:.1f}% — {n} arquivos por assinatura")

                carved = carver.scan(cancel=self.cancel_event, progress=prog, on_found=self.on_found)
                res.files.extend(carved)
                self._log(res, f"{len(carved)} arquivos encontrados por assinatura")
        except Cancelled:
            res.cancelled = True
            self._log(res, "Verificação interrompida pelo usuário — resultados parciais disponíveis.")
        finally:
            res.bad_sectors = len(r.bad_sectors)
            res.seconds = time.time() - t0
        return res


def same_device_warning(source: str, dest_dir: str) -> bool:
    """True se o destino parece estar no MESMO dispositivo da origem
    (gravar lá pode sobrescrever os arquivos que queremos salvar)."""
    try:
        if os.path.isfile(source):
            return False  # origem é um arquivo de imagem: sem risco
        dst = os.path.realpath(dest_dir)
        if os.name == "nt":
            src = source.rstrip("\\")
            tail = src.split("\\")[-1]
            if len(tail) == 2 and tail[1] == ":":
                return dst[:1].upper() == tail[0].upper()
            return False
        r = os.stat(source).st_rdev
        d = os.stat(dst).st_dev
        if r == d:
            return True
        return os.major(r) == os.major(d) and 0 <= os.minor(d) - os.minor(r) < 16
    except (OSError, AttributeError):
        return False
