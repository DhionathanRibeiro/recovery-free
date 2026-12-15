"""Ponte entre a interface (HTML/React, em gui/web) e o motor de recuperação.

O pywebview expõe os métodos públicos desta classe ao JavaScript como
`window.pywebview.api.<método>()`, que devolve uma Promise. Cada chamada roda
numa thread própria; tarefas longas (verificar, salvar, reparar, copiar)
começam numa thread separada e respondem na hora, mandando o andamento como
eventos: `window.__rf({type: ..., ...})`.

Regras da casa:
- nada aqui altera o dispositivo de origem (só leitura);
- nenhum erro derruba a interface: vira mensagem em português;
- eventos frequentes (arquivo encontrado, progresso) são agrupados para a
  interface continuar fluida mesmo com centenas de milhares de arquivos.
"""
from __future__ import annotations

import base64
import io
import json
import os
import re
import subprocess
import sys
import threading
import time
import traceback
import webbrowser
import zipfile
from dataclasses import asdict

from .. import __version__, repair
from ..core import devices as devmod
from ..core.imaging import create_image
from ..core.models import FoundFile
from ..core.reader import SafeReader
from ..core.recover import recover_files
from ..core.scanner import Scanner, same_device_warning

PREVIEW_LIMIT = 60 * 1024 * 1024     # não gera prévia de arquivos maiores que isso
THUMB_LIMIT = 40 * 1024 * 1024
TEXT_EXTS = {"txt", "csv", "html", "htm", "xml", "json", "md", "log", "ini", "srt"}
IMAGE_TYPES = [
    "Imagens de disco (*.img;*.dd;*.bin;*.iso;*.raw;*.dmg)",
    "Todos os arquivos (*.*)",
]


def _friendly(e: BaseException) -> str:
    """Erro técnico → frase que uma pessoa entende."""
    msg = str(e) or e.__class__.__name__
    if isinstance(e, PermissionError) or "Permission denied" in msg or "Acesso negado" in msg or "WinError 5" in msg:
        if sys.platform == "win32":
            return "Sem permissão para ler este dispositivo. Abra o Fenec Recovery como administrador."
        return "Sem permissão para ler este dispositivo. Abra o Fenec Recovery com sudo."
    if isinstance(e, FileNotFoundError):
        return "O dispositivo ou arquivo não foi encontrado. Ele foi desconectado?"
    return msg


def _file_dict(fid: int, f: FoundFile) -> dict:
    return {
        "id": fid, "name": f.name, "path": f.path, "size": f.size, "status": f.status,
        "source": f.source, "mtime": f.mtime, "category": f.category, "chance": f.chance, "note": f.note,
    }


def _data_url(img, max_side: int, quality: int) -> str:
    from PIL import Image, ImageOps

    img = ImageOps.exif_transpose(img)
    img.thumbnail((max_side, max_side), Image.LANCZOS if max_side > 400 else Image.BILINEAR)
    if img.mode not in ("RGB", "L"):
        img = img.convert("RGB")
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=quality, optimize=max_side > 400)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()


class _Throttle:
    """Deixa passar no máximo uma chamada a cada `interval` segundos (a última sempre passa com flush)."""

    def __init__(self, interval: float):
        self.interval = interval
        self.last = 0.0

    def ready(self) -> bool:
        now = time.monotonic()
        if now - self.last >= self.interval:
            self.last = now
            return True
        return False


class Bridge:
    def __init__(self):
        self._window = None
        self._files: dict[int, FoundFile] = {}
        self._next_id = 1                    # ids nunca se repetem entre verificações
        self._source: str | None = None
        self._reader: SafeReader | None = None
        self._read_lock = threading.Lock()
        self._thumbs: dict[int, str | None] = {}
        self._cancel = {k: threading.Event() for k in ("scan", "recover", "image")}
        self._busy = {k: False for k in ("scan", "recover", "repair", "image")}

    # ------------------------------------------------------------ infraestrutura
    def _emit(self, event: dict):
        if not self._window:
            return
        try:
            self._window.evaluate_js(f"window.__rf && window.__rf({json.dumps(event, ensure_ascii=False)})")
        except Exception:  # janela fechando
            pass

    def _thread(self, fn, *args):
        def run():
            try:
                fn(*args)
            except Exception:  # noqa: BLE001 — já foi convertido em evento por quem chamou
                traceback.print_exc()
        t = threading.Thread(target=run, daemon=True)
        t.start()

    def _dialog(self, kind, **kw):
        try:
            return self._window.create_file_dialog(kind, **kw)
        except Exception:
            traceback.print_exc()
            return None

    def _read(self, f: FoundFile, limit: int) -> bytes | None:
        if f.inline is not None:
            return f.inline
        if f.size > limit or not self._reader:
            return None
        with self._read_lock:
            return self._reader.read_extents(f.extents, f.size)

    # ------------------------------------------------------------ geral
    def info(self):
        admin = devmod.is_admin()
        return {
            "version": __version__,
            "platform": sys.platform if sys.platform in ("win32", "darwin") else "linux",
            "admin": admin,
            "can_elevate": sys.platform == "win32" and not admin,
        }

    def devices(self):
        try:
            return [asdict(d) for d in devmod.list_devices()]
        except Exception as e:  # noqa: BLE001
            traceback.print_exc()
            raise RuntimeError(_friendly(e)) from e

    def pick_image(self):
        import webview
        r = self._dialog(webview.FileDialog.OPEN, file_types=IMAGE_TYPES)
        if not r:
            return None
        path = r[0] if isinstance(r, (list, tuple)) else r
        return asdict(devmod.Device(path, os.path.basename(path), os.path.getsize(path), "image"))

    def open_url(self, url: str):
        if url.startswith("https://"):
            webbrowser.open(url)

    def open_path(self, path: str):
        try:
            if sys.platform == "win32":
                os.startfile(path)  # type: ignore[attr-defined]
            elif sys.platform == "darwin":
                subprocess.Popen(["open", path])
            else:
                subprocess.Popen(["xdg-open", path])
        except OSError:
            traceback.print_exc()

    def reveal(self, path: str):
        try:
            if sys.platform == "win32":
                subprocess.Popen(["explorer", "/select,", os.path.normpath(path)])
            elif sys.platform == "darwin":
                subprocess.Popen(["open", "-R", path])
            else:
                subprocess.Popen(["xdg-open", os.path.dirname(path) or "."])
        except OSError:
            traceback.print_exc()

    def restart_admin(self):
        if sys.platform != "win32":
            return
        import ctypes
        if getattr(sys, "frozen", False):
            exe, params = sys.executable, ""
        else:
            exe, params = sys.executable, "-m recoveryfree"
        ok = ctypes.windll.shell32.ShellExecuteW(None, "runas", exe, params, os.getcwd(), 1)
        if ok > 32 and self._window:  # a nova janela abriu: fecha esta
            self._window.destroy()

    def cancel(self, task: str):
        if task in self._cancel:
            self._cancel[task].set()

    # ------------------------------------------------------------ verificação
    def start_scan(self, path: str, deep: bool, groups):
        if self._busy["scan"]:
            return {"ok": False, "error": "Já existe uma verificação em andamento."}
        try:
            SafeReader(path).close()
        except Exception as e:  # noqa: BLE001
            return {"ok": False, "error": _friendly(e)}
        self._busy["scan"] = True
        self._cancel["scan"].clear()
        with self._read_lock:
            if self._reader:
                self._reader.close()
                self._reader = None
        self._files.clear()
        self._thumbs.clear()
        self._source = path
        self._thread(self._scan, path, bool(deep), set(groups) if groups else None)
        return {"ok": True}

    def _scan(self, path, deep, groups):
        pending: list[dict] = []
        lock = threading.Lock()
        found_t = _Throttle(0.25)
        prog_t = _Throttle(0.15)

        def flush():
            with lock:
                batch = pending[:]
                pending.clear()
            if batch:
                self._emit({"type": "scan:found", "files": batch})

        def on_found(f: FoundFile):
            fid = self._next_id
            self._next_id += 1
            self._files[fid] = f
            with lock:
                pending.append(_file_dict(fid, f))
            if found_t.ready():
                flush()

        def on_progress(frac, text):
            if prog_t.ready():
                self._emit({"type": "scan:progress", "frac": frac, "text": text})

        result = {"cancelled": False, "seconds": 0, "bad_sectors": 0, "volumes": [], "count": 0}
        try:
            sc = Scanner(path, deep=deep, groups=groups, on_stage=lambda t: self._emit({"type": "scan:stage", "text": t}),
                         on_progress=on_progress, on_found=on_found)
            sc.cancel_event = self._cancel["scan"]
            res = sc.run()
            flush()
            result.update(cancelled=res.cancelled, seconds=res.seconds, bad_sectors=res.bad_sectors,
                          volumes=res.volumes, count=len(res.files))
            if sc.reader:
                sc.reader.close()
            with self._read_lock:
                self._reader = SafeReader(path)  # para prévias e miniaturas
        except Exception as e:  # noqa: BLE001
            traceback.print_exc()
            flush()
            result["error"] = _friendly(e)
        finally:
            self._busy["scan"] = False
            self._emit({"type": "scan:done", "result": result})

    def preview(self, fid: int):
        f = self._files.get(fid)
        if not f:
            return {"kind": "none", "reason": "Arquivo não encontrado."}
        try:
            if f.category in ("image", "raw"):
                data = self._read(f, PREVIEW_LIMIT)
                if data is None:
                    return {"kind": "none", "reason": "Arquivo grande demais para a prévia. Recupere-o para abrir."}
                img = self._open_image(data, f.category == "raw")
                if img is None:
                    return {"kind": "none", "reason": "Não deu para gerar a prévia: o arquivo pode estar danificado. "
                                                      "Depois de recuperar, tente a aba Reparar."}
                return {"kind": "image", "src": _data_url(img, 1400, 86), "width": img.width, "height": img.height}
            if f.ext in TEXT_EXTS:
                data = self._read(f, PREVIEW_LIMIT)
                if data:
                    return {"kind": "text", "text": data[:6000].decode("utf-8", "replace")}
            if f.ext in ("docx", "odt", "pptx", "xlsx"):
                data = self._read(f, PREVIEW_LIMIT)
                text = self._office_text(data) if data else ""
                if text:
                    return {"kind": "text", "text": text}
            if f.category == "video":
                return {"kind": "none", "reason": "A prévia de vídeos não está disponível. Recupere o arquivo para assistir."}
            return {"kind": "none", "reason": "Prévia disponível para fotos e textos. Recupere o arquivo para abri-lo."}
        except Exception as e:  # noqa: BLE001
            traceback.print_exc()
            return {"kind": "none", "reason": f"Não deu para gerar a prévia ({_friendly(e)})."}

    def thumb(self, fid: int):
        if fid in self._thumbs:
            return self._thumbs[fid]
        f = self._files.get(fid)
        out = None
        if f and f.category in ("image", "raw"):
            try:
                data = self._read(f, THUMB_LIMIT)
                img = self._open_image(data, f.category == "raw") if data else None
                if img is not None:
                    out = _data_url(img, 320, 72)
            except Exception:  # noqa: BLE001 — sem miniatura, mostra o ícone
                out = None
        self._thumbs[fid] = out
        return out

    @staticmethod
    def _open_image(data: bytes, raw: bool):
        from PIL import Image
        Image.MAX_IMAGE_PIXELS = 200_000_000
        try:
            img = Image.open(io.BytesIO(data))
            img.draft("RGB", (1600, 1600))  # JPEG: decodifica já reduzido (muito mais rápido)
            img.load()
            return img
        except Exception:  # noqa: BLE001
            pass
        if raw or data[:3] == b"\xff\xd8\xff":
            from ..repair.jpeg import extract_embedded
            for emb in sorted(extract_embedded(data) or [], key=len, reverse=True):
                try:
                    img = Image.open(io.BytesIO(emb))
                    img.load()
                    return img
                except Exception:  # noqa: BLE001
                    continue
        return None

    @staticmethod
    def _office_text(data: bytes) -> str:
        try:
            z = zipfile.ZipFile(io.BytesIO(data))
        except zipfile.BadZipFile:
            return ""
        for name in ("word/document.xml", "content.xml", "ppt/slides/slide1.xml", "xl/sharedStrings.xml"):
            if name in z.namelist():
                xml = z.read(name).decode("utf-8", "replace")
                xml = re.sub(r"</w:p>|</text:p>|</a:p>", "\n", xml)
                txt = re.sub(r"<[^>]+>", "", xml)
                return re.sub(r"\n{3,}", "\n\n", txt).strip()[:6000]
        return ""

    # ------------------------------------------------------------ salvar
    def pick_folder(self):
        import webview
        r = self._dialog(webview.FileDialog.FOLDER)
        if not r:
            return None
        return r[0] if isinstance(r, (list, tuple)) else r

    def same_device(self, dest: str):
        return bool(self._source and same_device_warning(self._source, dest))

    def start_recover(self, ids, dest: str, keep: bool):
        if self._busy["recover"]:
            return {"ok": False, "error": "Já existe um salvamento em andamento."}
        files = [self._files[i] for i in ids if i in self._files]
        if not files:
            return {"ok": False, "error": "Nenhum arquivo marcado."}
        try:
            os.makedirs(dest, exist_ok=True)
        except OSError as e:
            return {"ok": False, "error": f"Não foi possível usar esta pasta: {_friendly(e)}"}
        self._busy["recover"] = True
        self._cancel["recover"].clear()
        self._thread(self._recover, files, dest, bool(keep))
        return {"ok": True}

    def _recover(self, files, dest, keep):
        t = _Throttle(0.1)
        out = {"ok": 0, "failed": 0, "bytes": 0, "errors": [], "dest": dest, "cancelled": False}
        try:
            with SafeReader(self._source) as r:
                rep = recover_files(r, files, dest, keep,
                                    progress=lambda f, txt: t.ready() and self._emit(
                                        {"type": "recover:progress", "frac": f, "text": txt}),
                                    cancel=self._cancel["recover"])
            out.update(ok=rep.ok, failed=rep.failed, bytes=rep.bytes_written, errors=rep.errors[:20],
                       cancelled=self._cancel["recover"].is_set())
        except Exception as e:  # noqa: BLE001
            traceback.print_exc()
            out["error"] = _friendly(e)
        finally:
            self._busy["recover"] = False
            self._emit({"type": "recover:done", "result": out})

    # ------------------------------------------------------------ reparo
    def pick_files(self):
        import webview
        exts = ";".join(f"*.{e}" for e in repair.SUPPORTED_EXTS)
        r = self._dialog(webview.FileDialog.OPEN, allow_multiple=True,
                         file_types=[f"Arquivos que podem ser reparados ({exts})", "Todos os arquivos (*.*)"])
        return list(r or [])

    def pick_reference(self):
        import webview
        r = self._dialog(webview.FileDialog.OPEN, file_types=["Todos os arquivos (*.*)"])
        if not r:
            return None
        return r[0] if isinstance(r, (list, tuple)) else r

    def diagnose(self, paths):
        out = []
        for p in paths:
            d = repair.diagnose(p)
            try:
                size = os.path.getsize(p)
            except OSError:
                size = 0
            out.append({"path": p, "name": os.path.basename(p), "size": size, "kind": d.kind, "label": d.label,
                        "healthy": d.healthy, "problems": list(d.problems), "needs_reference": d.needs_reference,
                        "supported": d.supported})
        return out

    def start_repair(self, items, out_dir):
        if self._busy["repair"]:
            return {"ok": False, "error": "Já existe um reparo em andamento."}
        self._busy["repair"] = True
        self._thread(self._repair, list(items), out_dir or None)
        return {"ok": True}

    def _repair(self, items, out_dir):
        try:
            for i, it in enumerate(items):
                t = _Throttle(0.15)

                def prog(frac, i=i, t=t):
                    if t.ready():
                        self._emit({"type": "repair:progress", "index": i, "frac": frac})

                self._emit({"type": "repair:progress", "index": i, "frac": 0})
                res = repair.repair(it["path"], out_dir, it.get("ref"), progress=prog)
                self._emit({"type": "repair:item", "index": i, "result": {
                    "ok": res.ok, "output": res.output, "actions": list(res.actions),
                    "extra_outputs": list(res.extra_outputs)}})
        finally:
            self._busy["repair"] = False
            self._emit({"type": "repair:done"})

    # ------------------------------------------------------------ imagem do disco
    def pick_image_dest(self, name: str):
        import webview
        r = self._dialog(webview.FileDialog.SAVE, save_filename=name,
                         file_types=["Imagem de disco (*.img)", "Todos os arquivos (*.*)"])
        if not r:
            return None
        path = r[0] if isinstance(r, (list, tuple)) else r
        return path if os.path.splitext(path)[1] else path + ".img"

    def start_image(self, source: str, dest: str):
        if self._busy["image"]:
            return {"ok": False, "error": "Já existe uma cópia em andamento."}
        try:
            SafeReader(source).close()
        except Exception as e:  # noqa: BLE001
            return {"ok": False, "error": _friendly(e)}
        if same_device_warning(source, os.path.dirname(dest) or "."):
            return {"ok": False, "error": "O destino está no mesmo dispositivo que será copiado. Escolha outro disco."}
        self._busy["image"] = True
        self._cancel["image"].clear()
        self._thread(self._image, source, dest)
        return {"ok": True}

    def _image(self, source, dest):
        t = _Throttle(0.2)

        def stats(pos, total, speed, eta, bad):
            if t.ready():
                self._emit({"type": "image:progress", "frac": pos / total, "text": "", "speed": speed, "eta": eta,
                            "bad": bad})

        out = {"copied": 0, "total": 0, "bad_sectors": 0, "complete": False, "dest": dest}
        try:
            res = create_image(source, dest, cancel=self._cancel["image"], on_stats=stats)
            out.update(copied=res["copied"], total=res["total"], bad_sectors=res["bad_sectors"],
                       complete=res["complete"])
        except Exception as e:  # noqa: BLE001
            traceback.print_exc()
            out["error"] = _friendly(e)
        finally:
            self._busy["image"] = False
            self._emit({"type": "image:done", "result": out})
