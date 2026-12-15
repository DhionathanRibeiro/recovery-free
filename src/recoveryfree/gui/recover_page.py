"""Assistente de recuperação em 4 etapas:
1. Escolher o local  2. Verificação  3. Resultados  4. Salvar"""
from __future__ import annotations

import datetime
import os
import sys
import time

from PySide6.QtCore import QAbstractTableModel, QModelIndex, QSortFilterProxyModel, Qt, QTimer, QUrl
from PySide6.QtGui import QDesktopServices, QImage, QPixmap
from PySide6.QtWidgets import (QAbstractItemView, QCheckBox, QComboBox, QFileDialog, QGridLayout,
                               QHBoxLayout, QHeaderView, QLabel, QLineEdit, QMessageBox, QProgressBar,
                               QScrollArea, QSplitter, QStackedWidget, QTableView, QTreeWidget,
                               QTreeWidgetItem, QVBoxLayout, QWidget)

from ..core import devices as devmod
from ..core.models import CATEGORIES, CARVED, DELETED, EXISTING, STATUS_LABEL, human_size
from ..core.reader import SafeReader
from ..core.recover import recover_files
from ..core.scanner import Scanner, same_device_warning
from . import theme
from .widgets import DeviceCard, Stepper, button, card, label, notice, page_header
from .workers import Task

CHANCE_COLOR = {"boa": theme.SUCCESS, "média": theme.WARNING, "baixa": theme.DANGER}


# ============================================================ modelo de tabela
class FilesModel(QAbstractTableModel):
    HEAD = ["Nome", "Tamanho", "Modificado", "Situação", "Chance", "Pasta"]

    def __init__(self):
        super().__init__()
        self.files = []
        self.checked: set[int] = set()

    def reset(self, files=None):
        self.beginResetModel()
        self.files = list(files or [])
        self.checked = set()
        self.endResetModel()

    def append(self, items):
        if not items:
            return
        n = len(self.files)
        self.beginInsertRows(QModelIndex(), n, n + len(items) - 1)
        self.files.extend(items)
        self.endInsertRows()

    def rowCount(self, parent=QModelIndex()):
        return 0 if parent.isValid() else len(self.files)

    def columnCount(self, parent=QModelIndex()):
        return len(self.HEAD)

    def headerData(self, s, o, role=Qt.DisplayRole):
        if o == Qt.Horizontal and role == Qt.DisplayRole:
            return self.HEAD[s]
        return None

    def flags(self, idx):
        f = Qt.ItemIsEnabled | Qt.ItemIsSelectable
        if idx.column() == 0:
            f |= Qt.ItemIsUserCheckable
        return f

    def data(self, idx, role=Qt.DisplayRole):
        f = self.files[idx.row()]
        c = idx.column()
        if role == Qt.DisplayRole:
            if c == 0:
                return f.name
            if c == 1:
                return human_size(f.size)
            if c == 2:
                return datetime.datetime.fromtimestamp(f.mtime).strftime("%d/%m/%Y %H:%M") if f.mtime else "—"
            if c == 3:
                return STATUS_LABEL.get(f.status, f.status)
            if c == 4:
                return f.chance.capitalize()
            if c == 5:
                return f.path or "/"
        if role == Qt.CheckStateRole and c == 0:
            return Qt.Checked if idx.row() in self.checked else Qt.Unchecked
        if role == Qt.DecorationRole and c == 0:
            return theme.svg_icon(theme.CATEGORY_ICON.get(f.category, "file"), theme.MUTED, 16)
        if role == Qt.ForegroundRole and c == 4:
            from PySide6.QtGui import QColor
            return QColor(CHANCE_COLOR.get(f.chance, theme.TEXT))
        if role == Qt.ForegroundRole and c == 3 and f.status == DELETED:
            from PySide6.QtGui import QColor
            return QColor(theme.ACCENT_DARK)
        if role == Qt.ToolTipRole:
            return f"{f.full_path}\nOrigem: {f.source}\n{f.note}".strip()
        if role == Qt.UserRole:  # ordenação
            return [f.name.lower(), f.size, f.mtime or 0, f.status, f.chance, f.path][c]
        return None

    def setData(self, idx, value, role=Qt.EditRole):
        if role == Qt.CheckStateRole and idx.column() == 0:
            r = idx.row()
            if Qt.CheckState(value) == Qt.Checked:
                self.checked.add(r)
            else:
                self.checked.discard(r)
            self.dataChanged.emit(idx, idx, [Qt.CheckStateRole])
            return True
        return False


class FilesFilter(QSortFilterProxyModel):
    def __init__(self):
        super().__init__()
        self.text = ""
        self.mode = ("all", None)
        self.setSortRole(Qt.UserRole)

    def set(self, text=None, mode=None):
        if text is not None:
            self.text = text.lower()
        if mode is not None:
            self.mode = mode
        self.invalidateFilter()

    def filterAcceptsRow(self, row, parent):
        f = self.sourceModel().files[row]
        if self.text and self.text not in f.name.lower():
            return False
        kind, val = self.mode
        if kind == "status":
            return f.status == val
        if kind == "cat":
            return f.category == val
        if kind == "folder":
            return f.path == val or f.path.startswith(val + "/")
        return True


# ================================================================ página
class RecoverPage(QWidget):
    def __init__(self, main):
        super().__init__()
        self.main = main
        self.selected_dev = None
        self.reader = None
        self.task = None
        self.result = None
        lay = QVBoxLayout(self)
        lay.setContentsMargins(28, 22, 28, 22)
        lay.setSpacing(14)
        lay.addWidget(page_header("Recuperar arquivos",
                                  "Encontre fotos, vídeos e documentos apagados, formatados ou perdidos em "
                                  "cartões SD, pendrives, HDs e SSDs."))
        self.stepper = Stepper(["Escolher o local", "Verificação", "Resultados", "Salvar"])
        lay.addWidget(self.stepper)
        self.stack = QStackedWidget()
        lay.addWidget(self.stack, 1)
        self.stack.addWidget(self._step_location())
        self.stack.addWidget(self._step_scan())
        self.stack.addWidget(self._step_results())
        self.stack.addWidget(self._step_save())
        self.go(0)

    def go(self, i):
        self.stack.setCurrentIndex(i)
        self.stepper.set_step(i)

    # ----------------------------------------------------------- etapa 1
    def _step_location(self):
        w = QWidget()
        lay = QVBoxLayout(w)
        lay.setContentsMargins(0, 0, 0, 0)
        lay.setSpacing(12)
        lay.addWidget(notice(
            "<b>Etapa 1 — O que acontece aqui:</b> escolha onde os arquivos estavam (o cartão SD, pendrive "
            "ou disco). O programa <b>apenas lê</b> o dispositivo: nada é apagado ou alterado nele. "
            "<br><b>Dica importante:</b> pare de usar o cartão/disco agora — cada foto nova gravada nele pode "
            "sobrescrever o que você quer recuperar."))
        if not devmod.is_admin():
            row = QHBoxLayout()
            msg = ("Para ler cartões e discos diretamente, o programa precisa de permissão de "
                   + ("<b>Administrador</b>." if sys.platform == "win32" else "<b>superusuário (sudo)</b>."))
            row.addWidget(notice(msg, "Warn"), 1)
            if sys.platform == "win32":
                b = button("Reiniciar como Administrador", "shield")
                b.clicked.connect(self.main.restart_as_admin)
                row.addWidget(b)
            lay.addLayout(row)
        top = QHBoxLayout()
        top.addWidget(label("<b>Dispositivos encontrados</b>"))
        top.addStretch()
        rb = button("Atualizar lista", "refresh")
        rb.clicked.connect(self.load_devices)
        top.addWidget(rb)
        ib = button("Abrir arquivo de imagem (.img/.dd/.bin)…", "file")
        ib.clicked.connect(self.open_image)
        top.addWidget(ib)
        lay.addLayout(top)
        self.dev_area = QScrollArea()
        self.dev_area.setWidgetResizable(True)
        self.dev_area.setFrameShape(QScrollArea.NoFrame)
        self.dev_area.setStyleSheet("background: transparent;")
        lay.addWidget(self.dev_area, 1)

        opts, ol = card()
        ol.addWidget(label("<b>Opções da verificação</b>"))
        self.deep = QCheckBox("Verificação profunda (recomendado)")
        self.deep.setChecked(True)
        ol.addWidget(self.deep)
        ol.addWidget(label("Procura arquivos por assinatura em todo o dispositivo. Funciona mesmo com cartão "
                           "formatado ou “RAW”, mas demora mais.", "Muted", wrap=True))
        types = QHBoxLayout()
        types.addWidget(label("Tipos de arquivo:"))
        self.type_boxes = {}
        for key in ("image", "raw", "video", "audio", "document", "archive"):
            cb = QCheckBox(CATEGORIES[key])
            cb.setChecked(True)
            self.type_boxes[key] = cb
            types.addWidget(cb)
        types.addStretch()
        ol.addLayout(types)
        lay.addWidget(opts)
        bot = QHBoxLayout()
        self.sel_label = label("Nenhum local selecionado", "Muted")
        bot.addWidget(self.sel_label, 1)
        self.scan_btn = button("Iniciar verificação", "search", primary=True)
        self.scan_btn.setEnabled(False)
        self.scan_btn.clicked.connect(self.start_scan)
        bot.addWidget(self.scan_btn)
        lay.addLayout(bot)
        QTimer.singleShot(50, self.load_devices)
        return w

    def load_devices(self):
        holder = QWidget()
        grid = QGridLayout(holder)
        grid.setContentsMargins(0, 0, 0, 0)
        grid.setSpacing(12)
        self.cards = []
        devs = devmod.list_devices()
        if not devs:
            grid.addWidget(notice("Nenhum dispositivo listado. Conecte o cartão SD/pendrive e clique em "
                                  "“Atualizar lista”, execute como administrador, ou abra um arquivo de imagem.",
                                  "Warn"), 0, 0)
        kinds = {"removable": "Removível (cartão SD / pendrive)", "disk": "Disco físico inteiro",
                 "volume": "Partição / unidade", "image": "Arquivo de imagem"}
        for i, d in enumerate(devs):
            sub = f"{human_size(d.size)} · {kinds.get(d.kind, d.kind)}" + (f" · {d.fs}" if d.fs else "")
            c = DeviceCard(d, sub)
            c.clicked.connect(lambda c=c: self.select_card(c))
            grid.addWidget(c, i // 3, i % 3)
            self.cards.append(c)
        grid.setRowStretch(len(devs) // 3 + 1, 1)
        self.dev_area.setWidget(holder)
        self.selected_dev = None
        self.scan_btn.setEnabled(False)
        self.sel_label.setText("Nenhum local selecionado")

    def select_card(self, c):
        for x in self.cards:
            x.set_selected(x is c)
        self.selected_dev = c.dev
        self.sel_label.setText(f"Selecionado: <b>{c.dev.name}</b> — {human_size(c.dev.size)}")
        self.scan_btn.setEnabled(True)

    def open_image(self):
        path, _ = QFileDialog.getOpenFileName(self, "Abrir imagem de disco", "",
                                              "Imagens de disco (*.img *.dd *.bin *.raw *.iso *.dmg);;Todos (*)")
        if path:
            d = devmod.Device(path, os.path.basename(path), os.path.getsize(path), "image")
            for x in self.cards:
                x.set_selected(False)
            self.selected_dev = d
            self.sel_label.setText(f"Selecionado: <b>{d.name}</b> — {human_size(d.size)}")
            self.scan_btn.setEnabled(True)

    # ----------------------------------------------------------- etapa 2
    def _step_scan(self):
        w = QWidget()
        lay = QVBoxLayout(w)
        lay.setContentsMargins(0, 0, 0, 0)
        lay.setSpacing(12)
        lay.addWidget(notice(
            "<b>Etapa 2 — O que acontece aqui:</b> primeiro fazemos a <b>verificação rápida</b>, que lê o "
            "“índice” do cartão (FAT32, exFAT ou NTFS) e lista arquivos existentes e apagados com seus nomes "
            "originais. Depois a <b>verificação profunda</b> lê o dispositivo inteiro procurando o início de "
            "cada tipo de arquivo — assim encontramos arquivos mesmo após formatação. Você pode parar a "
            "qualquer momento e ver o que já foi encontrado."))
        c, cl = card()
        self.scan_title = label("Verificando…", "CardTitle")
        cl.addWidget(self.scan_title)
        self.scan_stage = label("", "Muted", wrap=True)
        cl.addWidget(self.scan_stage)
        self.scan_bar = QProgressBar()
        self.scan_bar.setRange(0, 1000)
        cl.addWidget(self.scan_bar)
        row = QHBoxLayout()
        self.scan_detail = label("", "Muted")
        row.addWidget(self.scan_detail, 1)
        self.scan_time = label("", "Muted")
        row.addWidget(self.scan_time)
        cl.addLayout(row)
        lay.addWidget(c)
        stats, sl = card()
        sl.addWidget(label("<b>Encontrados até agora</b>"))
        grid = QGridLayout()
        self.counters = {}
        for i, key in enumerate(list(CATEGORIES)):
            box = QVBoxLayout()
            n = label("0", "Big")
            box.addWidget(n)
            box.addWidget(label(CATEGORIES[key], "Muted"))
            grid.addLayout(box, 0, i)
            self.counters[key] = n
        sl.addLayout(grid)
        lay.addWidget(stats)
        lay.addStretch()
        row = QHBoxLayout()
        row.addStretch()
        self.stop_btn = button("Parar e ver resultados", "stop", obj="DangerBtn")
        self.stop_btn.clicked.connect(self.stop_scan)
        row.addWidget(self.stop_btn)
        lay.addLayout(row)
        return w

    def start_scan(self):
        if not self.selected_dev:
            return
        groups = {k for k, cb in self.type_boxes.items() if cb.isChecked()}
        if not groups:
            QMessageBox.information(self, "Tipos de arquivo", "Selecione pelo menos um tipo de arquivo.")
            return
        if len(groups) == len(self.type_boxes):
            groups = None
        try:
            SafeReader(self.selected_dev.path).close()
        except OSError as e:
            QMessageBox.critical(self, "Não foi possível abrir", str(e))
            return
        self.model.reset()
        self.pending = []
        self.counts = {k: 0 for k in CATEGORIES}
        for n in self.counters.values():
            n.setText("0")
        self.scan_bar.setValue(0)
        self.scan_title.setText(f"Verificando {self.selected_dev.name}…")
        self.t0 = time.time()
        self.go(1)
        deep = self.deep.isChecked()
        src = self.selected_dev.path

        def job(task):
            sc = Scanner(src, deep=deep, groups=groups,
                         on_stage=task.stage.emit,
                         on_progress=lambda f, t: task.progress.emit(f, t),
                         on_found=task.found.emit)
            sc.cancel_event = task.cancel_event
            return sc.run()

        self.task = Task(job)
        self.task.stage.connect(self.scan_stage.setText)
        self.task.progress.connect(self.on_scan_progress)
        self.task.found.connect(self.on_found)
        self.task.done.connect(self.on_scan_done)
        self.task.failed.connect(self.on_scan_failed)
        self.flush_timer = QTimer(self)
        self.flush_timer.timeout.connect(self.flush_found)
        self.flush_timer.start(300)
        self.stop_btn.setEnabled(True)
        self.task.start()

    def on_scan_progress(self, frac, text):
        if frac > 0:
            self.scan_bar.setValue(int(frac * 1000))
        self.scan_detail.setText(text)
        el = int(time.time() - self.t0)
        eta = ""
        if frac > 0.01:
            rest = int(el / frac - el)
            eta = f" · restante ≈ {rest // 60} min {rest % 60:02d} s"
        self.scan_time.setText(f"Tempo: {el // 60} min {el % 60:02d} s{eta}")

    def on_found(self, f):
        self.pending.append(f)
        self.counts[f.category] = self.counts.get(f.category, 0) + 1

    def flush_found(self):
        for k, n in self.counters.items():
            n.setText(f"{self.counts.get(k, 0):,}".replace(",", "."))

    def stop_scan(self):
        if self.task:
            self.task.cancel()
            self.stop_btn.setEnabled(False)
            self.scan_stage.setText("Parando…")

    def on_scan_failed(self, msg):
        self.flush_timer.stop()
        QMessageBox.critical(self, "Erro na verificação", msg)
        self.go(0)

    def on_scan_done(self, res):
        self.flush_timer.stop()
        self.flush_found()
        self.result = res
        self.scan_bar.setValue(1000)
        if self.reader:
            self.reader.close()
        self.reader = SafeReader(self.selected_dev.path)
        self.model.reset(res.files)
        self.build_tree()
        self.update_summary()
        msg = f"{len(res.files):,} arquivos encontrados em {int(res.seconds // 60)} min {int(res.seconds % 60)} s".replace(",", ".")
        if res.cancelled:
            msg += " (verificação interrompida — resultados parciais)"
        if res.bad_sectors:
            msg += (f" · <span style='color:{theme.DANGER}'>{res.bad_sectors} setores ilegíveis: o dispositivo "
                    f"pode estar com defeito físico. Considere criar uma imagem do disco.</span>")
        self.res_summary.setText(msg)
        self.go(2)

    # ----------------------------------------------------------- etapa 3
    def _step_results(self):
        w = QWidget()
        lay = QVBoxLayout(w)
        lay.setContentsMargins(0, 0, 0, 0)
        lay.setSpacing(10)
        lay.addWidget(notice(
            "<b>Etapa 3 — O que acontece aqui:</b> marque os arquivos que deseja salvar. "
            "<b>Situação</b>: “Existente” = arquivo ainda no cartão; “Apagado” = removido mas encontrado com o "
            "nome original; “Encontrado (assinatura)” = recuperado pela verificação profunda (o nome original "
            "se perdeu). <b>Chance</b> indica a probabilidade de o arquivo estar íntegro. Clique em um arquivo "
            "para ver a prévia."))
        self.res_summary = label("", "Muted", wrap=True)
        lay.addWidget(self.res_summary)
        bar = QHBoxLayout()
        self.search = QLineEdit()
        self.search.setPlaceholderText("Buscar pelo nome…")
        self.search.textChanged.connect(lambda t: self.proxy.set(text=t))
        bar.addWidget(self.search, 1)
        sel_all = button("Marcar todos visíveis", "check")
        sel_all.clicked.connect(lambda: self.check_visible(True))
        bar.addWidget(sel_all)
        sel_none = button("Desmarcar")
        sel_none.clicked.connect(lambda: self.check_visible(False))
        bar.addWidget(sel_none)
        lay.addLayout(bar)
        split = QSplitter()
        self.tree = QTreeWidget()
        self.tree.setHeaderHidden(True)
        self.tree.setMinimumWidth(220)
        self.tree.itemClicked.connect(self.on_tree)
        split.addWidget(self.tree)
        self.model = FilesModel()
        self.model.dataChanged.connect(lambda *a: self.update_summary())
        self.proxy = FilesFilter()
        self.proxy.setSourceModel(self.model)
        self.table = QTableView()
        self.table.setModel(self.proxy)
        self.table.setSortingEnabled(True)
        self.table.setSelectionBehavior(QAbstractItemView.SelectRows)
        self.table.setSelectionMode(QAbstractItemView.SingleSelection)
        self.table.verticalHeader().hide()
        self.table.setShowGrid(False)
        self.table.setAlternatingRowColors(False)
        hh = self.table.horizontalHeader()
        hh.setSectionResizeMode(0, QHeaderView.Stretch)
        for c in range(1, 6):
            hh.setSectionResizeMode(c, QHeaderView.ResizeToContents)
        self.table.selectionModel().currentRowChanged.connect(self.on_select)
        split.addWidget(self.table)
        prev = QWidget()
        pl = QVBoxLayout(prev)
        pl.setContentsMargins(6, 0, 0, 0)
        self.preview = QLabel("Selecione um arquivo para ver a prévia")
        self.preview.setAlignment(Qt.AlignCenter)
        self.preview.setMinimumSize(240, 200)
        self.preview.setObjectName("Card")
        self.preview.setWordWrap(True)
        pl.addWidget(self.preview, 1)
        self.details = label("", "Muted", wrap=True)
        self.details.setTextInteractionFlags(Qt.TextSelectableByMouse)
        pl.addWidget(self.details)
        split.addWidget(prev)
        split.setSizes([230, 700, 290])
        lay.addWidget(split, 1)
        bot = QHBoxLayout()
        back = button("Nova verificação")
        back.clicked.connect(lambda: self.go(0))
        bot.addWidget(back)
        self.sel_info = label("", "Muted")
        bot.addWidget(self.sel_info, 1)
        self.rec_btn = button("Recuperar selecionados", "recover", primary=True)
        self.rec_btn.clicked.connect(self.to_save)
        bot.addWidget(self.rec_btn)
        lay.addLayout(bot)
        return w

    def build_tree(self):
        t = self.tree
        t.clear()
        files = self.model.files

        def add(parent, text, mode, icon=None, count=None):
            it = QTreeWidgetItem(parent, [f"{text}  ({count})" if count is not None else text])
            it.setData(0, Qt.UserRole, mode)
            if icon:
                it.setIcon(0, theme.svg_icon(icon, theme.ACCENT, 16))
            return it

        add(t, "Todos os arquivos", ("all", None), "folder", len(files))
        st = add(t, "Por situação", ("all", None), "search")
        for s in (DELETED, EXISTING, CARVED):
            n = sum(1 for f in files if f.status == s)
            if n:
                add(st, STATUS_LABEL[s], ("status", s), None, n)
        ty = add(t, "Por tipo", ("all", None), "image")
        for k, name in CATEGORIES.items():
            n = sum(1 for f in files if f.category == k)
            if n:
                add(ty, name, ("cat", k), theme.CATEGORY_ICON[k], n)
        fo = add(t, "Pastas", ("all", None), "folder")
        nodes = {}
        for path in sorted({f.path for f in files if f.path}):
            parts = path.split("/")
            for i in range(len(parts)):
                key = "/".join(parts[:i + 1])
                if key not in nodes:
                    parent = nodes.get("/".join(parts[:i]), fo)
                    nodes[key] = add(parent, parts[i], ("folder", key), "folder")
        t.expandItem(st)
        t.expandItem(ty)

    def on_tree(self, item):
        self.proxy.set(mode=item.data(0, Qt.UserRole))

    def check_visible(self, on: bool):
        for r in range(self.proxy.rowCount()):
            src = self.proxy.mapToSource(self.proxy.index(r, 0)).row()
            if on:
                self.model.checked.add(src)
            else:
                self.model.checked.discard(src)
        self.model.dataChanged.emit(self.model.index(0, 0), self.model.index(max(0, self.model.rowCount() - 1), 0))
        self.update_summary()

    def update_summary(self):
        sel = [self.model.files[i] for i in self.model.checked]
        total = sum(f.size for f in sel)
        self.sel_info.setText(f"{len(sel)} selecionado(s) · {human_size(total)}")
        self.rec_btn.setEnabled(bool(sel))

    def on_select(self, cur, prev):
        if not cur.isValid():
            return
        f = self.model.files[self.proxy.mapToSource(cur).row()]
        dt = datetime.datetime.fromtimestamp(f.mtime).strftime("%d/%m/%Y %H:%M") if f.mtime else "desconhecida"
        self.details.setText(
            f"<b>{f.name}</b><br>Tamanho: {human_size(f.size)}<br>Data: {dt}<br>Situação: "
            f"{STATUS_LABEL.get(f.status)}<br>Origem: {f.source}<br>Chance: "
            f"<span style='color:{CHANCE_COLOR.get(f.chance)}'>{f.chance}</span>"
            + (f"<br><i>{f.note}</i>" if f.note else ""))
        self.preview.setPixmap(QPixmap())
        if f.category in ("image", "raw") and f.size <= 60 * 1024 * 1024 and self.reader:
            data = f.inline if f.inline is not None else self.reader.read_extents(f.extents, f.size)
            img = QImage.fromData(data)
            if img.isNull() and f.category == "raw":
                from ..repair.jpeg import extract_embedded
                emb = extract_embedded(data)
                if emb:
                    img = QImage.fromData(max(emb, key=len))
            if not img.isNull():
                pm = QPixmap.fromImage(img).scaled(self.preview.size() * 0.95, Qt.KeepAspectRatio,
                                                   Qt.SmoothTransformation)
                self.preview.setPixmap(pm)
                return
            self.preview.setText("Não foi possível gerar a prévia.\nO arquivo pode estar danificado — "
                                 "depois de recuperar, tente “Reparar arquivos”.")
            return
        self.preview.setText("Prévia disponível apenas para imagens.\nRecupere o arquivo para abri-lo.")

    # ----------------------------------------------------------- etapa 4
    def _step_save(self):
        w = QWidget()
        lay = QVBoxLayout(w)
        lay.setContentsMargins(0, 0, 0, 0)
        lay.setSpacing(12)
        lay.addWidget(notice(
            "<b>Etapa 4 — O que acontece aqui:</b> os arquivos escolhidos são copiados para uma pasta em "
            "<b>outro disco</b> (por exemplo, o HD do computador). Nunca salve no mesmo cartão/disco que está "
            "sendo recuperado: isso pode sobrescrever justamente os arquivos que você quer salvar."))
        c, cl = card()
        row = QHBoxLayout()
        self.dest = QLineEdit()
        self.dest.setPlaceholderText("Pasta de destino…")
        row.addWidget(self.dest, 1)
        b = button("Escolher pasta…", "folder")
        b.clicked.connect(self.pick_dest)
        row.addWidget(b)
        cl.addLayout(row)
        self.keep_struct = QCheckBox("Manter a estrutura de pastas original")
        self.keep_struct.setChecked(True)
        cl.addWidget(self.keep_struct)
        self.save_warn = notice("", "Danger")
        self.save_warn.hide()
        cl.addWidget(self.save_warn)
        self.save_bar = QProgressBar()
        self.save_bar.setRange(0, 1000)
        cl.addWidget(self.save_bar)
        self.save_status = label("", "Muted", wrap=True)
        cl.addWidget(self.save_status)
        lay.addWidget(c)
        lay.addStretch()
        row = QHBoxLayout()
        back = button("Voltar aos resultados")
        back.clicked.connect(lambda: self.go(2))
        row.addWidget(back)
        row.addStretch()
        self.open_btn = button("Abrir pasta", "folder")
        self.open_btn.hide()
        self.open_btn.clicked.connect(lambda: QDesktopServices.openUrl(QUrl.fromLocalFile(self.dest.text())))
        row.addWidget(self.open_btn)
        self.save_btn = button("Salvar arquivos", "check", primary=True)
        self.save_btn.clicked.connect(self.do_save)
        row.addWidget(self.save_btn)
        lay.addLayout(row)
        return w

    def to_save(self):
        self.save_bar.setValue(0)
        n = len(self.model.checked)
        self.save_status.setText(f"{n} arquivo(s) serão salvos.")
        self.open_btn.hide()
        self.save_btn.setEnabled(True)
        self.go(3)

    def pick_dest(self):
        d = QFileDialog.getExistingDirectory(self, "Escolha a pasta de destino")
        if d:
            self.dest.setText(d)
            same = same_device_warning(self.selected_dev.path, d)
            self.save_warn.setText("Atenção: esta pasta parece estar no MESMO dispositivo que está sendo "
                                   "recuperado. Escolha outro disco!" if same else "")
            self.save_warn.setVisible(same)

    def do_save(self):
        d = self.dest.text().strip()
        if not d:
            QMessageBox.information(self, "Destino", "Escolha a pasta onde os arquivos serão salvos.")
            return
        if same_device_warning(self.selected_dev.path, d):
            if QMessageBox.question(self, "Mesmo dispositivo",
                                    "O destino está no mesmo dispositivo da origem. Isso pode destruir os "
                                    "arquivos que você quer recuperar. Continuar mesmo assim?") != QMessageBox.Yes:
                return
        os.makedirs(d, exist_ok=True)
        files = [self.model.files[i] for i in sorted(self.model.checked)]
        keep = self.keep_struct.isChecked()
        src = self.selected_dev.path

        def job(task):
            with SafeReader(src) as r:
                return recover_files(r, files, d, keep, progress=lambda f, t: task.progress.emit(f, t),
                                     cancel=task.cancel_event)

        self.save_btn.setEnabled(False)
        self.save_task = Task(job)
        self.save_task.progress.connect(lambda f, t: (self.save_bar.setValue(int(f * 1000)),
                                                      self.save_status.setText(f"Salvando: {t}")))
        self.save_task.done.connect(self.on_saved)
        self.save_task.failed.connect(lambda m: QMessageBox.critical(self, "Erro", m))
        self.save_task.start()

    def on_saved(self, rep):
        self.save_bar.setValue(1000)
        txt = (f"<b>Pronto!</b> {rep.ok} arquivo(s) salvo(s) ({human_size(rep.bytes_written)}) em "
               f"{self.dest.text()}.")
        if rep.failed:
            txt += f"<br>{rep.failed} falha(s): " + "; ".join(rep.errors[:3])
        txt += ("<br>Algum arquivo não abre? Use <b>Reparar arquivos</b> no menu lateral para tentar "
                "consertá-lo.")
        self.save_status.setText(txt)
        self.open_btn.show()
        self.save_btn.setEnabled(True)
