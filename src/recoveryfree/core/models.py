"""Estruturas de dados compartilhadas pelo motor de recuperação."""
from __future__ import annotations

import os
from dataclasses import dataclass, field

# Categorias exibidas na interface (como "Imagens", "Vídeos" etc.)
CATEGORIES = {
    "image": "Imagens",
    "raw": "Fotos RAW",
    "video": "Vídeos",
    "audio": "Áudios",
    "document": "Documentos",
    "archive": "Compactados",
    "other": "Outros",
}

EXT_CATEGORY = {
    # imagens
    "jpg": "image", "jpeg": "image", "png": "image", "gif": "image", "bmp": "image",
    "webp": "image", "heic": "image", "heif": "image", "tif": "image", "tiff": "image",
    "psd": "image", "ico": "image", "svg": "image",
    # raw
    "cr2": "raw", "cr3": "raw", "nef": "raw", "arw": "raw", "dng": "raw", "orf": "raw",
    "rw2": "raw", "raf": "raw", "pef": "raw", "srw": "raw",
    # vídeo
    "mp4": "video", "mov": "video", "m4v": "video", "3gp": "video", "avi": "video",
    "mkv": "video", "webm": "video", "mts": "video", "m2ts": "video", "wmv": "video",
    "flv": "video", "mpg": "video", "mpeg": "video",
    # áudio
    "mp3": "audio", "wav": "audio", "m4a": "audio", "flac": "audio", "ogg": "audio",
    "aac": "audio", "wma": "audio", "opus": "audio",
    # documentos
    "pdf": "document", "doc": "document", "docx": "document", "xls": "document",
    "xlsx": "document", "ppt": "document", "pptx": "document", "odt": "document",
    "ods": "document", "odp": "document", "txt": "document", "rtf": "document",
    "csv": "document", "sqlite": "document", "db": "document", "html": "document",
    # compactados
    "zip": "archive", "rar": "archive", "7z": "archive", "gz": "archive", "tar": "archive",
    "apk": "archive", "jar": "archive",
}


def category_for(name: str) -> str:
    ext = os.path.splitext(name)[1].lower().lstrip(".")
    return EXT_CATEGORY.get(ext, "other")


# status de um arquivo encontrado
EXISTING = "existing"      # arquivo presente (não apagado)
DELETED = "deleted"        # apagado, encontrado pela tabela do sistema de arquivos
CARVED = "carved"          # encontrado por assinatura (varredura profunda)

STATUS_LABEL = {
    EXISTING: "Existente",
    DELETED: "Apagado",
    CARVED: "Encontrado (assinatura)",
}


@dataclass
class FoundFile:
    name: str
    path: str                       # pasta lógica, ex.: "DCIM/100CANON"
    size: int
    extents: list = field(default_factory=list)   # [(offset_absoluto|None, tamanho)]
    status: str = EXISTING
    source: str = ""                # "FAT32", "exFAT", "NTFS", "Assinatura"
    mtime: float | None = None
    is_dir: bool = False
    chance: str = "boa"             # "boa", "média", "baixa" – chance de recuperação
    note: str = ""
    inline: bytes | None = None     # conteúdo pequeno guardado dentro da MFT (NTFS)

    @property
    def category(self) -> str:
        return category_for(self.name)

    @property
    def ext(self) -> str:
        return os.path.splitext(self.name)[1].lower().lstrip(".")

    @property
    def full_path(self) -> str:
        return f"{self.path}/{self.name}" if self.path else self.name

    @property
    def first_offset(self) -> int | None:
        for off, _ in self.extents:
            if off is not None:
                return off
        return None


@dataclass
class Partition:
    index: int
    offset: int
    size: int
    type_name: str
    fs: str = "Desconhecido"
    label: str = ""


def human_size(n: float) -> str:
    for unit in ("B", "KB", "MB", "GB", "TB"):
        if abs(n) < 1024 or unit == "TB":
            return f"{n:.0f} {unit}" if unit == "B" else f"{n:.1f} {unit}"
        n /= 1024
    return f"{n:.1f} TB"
