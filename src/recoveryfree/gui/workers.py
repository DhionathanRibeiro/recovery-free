"""Execução das tarefas pesadas fora da interface (para ela não travar)."""
from __future__ import annotations

import threading
import traceback

from PySide6.QtCore import QThread, Signal


class Task(QThread):
    progress = Signal(float, str)
    stage = Signal(str)
    found = Signal(object)
    done = Signal(object)
    failed = Signal(str)

    def __init__(self, fn, *args, **kwargs):
        super().__init__()
        self.fn = fn
        self.args = args
        self.kwargs = kwargs
        self.cancel_event = threading.Event()

    def cancel(self):
        self.cancel_event.set()

    def run(self):
        try:
            result = self.fn(self, *self.args, **self.kwargs)
            self.done.emit(result)
        except Exception as e:  # noqa: BLE001 — mostra qualquer erro ao usuário
            traceback.print_exc()
            self.failed.emit(str(e))
