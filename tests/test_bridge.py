"""A ponte com a interface: o caminho completo (verificar → prévia → salvar → reparar)
como a janela faz, mas sem janela. Os eventos que iriam para o JavaScript são capturados."""
import hashlib
import json
import os
import re
import shutil
import threading

from recoveryfree.gui.bridge import Bridge

FIX = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures")


class FakeWindow:
    """Faz o papel da janela do pywebview: recebe os eventos enviados ao JavaScript."""

    def __init__(self):
        self.events = []
        self.cond = threading.Condition()

    def evaluate_js(self, code):
        m = re.match(r"window\.__rf && window\.__rf\((.*)\)$", code, re.S)
        assert m, code
        with self.cond:
            self.events.append(json.loads(m.group(1)))
            self.cond.notify_all()

    def wait(self, kind, timeout=60):
        with self.cond:
            ok = self.cond.wait_for(lambda: any(e["type"] == kind for e in self.events), timeout)
        assert ok, f"evento {kind} não chegou: {[e['type'] for e in self.events]}"
        return next(e for e in self.events if e["type"] == kind)

    def of(self, kind):
        return [e for e in self.events if e["type"] == kind]


def _bridge():
    b = Bridge()
    b._window = FakeWindow()
    return b, b._window


def test_scan_preview_and_recover(fixture_image, originals, tmp_path):
    img = fixture_image("fat32.img")
    b, w = _bridge()
    assert b.info()["version"]

    assert b.start_scan(img, True, None) == {"ok": True}
    done = w.wait("scan:done")["result"]
    assert "error" not in done and not done["cancelled"]
    files = [f for e in w.of("scan:found") for f in e["files"]]
    assert files and done["count"] == len(files)
    assert len({f["id"] for f in files}) == len(files), "ids repetidos"
    assert w.of("scan:stage"), "a interface precisa saber em que etapa está"

    # prévia e miniatura de uma foto apagada
    photo = next(f for f in files if f["name"].endswith(".jpg") and f["status"] == "deleted")
    pv = b.preview(photo["id"])
    assert pv["kind"] == "image" and pv["src"].startswith("data:image/jpeg;base64,")
    assert b.thumb(photo["id"]).startswith("data:image/jpeg;base64,")
    assert b.preview(10**9)["kind"] == "none"

    # salvar tudo o que não veio por assinatura e conferir byte a byte
    ids = [f["id"] for f in files if f["status"] != "carved"]
    dest = tmp_path / "salvos"
    assert b.start_recover(ids, str(dest), False) == {"ok": True}
    rep = w.wait("recover:done")["result"]
    assert "error" not in rep and rep["failed"] == 0 and rep["ok"] == len(ids)
    good = {hashlib.md5(v).hexdigest() for v in originals.values()}
    saved = [p for p in dest.rglob("*") if p.is_file()]
    assert saved and all(hashlib.md5(p.read_bytes()).hexdigest() in good for p in saved)


def test_scan_error_is_friendly(tmp_path):
    b, _ = _bridge()
    r = b.start_scan(str(tmp_path / "nao-existe.img"), False, None)
    assert r["ok"] is False and r["error"]


def test_diagnose_and_repair(tmp_path, originals):
    src = tmp_path / "foto.jpg"
    data = originals["foto_0.jpg"]
    src.write_bytes(data[: len(data) * 2 // 3])  # foto cortada, como num cartão que falhou
    b, w = _bridge()
    d = b.diagnose([str(src)])[0]
    assert d["supported"] and not d["healthy"] and d["problems"] and d["name"] == "foto.jpg"
    assert b.start_repair([{"path": str(src), "ref": None}], str(tmp_path / "out")) == {"ok": True}
    w.wait("repair:done")
    item = w.of("repair:item")[0]["result"]
    assert item["ok"] and os.path.exists(item["output"])
    assert src.read_bytes() == data[: len(data) * 2 // 3], "o original nunca pode ser alterado"


def test_disk_image(fixture_image, tmp_path):
    img = fixture_image("exfat.img")
    b, w = _bridge()
    dest = tmp_path / "copia" / "cartao.img"
    dest.parent.mkdir()
    assert b.start_image(img, str(dest)) == {"ok": True}
    r = w.wait("image:done")["result"]
    assert r["complete"] and r["bad_sectors"] == 0
    assert dest.read_bytes() == open(img, "rb").read()
    shutil.rmtree(dest.parent)
