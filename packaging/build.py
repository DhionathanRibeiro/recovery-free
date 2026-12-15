"""Gera o executável com PyInstaller.

    cd frontend && npm ci && npm run build   # a interface (vai para src/recoveryfree/gui/web)
    python packaging/build.py

Windows: dist/FenecRecovery.exe (pede permissão de Administrador ao abrir; usa o Edge WebView2 do sistema)
macOS:   dist/FenecRecovery.app (usa o WebKit do sistema)
Linux:   dist/FenecRecovery     (leva o Qt WebEngine junto)
"""
import os
import sys

import PyInstaller.__main__

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "src", "recoveryfree", "gui", "web")
if not os.path.exists(os.path.join(WEB, "index.html")):
    sys.exit("A interface não foi construída. Rode antes:  cd frontend && npm ci && npm run build")

sep = ";" if os.name == "nt" else ":"
args = [
    os.path.join(ROOT, "packaging", "run.py"),
    "--name", "FenecRecovery",
    "--noconfirm",
    "--clean",
    "--paths", os.path.join(ROOT, "src"),
    "--add-data", f"{WEB}{sep}recoveryfree/gui/web",
    "--collect-data", "webview",
    "--exclude-module", "tkinter",
]
if sys.platform == "win32":
    args += ["--onefile", "--windowed", "--uac-admin", "--icon", os.path.join(ROOT, "assets", "icon.ico"),
             "--hidden-import", "webview.platforms.winforms", "--hidden-import", "webview.platforms.edgechromium",
             "--exclude-module", "PySide6"]
elif sys.platform == "darwin":
    args += ["--windowed", "--icon", os.path.join(ROOT, "assets", "icon.icns"),
             "--osx-bundle-identifier", "io.github.recoveryfree",
             "--hidden-import", "webview.platforms.cocoa", "--exclude-module", "PySide6"]
else:
    args += ["--onefile", "--hidden-import", "webview.platforms.qt",
             "--exclude-module", "PySide6.Qt3DCore", "--exclude-module", "PySide6.QtMultimedia",
             "--exclude-module", "PySide6.QtCharts", "--exclude-module", "PySide6.QtDataVisualization"]
PyInstaller.__main__.run(args)
