"""Identidade visual: paleta "raposa-do-deserto" (fennec) — laranja vivo,
areia e grafite — e ícones em SVG desenhados para o projeto."""
from __future__ import annotations

from PySide6.QtCore import QByteArray, QSize, Qt
from PySide6.QtGui import QIcon, QPainter, QPixmap
from PySide6.QtSvg import QSvgRenderer

ACCENT = "#FF7A1A"
ACCENT_DARK = "#E2620A"
ACCENT_SOFT = "#FFF1E6"
SIDEBAR = "#16181F"
SIDEBAR_TEXT = "#AEB4C2"
BG = "#F7F5F2"
CARD = "#FFFFFF"
BORDER = "#E9E4DD"
TEXT = "#1D2030"
MUTED = "#6B7083"
SUCCESS = "#1FA971"
WARNING = "#E0A100"
DANGER = "#E5484D"

LOGO_SVG = """
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#FF9A3D"/><stop offset="1" stop-color="#F0600A"/></linearGradient></defs>
  <path d="M6 4 L26 26 L38 26 L58 4 L54 36 C52 50 42 60 32 60 C22 60 12 50 10 36 Z" fill="url(#g)"/>
  <path d="M12 12 L23 25 L16 30 Z M52 12 L41 25 L48 30 Z" fill="#FFD9B8"/>
  <path d="M18 38 C22 46 28 50 32 50 C36 50 42 46 46 38 C40 42 36 43 32 43 C28 43 24 42 18 38 Z" fill="#FFF4EA"/>
  <circle cx="23" cy="34" r="3" fill="#16181F"/><circle cx="41" cy="34" r="3" fill="#16181F"/>
  <path d="M29 48 L35 48 L32 52 Z" fill="#16181F"/>
</svg>"""

_ICONS = {
    "home": '<path d="M3 11 L12 3 L21 11 V21 H14 V15 H10 V21 H3 Z"/>',
    "recover": '<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M3 3 V8 H8"/><path d="M12 8 V12 L15 14"/>',
    "repair": '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
    "disk": '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 14 H21"/><circle cx="17" cy="17" r="1"/>',
    "help": '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.7v.5"/><circle cx="12" cy="17" r=".6"/>',
    "info": '<circle cx="12" cy="12" r="9"/><path d="M12 11 V17"/><circle cx="12" cy="7.5" r=".6"/>',
    "sd": '<path d="M7 3 H15 L19 7 V21 H7 Z"/><path d="M10 3 V7 M13 3 V7 M16 4 V7"/>',
    "hdd": '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="16.5" cy="12" r="1.2"/><path d="M6 12 H11"/>',
    "volume": '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 15 H16"/><circle cx="15.5" cy="9" r="1"/>',
    "image": '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="M21 16 L15 11 L6 19"/>',
    "folder": '<path d="M3 6 H10 L12 8 H21 V19 H3 Z"/>',
    "search": '<circle cx="11" cy="11" r="6"/><path d="M20 20 L15.5 15.5"/>',
    "stop": '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    "check": '<path d="M5 12 L10 17 L19 7"/>',
    "refresh": '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4 V11 H13"/>',
    "file": '<path d="M6 3 H14 L19 8 V21 H6 Z"/><path d="M14 3 V8 H19"/>',
    "video": '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10 L21 7 V17 L16 14"/>',
    "audio": '<path d="M9 18 V6 L20 4 V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    "doc": '<path d="M6 3 H14 L19 8 V21 H6 Z"/><path d="M9 12 H16 M9 16 H16"/>',
    "archive": '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 4 V12 M10 6 H12 M12 8 H14 M10 10 H12"/>',
    "raw": '<circle cx="12" cy="13" r="4"/><path d="M4 8 H8 L10 5 H14 L16 8 H20 V19 H4 Z"/>',
    "shield": '<path d="M12 3 L20 6 V12 C20 16.5 16.5 20 12 21 C7.5 20 4 16.5 4 12 V6 Z"/><path d="M8.5 12 L11 14.5 L15.5 10"/>',
    "plus": '<path d="M12 5 V19 M5 12 H19"/>',
    "github": '<path d="M9 19c-4 1.5-4-2-6-2.5M15 21v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12 12 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>',
}


def svg_icon(name: str, color: str = TEXT, size: int = 24) -> QIcon:
    body = _ICONS.get(name, _ICONS["file"])
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="{color}" '
           f'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">{body}</svg>')
    return QIcon(svg_pixmap(svg, size))


def svg_pixmap(svg: str, size: int) -> QPixmap:
    r = QSvgRenderer(QByteArray(svg.encode()))
    pm = QPixmap(QSize(size * 2, size * 2))
    pm.fill(Qt.transparent)
    p = QPainter(pm)
    r.render(p)
    p.end()
    pm.setDevicePixelRatio(2)
    return pm


def logo_pixmap(size: int = 40) -> QPixmap:
    return svg_pixmap(LOGO_SVG, size)


CATEGORY_ICON = {"image": "image", "raw": "raw", "video": "video", "audio": "audio",
                 "document": "doc", "archive": "archive", "other": "file"}

STYLE = f"""
* {{ font-family: "Segoe UI", "Inter", "Helvetica Neue", Arial, sans-serif; font-size: 10pt; color: {TEXT}; }}
QMainWindow, #Main {{ background: {BG}; }}
#Sidebar {{ background: {SIDEBAR}; }}
#Sidebar QLabel {{ color: #FFFFFF; }}
#Brand {{ font-size: 14pt; font-weight: 700; color: #FFFFFF; }}
#BrandSub {{ color: {SIDEBAR_TEXT}; font-size: 8.5pt; }}
#NavButton {{ background: transparent; color: {SIDEBAR_TEXT}; border: none; text-align: left;
              padding: 11px 16px; border-radius: 10px; font-size: 10.5pt; }}
#NavButton:hover {{ background: #232632; color: #FFFFFF; }}
#NavButton:checked {{ background: #2A1E14; color: {ACCENT}; font-weight: 600; }}
#SideFoot {{ color: #6E7486; font-size: 8.5pt; }}
#PageTitle {{ font-size: 19pt; font-weight: 700; }}
#PageSub {{ color: {MUTED}; font-size: 10.5pt; }}
#Card, QFrame#Card {{ background: {CARD}; border: 1px solid {BORDER}; border-radius: 14px; }}
#ActionCard {{ background: {CARD}; border: 1px solid {BORDER}; border-radius: 16px; }}
#ActionCard:hover {{ border: 1.5px solid {ACCENT}; background: #FFFDFB; }}
#CardTitle {{ font-size: 12pt; font-weight: 650; }}
#Muted {{ color: {MUTED}; }}
#Hint {{ background: {ACCENT_SOFT}; border: 1px solid #FFD8B8; border-radius: 12px; padding: 10px 14px; color: #6A3A12; }}
#Warn {{ background: #FFF6DB; border: 1px solid #F5DB8B; border-radius: 12px; padding: 10px 14px; color: #6B5100; }}
#Danger {{ background: #FDECEC; border: 1px solid #F5BDBE; border-radius: 12px; padding: 10px 14px; color: #8A1F23; }}
#Ok {{ background: #E6F6EF; border: 1px solid #B5E3CD; border-radius: 12px; padding: 10px 14px; color: #0F5C3D; }}
QPushButton {{ background: {CARD}; border: 1px solid {BORDER}; border-radius: 10px; padding: 8px 16px; }}
QPushButton:hover {{ border-color: {ACCENT}; }}
QPushButton:disabled {{ color: #A9ADB8; background: #F1EFEC; }}
QPushButton#Primary {{ background: {ACCENT}; color: white; border: none; font-weight: 600; padding: 10px 22px; }}
QPushButton#Primary:hover {{ background: {ACCENT_DARK}; }}
QPushButton#Primary:disabled {{ background: #F5C7A3; color: white; }}
QPushButton#DangerBtn {{ color: {DANGER}; border-color: #F2C2C3; }}
QLineEdit, QComboBox {{ background: white; border: 1px solid {BORDER}; border-radius: 9px; padding: 7px 10px; }}
QLineEdit:focus, QComboBox:focus {{ border-color: {ACCENT}; }}
QCheckBox::indicator {{ width: 17px; height: 17px; border-radius: 5px; border: 1.5px solid #C9C3BA; background: white; }}
QCheckBox::indicator:checked, QTableView::indicator:checked {{ background: {ACCENT}; border-color: {ACCENT}; image: url(@CHECK@); }}
QTableView::indicator {{ width: 16px; height: 16px; border-radius: 4px; border: 1.5px solid #C9C3BA; background: white; }}
QProgressBar {{ background: #EEE9E3; border: none; border-radius: 7px; height: 14px; text-align: center; color: transparent; }}
QProgressBar::chunk {{ background: {ACCENT}; border-radius: 7px; }}
QTableView, QTreeView, QListWidget, QTextBrowser, QPlainTextEdit {{
    background: white; border: 1px solid {BORDER}; border-radius: 12px; gridline-color: #F1ECE6;
    selection-background-color: {ACCENT_SOFT}; selection-color: {TEXT}; }}
QHeaderView::section {{ background: #FBFAF8; border: none; border-bottom: 1px solid {BORDER}; padding: 7px 8px;
    font-weight: 600; color: {MUTED}; }}
QTabBar::tab {{ padding: 8px 16px; border: none; color: {MUTED}; }}
QTabBar::tab:selected {{ color: {ACCENT}; border-bottom: 2px solid {ACCENT}; font-weight: 600; }}
QScrollBar:vertical {{ background: transparent; width: 10px; margin: 2px; }}
QScrollBar::handle:vertical {{ background: #D9D3CB; border-radius: 4px; min-height: 30px; }}
QScrollBar::add-line, QScrollBar::sub-line {{ height: 0; }}
#StepDot {{ border-radius: 14px; min-width: 28px; max-width: 28px; min-height: 28px; max-height: 28px;
            background: #ECE7E1; color: {MUTED}; font-weight: 700; qproperty-alignment: AlignCenter; }}
#StepDot[state="active"] {{ background: {ACCENT}; color: white; }}
#StepDot[state="done"] {{ background: {SUCCESS}; color: white; }}
#StepLabel {{ color: {MUTED}; }}
#StepLabel[state="active"] {{ color: {TEXT}; font-weight: 650; }}
#StepLine {{ background: #E3DDD5; min-height: 2px; max-height: 2px; }}
#DeviceCard {{ background: white; border: 1.5px solid {BORDER}; border-radius: 14px; }}
#DeviceCard:hover {{ border-color: #FFB27A; }}
#DeviceCard[selected="true"] {{ border: 2px solid {ACCENT}; background: #FFFAF5; }}
#Big {{ font-size: 26pt; font-weight: 700; }}
#Drop {{ background: #FFFCF9; border: 2px dashed #F3C29A; border-radius: 16px; }}
"""


def build_style() -> str:
    """Gera o estilo final (grava o ícone de "check" num arquivo temporário,
    pois o Qt Style Sheets só aceita imagens por caminho)."""
    import os
    import tempfile
    path = os.path.join(tempfile.gettempdir(), "recoveryfree_check.svg")
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="white" '
           'stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5 L10 17 L19 7"/></svg>')
    try:
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(svg)
    except OSError:
        return STYLE.replace("image: url(@CHECK@);", "")
    return STYLE.replace("@CHECK@", path.replace("\\", "/"))
