"""Varredura profunda em um "disco" sintético com arquivos misturados a lixo."""
import io
import os
import zipfile

from PIL import Image

from recoveryfree.core.carver import Carver
from recoveryfree.core.reader import SafeReader


def _files():
    out = {}
    for i, fmt in enumerate(("JPEG", "PNG", "GIF", "BMP", "TIFF", "WEBP")):
        im = Image.new("RGB", (120 + i, 90), (i * 40, 100, 200))
        b = io.BytesIO()
        im.save(b, fmt)
        out[fmt] = b.getvalue()
    z = io.BytesIO()
    with zipfile.ZipFile(z, "w") as zf:
        zf.writestr("a.txt", "x" * 5000)
    out["ZIP"] = z.getvalue()
    out["PDF"] = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n"
    return out


def test_carve_mixed_disk(tmp_path):
    files = _files()
    disk = bytearray(os.urandom(4096))
    positions = {}
    for k, data in files.items():
        disk += b"\0" * (-len(disk) % 512)
        positions[k] = len(disk)
        disk += data
        disk += os.urandom(3000)
    p = tmp_path / "disk.img"
    p.write_bytes(bytes(disk))
    r = SafeReader(str(p))
    found = Carver(r).scan()
    got = {f.extents[0][0]: r.read_extents(f.extents, f.size) for f in found}
    for k, pos in positions.items():
        assert pos in got, f"{k} não encontrado"
        assert got[pos] == files[k], f"{k} com tamanho errado"
