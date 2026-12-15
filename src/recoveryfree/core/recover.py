"""Grava os arquivos encontrados em uma pasta de destino."""
from __future__ import annotations

import os
from dataclasses import dataclass

from .filesystems.common import clean_name
from .models import FoundFile


@dataclass
class RecoverReport:
    ok: int = 0
    failed: int = 0
    bytes_written: int = 0
    errors: list = None

    def __post_init__(self):
        self.errors = self.errors or []


def _unique(path: str) -> str:
    if not os.path.exists(path):
        return path
    root, ext = os.path.splitext(path)
    i = 1
    while os.path.exists(f"{root} ({i}){ext}"):
        i += 1
    return f"{root} ({i}){ext}"


def recover_file(reader, f: FoundFile, dest_root: str, keep_structure: bool = True) -> str:
    parts = [clean_name(p) for p in f.path.split("/") if p] if keep_structure else []
    folder = os.path.join(dest_root, *parts)
    os.makedirs(folder, exist_ok=True)
    out = _unique(os.path.join(folder, clean_name(f.name)))
    with open(out, "wb") as fh:
        if f.inline is not None:
            fh.write(f.inline)
        else:
            for block in reader.iter_extents(f.extents, f.size):
                fh.write(block)
    if f.mtime:
        try:
            os.utime(out, (f.mtime, f.mtime))
        except (OSError, OverflowError, ValueError):
            pass
    return out


def recover_files(reader, files, dest_root: str, keep_structure=True, progress=None, cancel=None) -> RecoverReport:
    rep = RecoverReport()
    total = sum(f.size for f in files) or 1
    done = 0
    for i, f in enumerate(files):
        if cancel and cancel.is_set():
            break
        try:
            recover_file(reader, f, dest_root, keep_structure)
            rep.ok += 1
            rep.bytes_written += f.size
        except OSError as e:
            rep.failed += 1
            rep.errors.append(f"{f.full_path}: {e}")
        done += f.size
        if progress:
            progress(done / total, f"{i + 1}/{len(files)} — {f.name}")
    return rep
