"""Tela "Reparar arquivos": diagnostica e conserta arquivos corrompidos."""
from __future__ import annotations

import os

from PySide6.QtCore import Qt, QUrl
from PySide6.QtGui import QColor, QDesktopServices
from PySide6.QtWidgets import (QAbstractItemView, QFileDialog, QHBoxLayout, QHeaderView, QLineEdit,
                               QMessageBox, QProgressBar, QSplitter, QTableWidget, QTableWidgetItem,
                               QTextBrowser, QVBoxLayout, QWidget)

from .. import repair
from ..core.models import human_size
from . import theme
from .widgets import button, label, notice, page_header
from .workers import Task

ST_PENDING = "Aguardando"


class RepairPage(QWidget):
    COLS = ["Arquivo", "Tipo", "Tamanho", "Diagnóstico", "Referência", "Resultado"]

    def __init__(self, main):
        super().__init__()
        self.main = main
        self.items: list[dict] = []
        self.setAcceptDrops(True)
        lay = QVBoxLayout(self)
        lay.setContentsMargins(28, 22, 28, 22)
        lay.setSpacing(12)
        lay.addWidget(page_header("Reparar arquivos corrompidos",
                                  "Fotos que não abrem, vídeos interrompidos, documentos do Word/Excel e PDFs "
                                  "danificados. O arquivo original nunca é alterado."))
        lay.addWidget(notice(
            "<b>Como funciona — passo a passo:</b> "
            "<b>1.</b> Adicione os arquivos (ou arraste-os para esta janela). "
            "<b>2.</b> O programa faz o <b>diagnóstico</b> e mostra o que está errado em cada um. "
            "<b>3.</b> Para fotos com cabeçalho destruído e vídeos interrompidos (câmera desligou durante a "
            "gravação), escolha um <b>arquivo de referência</b>: uma foto/vídeo que funciona, feito pelo "
            "MESMO aparelho e com as mesmas configurações. "
            "<b>4.</b> Clique em <b>Reparar</b>. Uma cópia consertada é salva com o final “_reparado”."))
        bar = QHBoxLayout()
        b = button("Adicionar arquivos…", "plus")
        b.clicked.connect(self.add_files)
        bar.addWidget(b)
        b = button("Adicionar pasta…", "folder")
        b.clicked.connect(self.add_folder)
        bar.addWidget(b)
        b = button("Definir referência para selecionados…", "file")
        b.clicked.connect(self.set_reference)
        bar.addWidget(b)
        b = button("Remover selecionados")
        b.clicked.connect(self.remove_selected)
        bar.addWidget(b)
        bar.addStretch()
        lay.addLayout(bar)

        split = QSplitter(Qt.Vertical)
        self.table = QTableWidget(0, len(self.COLS))
        self.table.setHorizontalHeaderLabels(self.COLS)
        self.table.verticalHeader().hide()
        self.table.setShowGrid(False)
        self.table.setEditTriggers(QAbstractItemView.NoEditTriggers)
        self.table.setSelectionBehavior(QAbstractItemView.SelectRows)
        hh = self.table.horizontalHeader()
        hh.setSectionResizeMode(0, QHeaderView.Stretch)
        for c in range(1, len(self.COLS)):
            hh.setSectionResizeMode(c, QHeaderView.ResizeToContents)
        self.table.itemSelectionChanged.connect(self.show_details)
        split.addWidget(self.table)
        self.details = QTextBrowser()
        self.details.setOpenExternalLinks(True)
        self.details.setHtml(self._empty_html())
        split.addWidget(self.details)
        split.setSizes([360, 200])
        lay.addWidget(split, 1)

        out = QHBoxLayout()
        out.addWidget(label("Salvar arquivos reparados em:"))
        self.out_dir = QLineEdit()
        self.out_dir.setPlaceholderText("Mesma pasta de cada arquivo")
        out.addWidget(self.out_dir, 1)
        b = button("Escolher…", "folder")
        b.clicked.connect(self.pick_out)
        out.addWidget(b)
        lay.addLayout(out)
        bot = QHBoxLayout()
        self.bar = QProgressBar()
        self.bar.setRange(0, 1000)
        bot.addWidget(self.bar, 1)
        self.open_btn = button("Abrir pasta", "folder")
        self.open_btn.hide()
        self.open_btn.clicked.connect(self.open_out)
        bot.addWidget(self.open_btn)
        self.go_btn = button("Reparar", "repair", primary=True)
        self.go_btn.clicked.connect(self.run_repair)
        bot.addWidget(self.go_btn)
        lay.addLayout(bot)

    def _empty_html(self):
        exts = ", ".join(e.upper() for e in repair.SUPPORTED_EXTS)
        return (f"<p style='color:{theme.MUTED}'>Selecione um arquivo da lista para ver o diagnóstico "
                f"detalhado.</p><p style='color:{theme.MUTED}'><b>Formatos suportados:</b> {exts}.</p>")

    # ------------------------------------------------------------ arquivos
    def dragEnterEvent(self, e):
        if e.mimeData().hasUrls():
            e.acceptProposedAction()

    def dropEvent(self, e):
        paths = []
        for u in e.mimeData().urls():
            p = u.toLocalFile()
            if os.path.isdir(p):
                paths += self._walk(p)
            elif os.path.isfile(p):
                paths.append(p)
        self.add_paths(paths)

    def _walk(self, d):
        out = []
        for root, _, files in os.walk(d):
            for f in files:
                if os.path.splitext(f)[1].lower().lstrip(".") in repair.SUPPORTED_EXTS:
                    out.append(os.path.join(root, f))
        return out

    def add_files(self):
        exts = " ".join(f"*.{e}" for e in repair.SUPPORTED_EXTS)
        paths, _ = QFileDialog.getOpenFileNames(self, "Escolha os arquivos corrompidos", "",
                                                f"Arquivos suportados ({exts} {exts.upper()});;Todos (*)")
        self.add_paths(paths)

    def add_folder(self):
        d = QFileDialog.getExistingDirectory(self, "Escolha uma pasta")
        if d:
            self.add_paths(self._walk(d))

    def add_paths(self, paths):
        known = {it["path"] for it in self.items}
        for p in paths:
            if p in known:
                continue
            d = repair.diagnose(p)
            it = {"path": p, "diag": d, "ref": None, "result": None}
            self.items.append(it)
            self._add_row(it)
        self.open_btn.hide()

    def _add_row(self, it):
        r = self.table.rowCount()
        self.table.insertRow(r)
        self._fill_row(r, it)

    def _fill_row(self, r, it):
        d = it["diag"]
        try:
            size = human_size(os.path.getsize(it["path"]))
        except OSError:
            size = "?"
        if not d.supported:
            diag, color = "Tipo não suportado", theme.MUTED
        elif d.healthy:
            diag, color = "✔ Sem problemas", theme.SUCCESS
        else:
            diag, color = f"✖ {len(d.problems)} problema(s)" + (" · precisa de referência" if d.needs_reference
                                                                 and not it["ref"] else ""), theme.DANGER
        res = it["result"]
        if res is None:
            rtxt, rcol = ST_PENDING, theme.MUTED
        elif res.ok:
            rtxt, rcol = "✔ Reparado", theme.SUCCESS
        else:
            rtxt, rcol = "✖ Não foi possível", theme.DANGER
        vals = [os.path.basename(it["path"]), d.label, size, diag,
                os.path.basename(it["ref"]) if it["ref"] else "—", rtxt]
        colors = [None, None, None, color, None, rcol]
        for c, (v, col) in enumerate(zip(vals, colors)):
            item = QTableWidgetItem(v)
            if col:
                item.setForeground(QColor(col))
            if c == 0:
                item.setToolTip(it["path"])
                item.setIcon(theme.svg_icon("file", theme.MUTED, 16))
            self.table.setItem(r, c, item)

    def selected_rows(self):
        return sorted({i.row() for i in self.table.selectedIndexes()})

    def set_reference(self):
        rows = self.selected_rows()
        if not rows:
            QMessageBox.information(self, "Referência", "Selecione na lista os arquivos que usarão a referência.")
            return
        p, _ = QFileDialog.getOpenFileName(self, "Escolha o arquivo de referência (que funciona, do mesmo aparelho)")
        if p:
            for r in rows:
                self.items[r]["ref"] = p
                self._fill_row(r, self.items[r])
            self.show_details()

    def remove_selected(self):
        for r in reversed(self.selected_rows()):
            self.table.removeRow(r)
            del self.items[r]
        self.details.setHtml(self._empty_html())

    def pick_out(self):
        d = QFileDialog.getExistingDirectory(self, "Pasta para os arquivos reparados")
        if d:
            self.out_dir.setText(d)

    def open_out(self):
        d = self.out_dir.text().strip()
        if not d and self.items:
            d = os.path.dirname(self.items[0]["path"])
        QDesktopServices.openUrl(QUrl.fromLocalFile(d))

    def show_details(self):
        rows = self.selected_rows()
        if not rows:
            return
        it = self.items[rows[0]]
        d = it["diag"]
        h = [f"<h3 style='margin:0'>{os.path.basename(it['path'])}</h3>",
             f"<p style='color:{theme.MUTED}'>{d.label} · {it['path']}</p>"]
        if d.healthy:
            h.append(f"<p style='color:{theme.SUCCESS}'><b>Nenhum problema estrutural encontrado.</b> "
                     "Se mesmo assim o arquivo não abre, tente outro programa ou recupere-o novamente do "
                     "cartão com a verificação profunda.</p>")
        else:
            h.append("<p><b>Problemas encontrados:</b></p><ul>")
            h += [f"<li>{p}</li>" for p in d.problems]
            h.append("</ul>")
        if d.needs_reference and not it["ref"]:
            h.append(f"<p style='color:{theme.ACCENT_DARK}'><b>Este arquivo precisa de um arquivo de "
                     "referência</b> para ser reconstruído: selecione-o na lista e clique em “Definir referência "
                     "para selecionados…”. Use uma foto/vídeo que abre normalmente, feito pelo mesmo celular ou "
                     "câmera, com a mesma resolução e configurações.</p>")
        res = it["result"]
        if res:
            h.append("<p><b>Resultado do reparo:</b></p><ul>")
            h += [f"<li>{a}</li>" for a in res.actions]
            h.append("</ul>")
            if res.output:
                h.append(f"<p>Arquivo salvo: <a href='{QUrl.fromLocalFile(res.output).toString()}'>{res.output}</a></p>")
            for e in res.extra_outputs:
                h.append(f"<p>Extra: <a href='{QUrl.fromLocalFile(e).toString()}'>{e}</a></p>")
        self.details.setHtml("".join(h))

    # ------------------------------------------------------------ reparo
    def run_repair(self):
        todo = [i for i, it in enumerate(self.items) if it["diag"].supported]
        if not todo:
            QMessageBox.information(self, "Reparar", "Adicione arquivos suportados para reparar.")
            return
        out_dir = self.out_dir.text().strip() or None
        items = self.items

        def job(task):
            results = {}
            for n, i in enumerate(todo):
                if task.cancel_event.is_set():
                    break
                it = items[i]
                task.progress.emit(n / len(todo), os.path.basename(it["path"]))
                results[i] = repair.repair(it["path"], out_dir, it["ref"],
                                           progress=lambda f: task.progress.emit((n + f) / len(todo), ""))
            return results

        self.go_btn.setEnabled(False)
        self.task = Task(job)
        self.task.progress.connect(lambda f, t: self.bar.setValue(int(f * 1000)))
        self.task.done.connect(self.on_done)
        self.task.failed.connect(lambda m: (QMessageBox.critical(self, "Erro", m), self.go_btn.setEnabled(True)))
        self.task.start()

    def on_done(self, results):
        self.bar.setValue(1000)
        ok = 0
        for i, r in results.items():
            self.items[i]["result"] = r
            self._fill_row(i, self.items[i])
            ok += r.ok
        self.go_btn.setEnabled(True)
        self.open_btn.show()
        self.show_details()
        QMessageBox.information(self, "Reparo concluído",
                                f"{ok} de {len(results)} arquivo(s) reparado(s).\nSelecione um arquivo na lista "
                                "para ver os detalhes do que foi feito.")
