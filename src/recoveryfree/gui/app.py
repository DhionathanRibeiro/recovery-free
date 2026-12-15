"""Janela principal do Recovery Free."""
from __future__ import annotations

import os
import sys

from PySide6.QtCore import QSize, Qt
from PySide6.QtGui import QIcon
from PySide6.QtWidgets import (QApplication, QButtonGroup, QGridLayout, QHBoxLayout, QLabel, QMainWindow,
                               QPushButton, QStackedWidget, QTextBrowser, QVBoxLayout, QWidget)

from .. import __version__
from ..core import devices as devmod
from . import theme
from .image_page import ImagePage
from .recover_page import RecoverPage
from .repair_page import RepairPage
from .widgets import ClickableCard, label, notice, page_header

REPO_URL = "https://github.com/DhionathanRibeiro/recovery-free"


class HomePage(QWidget):
    def __init__(self, main):
        super().__init__()
        lay = QVBoxLayout(self)
        lay.setContentsMargins(28, 22, 28, 22)
        lay.setSpacing(16)
        lay.addWidget(page_header("Olá! Vamos trazer seus arquivos de volta.",
                                  "Recovery Free é um programa gratuito e de código aberto para recuperar e "
                                  "reparar arquivos — sem licença, sem limite de tamanho, sem pegadinha."))
        grid = QGridLayout()
        grid.setSpacing(16)
        cards = [
            ("recover", "Recuperar arquivos",
             "Apagou sem querer? Formatou o cartão? O cartão SD virou “RAW” ou pede para formatar? "
             "Encontre fotos, vídeos e documentos perdidos.", 1),
            ("repair", "Reparar arquivos corrompidos",
             "A foto não abre, o vídeo parou na metade, o Word diz que o arquivo está danificado? "
             "Conserte o arquivo aqui.", 2),
            ("disk", "Criar imagem do disco",
             "Cartão ou HD falhando? Faça uma cópia completa antes de tudo e recupere a partir dela "
             "com segurança.", 3),
        ]
        for i, (icon, title, text, page) in enumerate(cards):
            c = ClickableCard()
            c.setMinimumHeight(180)
            cl = QVBoxLayout(c)
            cl.setContentsMargins(22, 20, 22, 20)
            ic = QLabel()
            ic.setPixmap(theme.svg_icon(icon, theme.ACCENT, 40).pixmap(40, 40))
            cl.addWidget(ic)
            cl.addWidget(label(title, "CardTitle"))
            cl.addWidget(label(text, "Muted", wrap=True), 1)
            go = label(f"<span style='color:{theme.ACCENT}; font-weight:600'>Começar →</span>")
            cl.addWidget(go)
            c.clicked.connect(lambda p=page: main.goto(p))
            grid.addWidget(c, 0, i)
        lay.addLayout(grid)
        lay.addWidget(notice(
            "<b>Antes de começar — 3 regras de ouro:</b><br>"
            "1) <b>Pare de usar</b> o cartão/disco onde os arquivos estavam (não tire fotos novas, não copie "
            "nada para ele).<br>"
            "2) <b>Não formate</b> o cartão, mesmo que o Windows peça.<br>"
            "3) Salve os arquivos recuperados em <b>outro disco</b> (ex.: o HD do computador)."))
        tips = QHBoxLayout()
        for title, text in [
            ("Suporta", "Cartões SD/microSD, pendrives, HDs, SSDs, HDs externos e imagens de disco (.img/.dd)."),
            ("Sistemas de arquivos", "FAT12/16/32, exFAT e NTFS — e qualquer outro pela verificação profunda."),
            ("Mais de 40 formatos", "JPG, PNG, HEIC, RAW (CR2, CR3, NEF, ARW, DNG…), MP4, MOV, AVI, MKV, MTS, "
                                    "MP3, WAV, PDF, DOCX, XLSX, PPTX, ZIP, RAR, 7z e outros."),
        ]:
            c = QWidget()
            c.setObjectName("Card")
            c.setAttribute(Qt.WA_StyledBackground, True)
            cl = QVBoxLayout(c)
            cl.setContentsMargins(16, 14, 16, 14)
            cl.addWidget(label(f"<b>{title}</b>"))
            cl.addWidget(label(text, "Muted", wrap=True))
            tips.addWidget(c)
        lay.addLayout(tips)
        lay.addStretch()


HELP_HTML = f"""
<style> h2 {{ color:{theme.ACCENT_DARK}; }} li {{ margin-bottom:4px; }} </style>
<h2>Guia passo a passo</h2>
<h3>A) Recuperar arquivos apagados ou perdidos</h3>
<ol>
<li><b>Conecte</b> o cartão SD (com um leitor de cartão), pendrive ou HD ao computador.</li>
<li>Abra o Recovery Free <b>como Administrador</b> (Windows: botão direito → “Executar como administrador”;
Linux/macOS: <code>sudo recoveryfree</code>).</li>
<li>Clique em <b>Recuperar arquivos</b>, escolha o dispositivo e clique em <b>Iniciar verificação</b>.</li>
<li>Aguarde. A <b>verificação rápida</b> leva segundos; a <b>profunda</b> pode levar de minutos a horas,
dependendo do tamanho e da velocidade do cartão. Você pode parar quando quiser.</li>
<li>Nos <b>resultados</b>, use a árvore à esquerda (Apagados, Por tipo, Pastas) e a prévia à direita. Marque os
arquivos que deseja.</li>
<li>Clique em <b>Recuperar selecionados</b>, escolha uma pasta em <b>outro disco</b> e clique em <b>Salvar</b>.</li>
</ol>
<h3>B) Consertar arquivos que não abrem</h3>
<ol>
<li>Clique em <b>Reparar arquivos</b> e adicione os arquivos (ou arraste-os para a janela).</li>
<li>Veja o diagnóstico de cada arquivo.</li>
<li>Se pedir <b>referência</b>, escolha um arquivo bom do mesmo aparelho (ex.: outro vídeo gravado pelo mesmo
celular na mesma resolução).</li>
<li>Clique em <b>Reparar</b>. O resultado é salvo como <i>nome_reparado.ext</i>, sem tocar no original.</li>
</ol>
<h3>C) Cartão ou HD com defeito físico</h3>
<p>Use <b>Criar imagem do disco</b> primeiro. Depois recupere a partir do arquivo .img
(<i>Recuperar arquivos → Abrir arquivo de imagem</i>). Assim o dispositivo é lido uma única vez.</p>

<h2>O que cada coisa faz</h2>
<ul>
<li><b>Verificação rápida</b>: lê a tabela do sistema de arquivos (FAT32, exFAT, NTFS). Encontra arquivos
existentes e apagados com o <b>nome e a pasta originais</b>.</li>
<li><b>Verificação profunda</b>: lê o dispositivo inteiro procurando a “assinatura” de cada tipo de arquivo
(todo JPEG começa com os mesmos bytes, todo MP4 tem “ftyp”…). Funciona mesmo depois de formatar, mas os nomes
originais se perdem (os arquivos ficam como JPG_000001.jpg).</li>
<li><b>Chance</b>: <span style='color:{theme.SUCCESS}'>boa</span> = área do arquivo intacta;
<span style='color:{theme.WARNING}'>média</span> = parte pode ter sido reutilizada ou o fim do arquivo é
incerto; <span style='color:{theme.DANGER}'>baixa</span> = provavelmente sobrescrito.</li>
<li><b>Setores ilegíveis</b>: partes do cartão que não puderam ser lidas (defeito físico). Elas viram zeros.</li>
</ul>

<h2>O que o reparo consegue consertar</h2>
<ul>
<li><b>Fotos JPEG</b>: lixo no início/fim, cabeçalho corrompido, foto cortada (abre com a parte final cinza),
cabeçalho destruído (com foto de referência), extração de miniaturas embutidas.</li>
<li><b>PNG</b>: assinatura e CRC danificados, imagem cortada (reconstrói as linhas válidas). <b>GIF</b> cortado.</li>
<li><b>Vídeos MP4/MOV</b>: lixo no início, bloco de dados com tamanho errado e <b>gravação interrompida</b>
(índice “moov” ausente — reconstruído com um vídeo de referência; H.264 e H.265).</li>
<li><b>Word/Excel/PowerPoint (DOCX/XLSX/PPTX), LibreOffice e ZIP</b>: reconstrói o pacote com tudo que está
íntegro e fecha textos cortados; salva também o texto do documento em .txt.</li>
<li><b>PDF</b>: reconstrói o índice (xref), remove lixo e objetos incompletos.</li>
</ul>

<h2>Perguntas frequentes</h2>
<p><b>O programa pode estragar meu cartão?</b> Não. O dispositivo de origem é aberto somente para leitura.</p>
<p><b>Por que alguns arquivos recuperados não abrem?</b> Se a área foi sobrescrita por arquivos novos, os dados
não existem mais. Arquivos <b>fragmentados</b> (comuns em HDs cheios) também podem sair incompletos na
verificação profunda. Tente o <b>Reparar arquivos</b>.</p>
<p><b>Funciona em SSD?</b> SSDs com TRIM apagam fisicamente os dados pouco depois da exclusão — a recuperação
costuma ser impossível. Cartões SD e pendrives normalmente não fazem isso.</p>
<p><b>É gratuito mesmo?</b> Sim, para sempre. Código aberto sob licença GPL-3.0.</p>
"""


class TextPage(QWidget):
    def __init__(self, title, sub, html):
        super().__init__()
        lay = QVBoxLayout(self)
        lay.setContentsMargins(28, 22, 28, 22)
        lay.setSpacing(12)
        lay.addWidget(page_header(title, sub))
        tb = QTextBrowser()
        tb.setOpenExternalLinks(True)
        tb.setHtml(html)
        tb.document().setDocumentMargin(18)
        lay.addWidget(tb, 1)


def about_html():
    return f"""
<h2 style='color:{theme.ACCENT_DARK}'>Recovery Free {__version__}</h2>
<p>Software <b>livre, gratuito e de código aberto</b> para recuperação e reparo de arquivos — criado para que
ninguém precise pagar centenas de reais para ter suas memórias de volta.</p>
<p><b>Licença:</b> GNU GPL v3.0 — você pode usar, estudar, modificar e distribuir.</p>
<p><b>Código-fonte, downloads e atualizações:</b> <a href='{REPO_URL}'>{REPO_URL}</a></p>
<p><b>Encontrou um problema ou tem uma ideia?</b> Abra uma <i>issue</i> no GitHub.</p>
<p style='color:{theme.MUTED}'>Privacidade: o programa funciona 100% offline. Nenhum dado é enviado para
lugar nenhum.</p>
"""


class MainWindow(QMainWindow):
    def __init__(self):
        super().__init__()
        self.setWindowTitle(f"Recovery Free {__version__} — Recuperação de arquivos gratuita")
        self.setWindowIcon(QIcon(theme.logo_pixmap(64)))
        self.resize(1280, 820)
        self.setMinimumSize(1060, 680)
        root = QWidget()
        root.setObjectName("Main")
        self.setCentralWidget(root)
        h = QHBoxLayout(root)
        h.setContentsMargins(0, 0, 0, 0)
        h.setSpacing(0)

        side = QWidget()
        side.setObjectName("Sidebar")
        side.setAttribute(Qt.WA_StyledBackground, True)
        side.setFixedWidth(240)
        sl = QVBoxLayout(side)
        sl.setContentsMargins(14, 20, 14, 16)
        sl.setSpacing(4)
        brand = QHBoxLayout()
        lg = QLabel()
        lg.setPixmap(theme.logo_pixmap(42))
        brand.addWidget(lg)
        bt = QVBoxLayout()
        bt.setSpacing(0)
        t = QLabel("Recovery Free")
        t.setObjectName("Brand")
        bt.addWidget(t)
        s = QLabel("Recuperação gratuita")
        s.setObjectName("BrandSub")
        bt.addWidget(s)
        brand.addLayout(bt)
        brand.addStretch()
        sl.addLayout(brand)
        sl.addSpacing(22)

        self.stack = QStackedWidget()
        self.group = QButtonGroup(self)
        self.group.setExclusive(True)
        pages = [
            ("home", "Início", HomePage(self)),
            ("recover", "Recuperar arquivos", RecoverPage(self)),
            ("repair", "Reparar arquivos", RepairPage(self)),
            ("disk", "Imagem de disco", ImagePage(self)),
            ("help", "Como funciona", TextPage("Como funciona", "Guia passo a passo e explicação de cada recurso.",
                                               HELP_HTML)),
            ("info", "Sobre", TextPage("Sobre", "Projeto livre e comunitário.", about_html())),
        ]
        self.nav = []
        for i, (icon, text, page) in enumerate(pages):
            b = QPushButton(f"  {text}")
            b.setObjectName("NavButton")
            b.setCheckable(True)
            b.setCursor(Qt.PointingHandCursor)
            b.setIcon(theme.svg_icon(icon, theme.SIDEBAR_TEXT, 20))
            b.setIconSize(QSize(20, 20))
            b.clicked.connect(lambda _=False, i=i: self.goto(i))
            self.group.addButton(b, i)
            self.nav.append((b, icon))
            sl.addWidget(b)
            self.stack.addWidget(page)
            if i == 3:
                sl.addSpacing(14)
        sl.addStretch()
        admin = "Administrador ✓" if devmod.is_admin() else "Sem privilégios de administrador"
        foot = QLabel(f"Versão {__version__}<br>{admin}<br>Código aberto · GPL-3.0")
        foot.setObjectName("SideFoot")
        sl.addWidget(foot)
        h.addWidget(side)
        h.addWidget(self.stack, 1)
        self.goto(0)

    def goto(self, i: int):
        self.stack.setCurrentIndex(i)
        for k, (b, icon) in enumerate(self.nav):
            b.setChecked(k == i)
            b.setIcon(theme.svg_icon(icon, theme.ACCENT if k == i else theme.SIDEBAR_TEXT, 20))

    def restart_as_admin(self):
        if sys.platform != "win32":
            return
        import ctypes
        if getattr(sys, "frozen", False):
            exe, params = sys.executable, ""
        else:
            exe, params = sys.executable, "-m recoveryfree"
        ctypes.windll.shell32.ShellExecuteW(None, "runas", exe, params, os.getcwd(), 1)
        QApplication.quit()


def run() -> int:
    if sys.platform == "win32":
        try:
            import ctypes
            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("RecoveryFree.App")
        except Exception:
            pass
    app = QApplication.instance() or QApplication(sys.argv)
    app.setApplicationName("Recovery Free")
    app.setStyle("Fusion")
    app.setStyleSheet(theme.build_style())
    w = MainWindow()
    w.show()
    return app.exec()
