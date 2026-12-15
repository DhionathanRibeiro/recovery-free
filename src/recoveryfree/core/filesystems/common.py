"""Funções auxiliares para os leitores de sistemas de arquivos."""
from __future__ import annotations

import datetime


def dos_datetime(date: int, time: int = 0) -> float | None:
    if date == 0:
        return None
    try:
        year = 1980 + (date >> 9)
        month = (date >> 5) & 0x0F
        day = date & 0x1F
        hour = time >> 11
        minute = (time >> 5) & 0x3F
        sec = (time & 0x1F) * 2
        return datetime.datetime(year, month, day, hour, minute, min(sec, 59)).timestamp()
    except (ValueError, OverflowError, OSError):
        return None


def filetime_to_ts(ft: int) -> float | None:
    if ft <= 0:
        return None
    try:
        return (ft - 116444736000000000) / 10_000_000
    except Exception:
        return None


def merge_extents(extents):
    """Junta extensões contíguas: [(off, len), ...]."""
    out = []
    for off, ln in extents:
        if out and off is not None and out[-1][0] is not None and out[-1][0] + out[-1][1] == off:
            out[-1] = (out[-1][0], out[-1][1] + ln)
        elif out and off is None and out[-1][0] is None:
            out[-1] = (None, out[-1][1] + ln)
        else:
            out.append((off, ln))
    return out


def clean_name(name: str) -> str:
    bad = '<>:"/\\|?*'
    name = "".join("_" if (c in bad or ord(c) < 32) else c for c in name)
    return name.strip() or "sem_nome"


class Cancelled(Exception):
    pass
