"""Diagnóstico e reparo de arquivos corrompidos.

O arquivo original NUNCA é alterado: o resultado é salvo como um arquivo
novo (ex.: "foto_reparado.jpg") na pasta escolhida.
"""
from __future__ import annotations

import os
from dataclasses import dataclass, field

from . import gif, jpeg, mp4, office, pdf, png

KINDS = {
    "jpeg": ("Foto JPEG", jpeg, {"jpg", "jpeg", "jpe", "jfif"}),
    "png": ("Imagem PNG", png, {"png"}),
    "gif": ("Imagem GIF", gif, {"gif"}),
    "pdf": ("Documento PDF", pdf, {"pdf"}),
    "zip": ("Documento Office / ZIP", office,
            {"docx", "xlsx", "pptx", "odt", "ods", "odp", "zip", "epub", "docm", "xlsm"}),
    "mp4": ("Vídeo MP4/MOV", mp4, {"mp4", "mov", "m4v", "3gp", "m4a"}),
}

SUPPORTED_EXTS = sorted(set().union(*(v[2] for v in KINDS.values())))


@dataclass
class Diagnosis:
    path: str
    kind: str | None
    label: str
    healthy: bool
    problems: list = field(default_factory=list)
    needs_reference: bool = False

    @property
    def supported(self) -> bool:
        return self.kind is not None


@dataclass
class RepairResult:
    ok: bool
    output: str | None
    actions: list = field(default_factory=list)
    extra_outputs: list = field(default_factory=list)


def detect_kind(path: str) -> str | None:
    try:
        with open(path, "rb") as fh:
            head = fh.read(4096)
    except OSError:
        return None
    if head.find(b"\xFF\xD8\xFF") in range(0, 64):
        return "jpeg"
    if b"IHDR" in head[:64] or head.startswith(b"\x89PNG"):
        return "png"
    if head.startswith((b"GIF87a", b"GIF89a")):
        return "gif"
    if b"%PDF" in head[:1024]:
        return "pdf"
    if head.startswith(b"PK\x03\x04") or 0 <= head.find(b"PK\x03\x04") < 512:
        return "zip"
    k = head.find(b"ftyp")
    if 4 <= k < 1024:
        return "mp4"
    ext = os.path.splitext(path)[1].lower().lstrip(".")
    for kind, (_, _, exts) in KINDS.items():
        if ext in exts:
            return kind  # cabeçalho destruído: confia na extensão
    return None


def diagnose(path: str) -> Diagnosis:
    kind = detect_kind(path)
    if kind is None:
        return Diagnosis(path, None, "Tipo não suportado", False,
                         ["Este tipo de arquivo ainda não pode ser reparado"])
    label, mod = KINDS[kind][0], KINDS[kind][1]
    try:
        if kind == "mp4":
            healthy, problems, needs_ref = mod.diagnose_path(path)
        else:
            with open(path, "rb") as fh:
                data = fh.read()
            if not data:
                return Diagnosis(path, kind, label, False, ["Arquivo vazio (0 bytes) — o conteúdo foi perdido; "
                                                            "tente a Recuperação de arquivos no cartão"])
            if data.count(0) == len(data):
                return Diagnosis(path, kind, label, False, ["O arquivo contém apenas zeros — o conteúdo foi "
                                                            "perdido; tente a Recuperação de arquivos"])
            healthy, problems, needs_ref = mod.diagnose(data)
    except Exception as e:  # nunca deixa a interface quebrar
        return Diagnosis(path, kind, label, False, [f"Erro ao analisar: {e}"])
    return Diagnosis(path, kind, label, healthy, problems, needs_ref)


def output_name(path: str, out_dir: str, suffix: str = "_reparado", ext: str | None = None) -> str:
    base, e = os.path.splitext(os.path.basename(path))
    ext = ext if ext is not None else e
    out = os.path.join(out_dir, f"{base}{suffix}{ext}")
    i = 2
    while os.path.exists(out):
        out = os.path.join(out_dir, f"{base}{suffix}{i}{ext}")
        i += 1
    return out


def repair(path: str, out_dir: str | None = None, reference: str | None = None, progress=None) -> RepairResult:
    out_dir = out_dir or os.path.dirname(os.path.abspath(path))
    os.makedirs(out_dir, exist_ok=True)
    kind = detect_kind(path)
    if kind is None:
        return RepairResult(False, None, ["Tipo de arquivo não suportado para reparo"])
    mod = KINDS[kind][1]
    try:
        if kind == "mp4":
            out = output_name(path, out_dir)
            ok, actions = mod.repair_path(path, out, reference, progress)
            if not ok and os.path.exists(out):
                os.remove(out)
            return RepairResult(ok, out if ok else None, actions)
        with open(path, "rb") as fh:
            data = fh.read()
        ref = None
        if reference:
            with open(reference, "rb") as fh:
                ref = fh.read()
        fixed, actions, extras = mod.repair(data, ref)
        extra_paths = []
        for suffix, content in extras:
            ep = output_name(path, out_dir, suffix="_reparado" + os.path.splitext(suffix)[0],
                             ext=os.path.splitext(suffix)[1])
            with open(ep, "wb") as fh:
                fh.write(content)
            extra_paths.append(ep)
        if fixed is None:
            return RepairResult(False, None, actions, extra_paths)
        out = output_name(path, out_dir)
        with open(out, "wb") as fh:
            fh.write(fixed)
        return RepairResult(True, out, actions, extra_paths)
    except Exception as e:
        return RepairResult(False, None, [f"Erro durante o reparo: {e}"])
