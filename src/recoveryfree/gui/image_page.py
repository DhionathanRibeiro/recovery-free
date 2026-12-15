"""Tela "Imagem de disco": copia um cartão/disco com defeito para um arquivo."""
from __future__ import annotations

import os

from PySide6.QtWidgets import (QComboBox, QFileDialog, QHBoxLayout, QLineEdit, QMessageBox, QProgressBar,
                               QVBoxLayout, QWidget)

from ..core import devices as devmod
from ..core.imaging import create_image
from ..core.models import human_size
from .widgets import button, card, label, notice, page_header
from .workers import Task


class ImagePage(QWidget):
    def __init__(self, main):
        super().__init__()
        self.main = main
        self.task = None
        lay = QVBoxLayout(self)
        lay.setContentsMargins(28, 22, 28, 22)
        lay.setSpacing(14)
        lay.addWidget(page_header("Criar imagem do disco",
                                  "Faça uma cópia completa, setor por setor, de um cartão SD ou disco que está "
                                  "falhando — e recupere os arquivos a partir da cópia, com segurança."))
        lay.addWidget(notice(
            "<b>Quando usar:</b> o cartão/disco está lento, faz barulho, desconecta sozinho ou mostra erros de "
            "leitura. Cada leitura pode piorar o defeito, então copiamos tudo <b>uma única vez</b>. Setores "
            "ilegíveis são preenchidos com zeros e anotados em um arquivo .log. "
            "<br><b>Depois:</b> vá em <b>Recuperar arquivos → Abrir arquivo de imagem</b> e escolha o arquivo "
            ".img criado. O espaço livre no destino precisa ser igual ao tamanho do dispositivo."))
        c, cl = card()
        row = QHBoxLayout()
        row.addWidget(label("<b>Origem:</b>"))
        self.src = QComboBox()
        row.addWidget(self.src, 1)
        rb = button("Atualizar", "refresh")
        rb.clicked.connect(self.load)
        row.addWidget(rb)
        cl.addLayout(row)
        row = QHBoxLayout()
        row.addWidget(label("<b>Salvar como:</b>"))
        self.dest = QLineEdit()
        self.dest.setPlaceholderText("Ex.: D:\\Backup\\cartao_sd.img")
        row.addWidget(self.dest, 1)
        b = button("Escolher…", "folder")
        b.clicked.connect(self.pick)
        row.addWidget(b)
        cl.addLayout(row)
        self.bar = QProgressBar()
        self.bar.setRange(0, 1000)
        cl.addWidget(self.bar)
        self.status = label("", "Muted", wrap=True)
        cl.addWidget(self.status)
        lay.addWidget(c)
        lay.addStretch()
        row = QHBoxLayout()
        row.addStretch()
        self.stop_btn = button("Parar", "stop", obj="DangerBtn")
        self.stop_btn.setEnabled(False)
        self.stop_btn.clicked.connect(lambda: self.task and self.task.cancel())
        row.addWidget(self.stop_btn)
        self.go_btn = button("Criar imagem", "disk", primary=True)
        self.go_btn.clicked.connect(self.start)
        row.addWidget(self.go_btn)
        lay.addLayout(row)
        self.load()

    def load(self):
        self.src.clear()
        for d in devmod.list_devices():
            self.src.addItem(f"{d.name} — {human_size(d.size)}  [{d.path}]", d)

    def pick(self):
        p, _ = QFileDialog.getSaveFileName(self, "Salvar imagem como", "cartao_sd.img", "Imagem de disco (*.img)")
        if p:
            self.dest.setText(p)

    def start(self):
        d = self.src.currentData()
        dest = self.dest.text().strip()
        if not d or not dest:
            QMessageBox.information(self, "Imagem de disco", "Escolha a origem e onde salvar a imagem.")
            return
        free = None
        try:
            import shutil
            free = shutil.disk_usage(os.path.dirname(os.path.abspath(dest))).free
        except OSError:
            pass
        if free is not None and d.size and free < d.size:
            QMessageBox.warning(self, "Espaço insuficiente",
                                f"O destino tem {human_size(free)} livres, mas a imagem precisa de {human_size(d.size)}.")
            return

        def job(task):
            return create_image(d.path, dest, progress=lambda f, t: task.progress.emit(f, t),
                                cancel=task.cancel_event)

        self.task = Task(job)
        self.task.progress.connect(lambda f, t: (self.bar.setValue(int(f * 1000)), self.status.setText(t)))
        self.task.done.connect(self.done)
        self.task.failed.connect(self.failed)
        self.go_btn.setEnabled(False)
        self.stop_btn.setEnabled(True)
        self.task.start()

    def failed(self, m):
        self.go_btn.setEnabled(True)
        self.stop_btn.setEnabled(False)
        QMessageBox.critical(self, "Erro", m)

    def done(self, r):
        self.go_btn.setEnabled(True)
        self.stop_btn.setEnabled(False)
        msg = "Imagem criada com sucesso." if r["complete"] else "Cópia interrompida (imagem parcial)."
        msg += f" Setores ilegíveis: {r['bad_sectors']}."
        self.status.setText(f"<b>{msg}</b> Agora use “Recuperar arquivos → Abrir arquivo de imagem”.")
