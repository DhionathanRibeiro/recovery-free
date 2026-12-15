"""Recuperação a partir de imagens reais de FAT32, exFAT e NTFS com arquivos apagados."""
import hashlib

import pytest

from recoveryfree.core.reader import SafeReader
from recoveryfree.core.scanner import Scanner


def _md5(b):
    return hashlib.md5(b).hexdigest()


def _recovered(path):
    res = Scanner(path, deep=False).run()
    r = SafeReader(path)
    out = {}
    for f in res.files:
        data = f.inline if f.inline is not None else r.read_extents(f.extents, f.size)
        out[f.full_path] = (f.status, _md5(data))
    r.close()
    return res, out


@pytest.mark.parametrize("img,deleted", [
    ("fat32.img", {"DCIM/100CANON/_oto_1.jpg": "foto_1.jpg", "relatorio.docx": "relatorio.docx"}),
    ("exfat.img", {"DCIM/Camera/foto_2.jpg": "foto_2.jpg", "img_1.png": "img_1.png"}),
    ("ntfs.img", {"Documentos/Fotos/foto_0.jpg": "foto_0.jpg", "Documentos/nota.txt": "nota.txt"}),
])
def test_deleted_files_recovered_byte_exact(fixture_image, originals, img, deleted):
    res, out = _recovered(fixture_image(img))
    hashes = {_md5(v): k for k, v in originals.items()}
    for path, orig in deleted.items():
        assert path in out, f"{path} não encontrado: {sorted(out)}"
        status, h = out[path]
        assert status == "deleted"
        assert hashes.get(h) == orig
    # todos os arquivos existentes também batem com os originais
    for path, (status, h) in out.items():
        if status == "existing":
            assert h in hashes, path


def test_formatted_card_deep_scan(fixture_image, originals, tmp_path):
    """Simula um cartão formatado: zera FAT e diretório raiz e usa a verificação profunda."""
    from recoveryfree.core.filesystems.fat import FatVolume
    path = fixture_image("fat32.img")
    with open(path, "r+b") as fh:
        v = FatVolume.from_boot(None, 0, fh.read(512))
        fh.seek(v.reserved * v.bps)  # apaga as tabelas FAT e o diretório raiz
        fh.write(b"\0" * ((v.first_data_sector - v.reserved) * v.bps + v.cluster_size))
    res = Scanner(path, deep=True).run()
    r = SafeReader(path)
    got = {_md5(r.read_extents(f.extents, f.size)) for f in res.files if f.status == "carved"}
    for name in ("foto_0.jpg", "foto_1.jpg", "foto_2.jpg", "img_0.png", "img_2.png", "relatorio.docx"):
        assert _md5(originals[name]) in got, name


def test_corrupted_boot_sector_uses_backup(fixture_image):
    path = fixture_image("exfat.img")
    with open(path, "r+b") as fh:
        fh.write(b"\0" * 512)
    res, out = _recovered(path)
    assert res.volumes and "exFAT" in res.volumes[0]
    assert "DCIM/Camera/foto_2.jpg" in out
