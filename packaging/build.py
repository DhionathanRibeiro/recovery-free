"""Gera o executável com PyInstaller.

    python packaging/build.py

Windows: dist/RecoveryFree.exe (pede permissão de Administrador ao abrir)
macOS:   dist/RecoveryFree.app
Linux:   dist/RecoveryFree
"""
import os
import sys

import PyInstaller.__main__

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sep = ";" if os.name == "nt" else ":"
args = [
    os.path.join(ROOT, "packaging", "run.py"),
    "--name", "RecoveryFree",
    "--noconfirm",
    "--clean",
    "--paths", os.path.join(ROOT, "src"),
    "--exclude-module", "tkinter",
    "--exclude-module", "PySide6.QtWebEngineCore",
    "--exclude-module", "PySide6.QtQuick",
    "--exclude-module", "PySide6.Qt3DCore",
    "--exclude-module", "PySide6.QtMultimedia",
]
if sys.platform == "win32":
    args += ["--onefile", "--windowed", "--uac-admin", "--icon", os.path.join(ROOT, "assets", "icon.ico")]
elif sys.platform == "darwin":
    args += ["--windowed", "--icon", os.path.join(ROOT, "assets", "icon.icns"),
             "--osx-bundle-identifier", "io.github.recoveryfree"]
else:
    args += ["--onefile"]
PyInstaller.__main__.run(args)
