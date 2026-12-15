"""Janela do Recovery Free.

A interface é uma página (React, construída em gui/web a partir de frontend/)
aberta numa janela nativa pelo pywebview: Edge WebView2 no Windows, WebKit no
macOS e Qt WebEngine no Linux. O motor continua 100% em Python (bridge.py).

Variáveis úteis:
  RECOVERYFREE_DEBUG=1   abre as ferramentas de desenvolvedor
  RECOVERYFREE_SMOKE=1   abre, confere se a interface desenhou e fecha (CI)
"""
from __future__ import annotations

import os
import sys

from .. import __version__
from .bridge import Bridge

WEB_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")
REPO_URL = "https://github.com/DhionathanRibeiro/recovery-free"


def _storage_dir() -> str:
    """Onde a janela guarda preferências (tema, modo de exibição)."""
    if sys.platform == "win32":
        base = os.environ.get("APPDATA") or os.path.expanduser("~")
        path = os.path.join(base, "RecoveryFree")
    elif sys.platform == "darwin":
        path = os.path.expanduser("~/Library/Application Support/RecoveryFree")
    else:
        base = os.environ.get("XDG_DATA_HOME") or os.path.expanduser("~/.local/share")
        path = os.path.join(base, "recoveryfree")
    try:
        os.makedirs(path, exist_ok=True)
    except OSError:
        return ""
    return path


def _on_start(window, bridge: Bridge, smoke: bool):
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


def _smoke(window):
    """Teste de fumaça: a interface carregou, conversou com o Python e desenhou a tela inicial?"""
    import time

    ok = False
    for _ in range(60):
        time.sleep(0.5)
        try:
            ok = bool(window.evaluate_js(
                "!!document.querySelector('header') && document.body.innerText.includes('Vamos buscá-los')"))
        except Exception:  # noqa: BLE001
            ok = False
        if ok:
            break
    print("SMOKE", "OK" if ok else "FALHOU")
    os.environ["RECOVERYFREE_SMOKE_RESULT"] = "0" if ok else "1"
    window.destroy()


def run() -> int:
    index = os.path.join(WEB_DIR, "index.html")
    if not os.path.exists(index):
        print("Interface não encontrada em", WEB_DIR,
              "\nConstrua-a com:  cd frontend && npm install && npm run build", file=sys.stderr)
        return 1
    try:
        import webview
    except ImportError:
        print("Falta o pywebview. Instale com:  pip install pywebview", file=sys.stderr)
        return 1

    smoke = os.environ.get("RECOVERYFREE_SMOKE") == "1"
    debug = os.environ.get("RECOVERYFREE_DEBUG") == "1"
    bridge = Bridge()
    dark = "#111113"
    window = webview.create_window(
        f"Recovery Free {__version__}",
        url=index,
        js_api=bridge,
        width=1320,
        height=860,
        min_size=(960, 640),
        background_color=dark,
        text_select=False,
    )
    bridge._window = window

    kw = {"debug": debug, "private_mode": False}
    storage = _storage_dir()
    if storage:
        kw["storage_path"] = storage
    if sys.platform.startswith("linux"):
        kw["gui"] = "qt"  # Qt WebEngine (vem com o PySide6); não exige GTK instalado
    icon = os.path.join(WEB_DIR, "icon.png")
    if os.path.exists(icon):
        kw["icon"] = icon

    webview.start(_on_start, (window, bridge, smoke), **kw)
    if smoke:
        return int(os.environ.get("RECOVERYFREE_SMOKE_RESULT", "1"))
    return 0
