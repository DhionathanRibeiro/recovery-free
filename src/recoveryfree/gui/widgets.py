"""Componentes visuais reutilizáveis."""
from __future__ import annotations

from PySide6.QtCore import QSize, Qt, Signal
from PySide6.QtWidgets import (QFrame, QHBoxLayout, QLabel, QPushButton, QSizePolicy, QVBoxLayout,
                               QWidget)

from . import theme


def label(text: str, obj: str | None = None, wrap: bool = False) -> QLabel:
    lb = QLabel(text)
    if obj:
        lb.setObjectName(obj)
    if wrap:
        lb.setWordWrap(True)
    lb.setTextFormat(Qt.RichText)
    lb.setOpenExternalLinks(True)
    return lb


def button(text: str, icon: str | None = None, primary: bool = False, obj: str | None = None) -> QPushButton:
    b = QPushButton(text)
    if primary:
        b.setObjectName("Primary")
    elif obj:
        b.setObjectName(obj)
    if icon:
        b.setIcon(theme.svg_icon(icon, "#FFFFFF" if primary else theme.TEXT, 18))
        b.setIconSize(QSize(18, 18))
    b.setCursor(Qt.PointingHandCursor)
    return b


def card(obj: str = "Card") -> tuple[QFrame, QVBoxLayout]:
    f = QFrame()
    f.setObjectName(obj)
    lay = QVBoxLayout(f)
    lay.setContentsMargins(18, 16, 18, 16)
    lay.setSpacing(8)
    return f, lay


def page_header(title: str, subtitle: str) -> QWidget:
    w = QWidget()
    lay = QVBoxLayout(w)
    lay.setContentsMargins(0, 0, 0, 0)
    lay.setSpacing(2)
    lay.addWidget(label(title, "PageTitle"))
    lay.addWidget(label(subtitle, "PageSub", wrap=True))
    return w


def notice(text: str, kind: str = "Hint") -> QLabel:
    lb = label(text, kind, wrap=True)
    return lb


def refresh_style(w: QWidget):
    w.style().unpolish(w)
    w.style().polish(w)
    w.update()


class Stepper(QWidget):
    """Indicador de etapas: ① Local — ② Verificação — ③ Resultados — ④ Salvar"""

    def __init__(self, steps: list[str]):
        super().__init__()
        lay = QHBoxLayout(self)
        lay.setContentsMargins(0, 4, 0, 4)
        lay.setSpacing(8)
        self.dots, self.labels = [], []
        for i, s in enumerate(steps):
            d = QLabel(str(i + 1))
            d.setObjectName("StepDot")
            d.setAlignment(Qt.AlignCenter)
            t = QLabel(s)
            t.setObjectName("StepLabel")
            lay.addWidget(d)
            lay.addWidget(t)
            self.dots.append(d)
            self.labels.append(t)
            if i < len(steps) - 1:
                ln = QFrame()
                ln.setObjectName("StepLine")
                ln.setSizePolicy(QSizePolicy.Expanding, QSizePolicy.Fixed)
                lay.addWidget(ln, 1)
        self.set_step(0)

    def set_step(self, idx: int):
        for i, (d, t) in enumerate(zip(self.dots, self.labels)):
            state = "done" if i < idx else "active" if i == idx else ""
            d.setText("✓" if i < idx else str(i + 1))
            d.setProperty("state", state)
            t.setProperty("state", "active" if i == idx else "")
            refresh_style(d)
            refresh_style(t)


class ClickableCard(QFrame):
    clicked = Signal()

    def __init__(self, obj="ActionCard"):
        super().__init__()
        self.setObjectName(obj)
        self.setCursor(Qt.PointingHandCursor)

    def mouseReleaseEvent(self, e):
        if e.button() == Qt.LeftButton:
            self.clicked.emit()
        super().mouseReleaseEvent(e)


class DeviceCard(ClickableCard):
    def __init__(self, dev, subtitle: str):
        super().__init__("DeviceCard")
        self.dev = dev
        self.setMinimumSize(250, 96)
        self.setSizePolicy(QSizePolicy.Expanding, QSizePolicy.Fixed)
        lay = QHBoxLayout(self)
        lay.setContentsMargins(14, 12, 14, 12)
        ic = QLabel()
        ic.setPixmap(theme.svg_icon(dev.icon, theme.ACCENT, 34).pixmap(34, 34))
        lay.addWidget(ic, 0, Qt.AlignTop)
        col = QVBoxLayout()
        col.setSpacing(2)
        name = QLabel(dev.name)
        name.setObjectName("CardTitle")
        name.setWordWrap(True)
        col.addWidget(name)
        sub = QLabel(subtitle)
        sub.setObjectName("Muted")
        sub.setWordWrap(True)
        col.addWidget(sub)
        lay.addLayout(col, 1)
        self.set_selected(False)

    def set_selected(self, on: bool):
        self.setProperty("selected", "true" if on else "false")
        refresh_style(self)
