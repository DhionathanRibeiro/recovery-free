"""Reparo de arquivos corrompidos."""
import io
import os
import random
import zipfile

from PIL import Image

from recoveryfree import repair

FIX = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures")


def _jpeg(seed=1, size=(320, 240)):
    random.seed(seed)
    im = Image.new("RGB", size)
    px = im.load()
    for x in range(0, size[0], 8):
        for y in range(0, size[1], 8):
            c = (random.randrange(256), x % 256, y % 256)
            for dx in range(8):
                for dy in range(8):
                    px[x + dx, y + dy] = c
    b = io.BytesIO()
    im.save(b, "JPEG", quality=90)
    return b.getvalue()


def _opens(path):
    Image.open(path).load()
    return True


def test_jpeg_truncated(tmp_path):
    p = tmp_path / "f.jpg"
    d = _jpeg()
    p.write_bytes(d[: len(d) // 2])
    diag = repair.diagnose(str(p))
    assert not diag.healthy
    r = repair.repair(str(p), str(tmp_path))
    assert r.ok and _opens(r.output)


def test_jpeg_garbage_around(tmp_path):
    p = tmp_path / "g.jpg"
    d = _jpeg()
    p.write_bytes(os.urandom(333) + d + os.urandom(999))
    r = repair.repair(str(p), str(tmp_path))
    assert r.ok
    assert open(r.output, "rb").read() == d


def test_jpeg_header_destroyed_with_reference(tmp_path):
    p = tmp_path / "h.jpg"
    d = _jpeg(1)
    p.write_bytes(b"\0" * 400 + d[400:])
    assert repair.diagnose(str(p)).needs_reference
    assert not repair.repair(str(p), str(tmp_path)).ok
    ref = tmp_path / "ref.jpg"
    ref.write_bytes(_jpeg(2))
    r = repair.repair(str(p), str(tmp_path), str(ref))
    assert r.ok and _opens(r.output)


def test_png_bad_crc_and_truncated(tmp_path):
    im = Image.new("RGB", (100, 80), (10, 200, 30))
    b = io.BytesIO()
    im.save(b, "PNG")
    d = bytearray(b.getvalue())
    d[0:4] = b"\0\0\0\0"
    p = tmp_path / "x.png"
    p.write_bytes(bytes(d))
    r = repair.repair(str(p), str(tmp_path))
    assert r.ok and _opens(r.output)
    p2 = tmp_path / "y.png"
    p2.write_bytes(b.getvalue()[: len(b.getvalue()) - 30])
    r = repair.repair(str(p2), str(tmp_path))
    assert r.ok and _opens(r.output)


def test_docx_truncated(tmp_path):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", "<Types/>")
        paras = "".join(f"<w:p><w:r><w:t>Linha {i} {random.random()}</w:t></w:r></w:p>" for i in range(4000))
        z.writestr("word/document.xml", "<w:document><w:body>" + paras + "</w:body></w:document>")
    d = b.getvalue()
    p = tmp_path / "doc.docx"
    p.write_bytes(d[: int(len(d) * 0.7)])
    assert not repair.diagnose(str(p)).healthy
    r = repair.repair(str(p), str(tmp_path))
    assert r.ok
    with zipfile.ZipFile(r.output) as z:
        assert z.testzip() is None
        xml = z.read("word/document.xml")
        assert xml.endswith(b"</w:body></w:document>") and b"Linha 0" in xml
    assert any(e.endswith(".txt") for e in r.extra_outputs)


def test_pdf_missing_xref(tmp_path):
    pdf = (b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>"
           b"endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n")
    p = tmp_path / "a.pdf"
    p.write_bytes(b"lixo" + pdf)
    assert not repair.diagnose(str(p)).healthy
    r = repair.repair(str(p), str(tmp_path))
    assert r.ok
    out = open(r.output, "rb").read()
    assert out.startswith(b"%PDF") and b"/Root 1 0 R" in out and out.rstrip().endswith(b"%%EOF")


def test_gif_truncated(tmp_path):
    frames = [Image.new("P", (40, 40), i * 40) for i in range(4)]
    b = io.BytesIO()
    frames[0].save(b, "GIF", save_all=True, append_images=frames[1:])
    p = tmp_path / "a.gif"
    p.write_bytes(b.getvalue()[:-1])
    r = repair.repair(str(p), str(tmp_path))
    assert r.ok and _opens(r.output)


def test_mp4_interrupted_recording_with_reference(tmp_path):
    from recoveryfree.repair import mp4
    bad = os.path.join(FIX, "interrompido.mp4")
    ref = os.path.join(FIX, "ref.mp4")
    diag = repair.diagnose(bad)
    assert diag.needs_reference
    r = repair.repair(bad, str(tmp_path), ref)
    assert r.ok, r.actions
    # o arquivo gerado tem índice válido e a maior parte dos quadros
    buf = open(r.output, "rb").read()
    types = [t for t, *_ in mp4.top_level(buf)]
    assert types[:3] == [b"ftyp", b"mdat", b"moov"]
    stsz = mp4.find_box(buf, 0, len(buf), [b"moov", b"trak", b"mdia", b"minf", b"stbl", b"stsz"])
    count = int.from_bytes(buf[stsz[0] + 16:stsz[0] + 20], "big")
    assert count >= 50  # ~4 s a 15 fps, cortado antes do fim
