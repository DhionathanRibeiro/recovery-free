"""Janela do Fenec Recovery.

A interface é uma página (React, construída em gui/web a partir de frontend/)
aberta numa janela nativa pelo pywebview: Edge WebView2 no Windows, WebKit no
macOS e Qt WebEngine no Linux. O motor continua 100% em Python (bridge.py).

Se algo der errado ao abrir, o app NUNCA fecha calado: grava o motivo em
recoveryfree.log (na pasta de dados do app) e mostra uma janela de aviso.

Variáveis úteis:
  RECOVERYFREE_DEBUG=1   abre as ferramentas de desenvolvedor
  RECOVERYFREE_SMOKE=1   abre, confere se a interface desenhou e fecha (CI)
"""
from __future__ import annotations

import os
import sys
import time
import traceback

from .. import __version__

WEB_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")
REPO_URL = "https://github.com/DhionathanRibeiro/recovery-free"
WEBVIEW2_URL = "https://go.microsoft.com/fwlink/p/?LinkId=2124703"


def _storage_dir() -> str:
    """Onde o app guarda preferências (tema, modo de exibição) e o log."""
    if sys.platform == "win32":
        base = os.environ.get("APPDATA") or os.path.expanduser("~")
        path = os.path.join(base, "FenecRecovery")
    elif sys.platform == "darwin":
        path = os.path.expanduser("~/Library/Application Support/FenecRecovery")
    else:
        base = os.environ.get("XDG_DATA_HOME") or os.path.expanduser("~/.local/share")
        path = os.path.join(base, "fenecrecovery")
    try:
        os.makedirs(path, exist_ok=True)
    except OSError:
        return ""
    return path


def log_path() -> str:
    d = _storage_dir()
    return os.path.join(d, "fenec-recovery.log") if d else ""


_log_fh = [None]


def _setup_log():
    """No executável sem console (Windows/macOS) não existe stdout/stderr: qualquer biblioteca que
    tente escrever neles quebra. Manda tudo para o arquivo de log."""
    path = log_path()
    if not path:
        return
    try:
        if os.path.exists(path) and os.path.getsize(path) > 2_000_000:
            os.remove(path)
        fh = open(path, "a", encoding="utf-8", buffering=1)
    except OSError:
        return
    fh.write(f"\n===== Fenec Recovery {__version__} — {time.strftime('%Y-%m-%d %H:%M:%S')} — {sys.platform} =====\n")
    if sys.stdout is None:
        sys.stdout = fh
    if sys.stderr is None:
        sys.stderr = fh
    _log_fh[0] = fh


def _alert(msg: str):
    """Mostra um aviso nativo (funciona mesmo quando a interface não abriu)."""
    print(msg, file=sys.stderr)
    if os.environ.get("RECOVERYFREE_SMOKE") == "1":
        return  # no CI não há ninguém para clicar em "OK"
    try:
        if sys.platform == "win32":
            import ctypes
            ctypes.windll.user32.MessageBoxW(None, msg, "Fenec Recovery", 0x10 | 0x40000)  # erro, sempre na frente
        elif sys.platform == "darwin":
            import subprocess
            safe = msg.replace("\\", "\\\\").replace('"', '\\"')
            subprocess.run(["osascript", "-e", f'display alert "Fenec Recovery" message "{safe}" as critical'],
                           timeout=600)
    except Exception:  # noqa: BLE001
        pass


def _why(e: BaseException) -> str:
    text = f"{e.__class__.__name__}: {e}"
    hint = ""
    if sys.platform == "win32":
        low = text.lower()
        if "webview2" in low or "edgechromium" in low or "clr" in low or "pythonnet" in low or ".net" in low:
            hint = ("\n\nProvável causa: falta o Microsoft Edge WebView2 Runtime (ou o .NET Framework 4.6.2+).\n"
                    f"Instale o WebView2 (gratuito, da Microsoft): {WEBVIEW2_URL}\ne abra o Fenec Recovery de novo.")
    return text + hint


def _on_start(window, bridge, smoke: bool):
    # Arquivos soltos na janela: o pywebview entrega o caminho completo e a interface abre o Reparo.
    try:
        from webview.dom import DOMEventHandler

        def on_drop(e):
            files = (e.get("dataTransfer") or {}).get("files") or []
            paths = [f["pywebviewFullPath"] for f in files if f.get("pywebviewFullPath")]
            if paths:
                bridge._emit({"type": "drop", "paths": paths})

        window.dom.document.events.drop += DOMEventHandler(on_drop, True, True)
    except Exception as e:  # noqa: BLE001 — arrastar é um extra; o botão "escolher arquivos" sempre funciona
        print("Arrastar e soltar indisponível:", e)

    if smoke:
        _smoke(window)
    else:
        _watchdog(window)


def _ui_ready(window) -> bool:
    try:
        return bool(window.evaluate_js("window.__rfReady === true"))
    except Exception:  # noqa: BLE001
        return False


def _watchdog(window):
    """Se a interface não ficar pronta (janela em branco), explica o que fazer em vez de deixar a pessoa
    olhando para uma tela vazia."""
    for _ in range(50):
        time.sleep(0.5)
        if _ui_ready(window):
            print("Interface pronta.")
            return
    try:
        info = window.evaluate_js("navigator.userAgent")
    except Exception as e:  # noqa: BLE001
        info = f"(sem resposta: {e})"
    print("A interface não ficou pronta em 25 s. Navegador:", info)
    msg = "A janela abriu, mas a interface não carregou."
    if sys.platform == "win32":
        msg += ("\n\nIsso costuma acontecer quando o Microsoft Edge WebView2 Runtime está ausente ou desatualizado.\n"
                f"Instale (gratuito, da Microsoft): {WEBVIEW2_URL}\ne abra o Fenec Recovery de novo.")
    msg += f"\n\nDetalhes técnicos em:\n{log_path()}"
    _alert(msg)


def _smoke(window):
    """Teste de fumaça: a interface carregou, conversou com o Python e desenhou a tela inicial?"""
    ok = False
    for _ in range(90):
        time.sleep(0.5)
        try:
            ok = bool(window.evaluate_js(
                "window.__rfReady === true && document.body.innerText.includes('Vamos buscá-los')"))
        except Exception:  # noqa: BLE001
            ok = False
        if ok:
            break
    try:
        print("Navegador:", window.evaluate_js("navigator.userAgent"))
    except Exception:  # noqa: BLE001
        pass
    print("SMOKE", "OK" if ok else "FALHOU")
    os.environ["RECOVERYFREE_SMOKE_RESULT"] = "0" if ok else "1"
    window.destroy()


def run() -> int:
    _setup_log()
    try:
        return _run()
    except Exception as e:  # noqa: BLE001 — qualquer falha vira um aviso legível, nunca um sumiço
        traceback.print_exc()
        if _log_fh[0] is not None and _log_fh[0] is not sys.stderr:
            traceback.print_exc(file=_log_fh[0])
        _alert(f"O Fenec Recovery não conseguiu abrir.\n\n{_why(e)}\n\nDetalhes em:\n{log_path()}")
        return 1


def _run() -> int:
    index = os.path.join(WEB_DIR, "index.html")
    if not os.path.exists(index):
        raise FileNotFoundError(f"Interface não encontrada em {WEB_DIR}. "
                                "Construa-a com: cd frontend && npm install && npm run build")
    import webview

    from .bridge import Bridge

    smoke = os.environ.get("RECOVERYFREE_SMOKE") == "1"
    debug = os.environ.get("RECOVERYFREE_DEBUG") == "1"
    bridge = Bridge()
    window = webview.create_window(
        f"Fenec Recovery {__version__}",
        url=index,
        js_api=bridge,
        width=1320,
        height=860,
        min_size=(960, 640),
        background_color="#111113",
        text_select=False,
    )
    bridge._window = window

    kw = {"debug": debug, "private_mode": False}
    storage = _storage_dir()
    if storage:
        kw["storage_path"] = storage
    if sys.platform == "win32":
        kw["gui"] = "edgechromium"  # nunca cair no motor antigo do Internet Explorer (tela em branco)
    elif sys.platform.startswith("linux"):
        kw["gui"] = "qt"  # Qt WebEngine (vem com o PySide6); não exige GTK instalado
    # Ícone da janela: só no Linux. No Windows o ícone já vem do .exe — e passar um PNG ali derruba o app
    # (o Windows só aceita .ico); no macOS quem define o ícone é o pacote .app.
    icon = os.path.join(WEB_DIR, "icon.png")
    if sys.platform.startswith("linux") and os.path.exists(icon):
        kw["icon"] = icon

    print("Abrindo a janela:", kw.get("gui", "padrão"), "| interface:", index)
    webview.start(_on_start, (window, bridge, smoke), **kw)
    if smoke:
        return int(os.environ.get("RECOVERYFREE_SMOKE_RESULT", "1"))
    return 0
