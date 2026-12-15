"""Leitura segura (somente leitura) de discos, cartões SD, pendrives e imagens.

Princípios:
- O dispositivo de origem NUNCA é aberto para escrita.
- Leituras são alinhadas ao setor (exigência do Windows/macOS para discos brutos).
- Setores defeituosos não interrompem o processo: são preenchidos com zeros
  e registrados, como fazem as ferramentas profissionais (ddrescue etc.).
"""
from __future__ import annotations

import os
import sys
import threading


class DeviceAccessError(OSError):
    """Erro ao abrir/ler o dispositivo (geralmente falta de permissão)."""


def _windows_device_size(fd: int) -> int | None:
    try:
        import ctypes
        import msvcrt
        from ctypes import wintypes

        handle = msvcrt.get_osfhandle(fd)
        IOCTL_DISK_GET_LENGTH_INFO = 0x0007405C
        length = ctypes.c_longlong(0)
        returned = wintypes.DWORD(0)
        ok = ctypes.windll.kernel32.DeviceIoControl(
            wintypes.HANDLE(handle), IOCTL_DISK_GET_LENGTH_INFO, None, 0,
            ctypes.byref(length), ctypes.sizeof(length), ctypes.byref(returned), None)
        if ok:
            return int(length.value)
    except Exception:
        pass
    return None


def _macos_device_size(fd: int) -> int | None:
    try:
        import fcntl
        import struct

        DKIOCGETBLOCKSIZE = 0x40046418
        DKIOCGETBLOCKCOUNT = 0x40086419
        bs = struct.unpack("I", fcntl.ioctl(fd, DKIOCGETBLOCKSIZE, b"\0" * 4))[0]
        bc = struct.unpack("Q", fcntl.ioctl(fd, DKIOCGETBLOCKCOUNT, b"\0" * 8))[0]
        return bs * bc
    except Exception:
        return None


class SafeReader:
    """Leitor tolerante a falhas para dispositivos brutos ou arquivos de imagem."""

    def __init__(self, path: str, sector_size: int = 512, size: int | None = None):
        self.path = path
        self.sector_size = sector_size
        self.bad_sectors: list[int] = []
        self._lock = threading.Lock()
        flags = os.O_RDONLY
        if hasattr(os, "O_BINARY"):
            flags |= os.O_BINARY
        try:
            self._fd = os.open(path, flags)
        except PermissionError as e:
            raise DeviceAccessError(
                "Sem permissão para ler o dispositivo. Execute o programa como "
                "Administrador (Windows) ou com sudo (Linux/macOS).") from e
        except OSError as e:
            raise DeviceAccessError(f"Não foi possível abrir {path}: {e}") from e
        self.size = size if size is not None else self._detect_size()

    def _detect_size(self) -> int:
        size = None
        if sys.platform == "win32":
            size = _windows_device_size(self._fd)
        elif sys.platform == "darwin":
            size = _macos_device_size(self._fd)
        if not size:
            try:
                size = os.lseek(self._fd, 0, os.SEEK_END)
            except OSError:
                size = 0
        if not size:
            try:
                size = os.fstat(self._fd).st_size
            except OSError:
                size = 0
        return int(size or 0)

    # ------------------------------------------------------------------ leitura
    def _raw_read(self, offset: int, length: int) -> bytes:
        with self._lock:
            os.lseek(self._fd, offset, os.SEEK_SET)
            chunks = []
            remaining = length
            while remaining > 0:
                data = os.read(self._fd, remaining)
                if not data:
                    break
                chunks.append(data)
                remaining -= len(data)
            return b"".join(chunks)

    def read(self, offset: int, length: int) -> bytes:
        """Lê `length` bytes a partir de `offset`. Nunca lança erro de E/S:
        regiões ilegíveis voltam como zeros."""
        if length <= 0 or offset < 0:
            return b""
        if self.size and offset >= self.size:
            return b""
        if self.size:
            length = min(length, self.size - offset)
        ss = self.sector_size
        start = (offset // ss) * ss
        end = -(-(offset + length) // ss) * ss
        if self.size:
            end_limit = -(-self.size // ss) * ss
            end = min(end, end_limit)
        try:
            data = self._raw_read(start, end - start)
        except OSError:
            data = self._read_sector_by_sector(start, end)
        head = offset - start
        return data[head:head + length]

    def _read_sector_by_sector(self, start: int, end: int) -> bytes:
        ss = self.sector_size
        out = bytearray()
        pos = start
        while pos < end:
            try:
                chunk = self._raw_read(pos, ss)
                if len(chunk) < ss:
                    chunk = chunk + b"\0" * (ss - len(chunk))
            except OSError:
                chunk = b"\0" * ss
                self.bad_sectors.append(pos // ss)
            out += chunk
            pos += ss
        return bytes(out)

    def read_extents(self, extents, size: int | None = None) -> bytes:
        """Lê uma lista de extensões [(offset|None, tamanho)]. offset None = região esparsa (zeros)."""
        parts = []
        total = 0
        for off, ln in extents:
            if size is not None and total >= size:
                break
            if size is not None:
                ln = min(ln, size - total)
            parts.append(b"\0" * ln if off is None else self.read(off, ln))
            total += ln
        return b"".join(parts)

    def iter_extents(self, extents, size: int | None = None, block: int = 4 * 1024 * 1024):
        """Igual a read_extents, mas em blocos (para arquivos grandes)."""
        total = 0
        for off, ln in extents:
            if size is not None:
                ln = min(ln, size - total)
            if ln <= 0:
                break
            pos = 0
            while pos < ln:
                n = min(block, ln - pos)
                yield b"\0" * n if off is None else self.read(off + pos, n)
                pos += n
            total += ln

    def close(self):
        try:
            os.close(self._fd)
        except OSError:
            pass

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()


class SubReader:
    """Visão de uma partição dentro de um disco (offset relativo)."""

    def __init__(self, parent: SafeReader, base: int, size: int):
        self.parent = parent
        self.base = base
        self.size = size
        self.sector_size = parent.sector_size

    def read(self, offset: int, length: int) -> bytes:
        if offset >= self.size:
            return b""
        length = min(length, self.size - offset)
        return self.parent.read(self.base + offset, length)
