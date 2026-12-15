#!/usr/bin/env bash
# Regenera as imagens de teste (precisa de Linux com root, dosfstools, mtools,
# exfatprogs, exfat-fuse, ntfs-3g, ffmpeg e Python com Pillow).
set -euo pipefail
cd "$(dirname "$0")/fixtures"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
python3 - "$W" <<'PY'
import sys, random, zipfile
from PIL import Image
w = sys.argv[1]; random.seed(7)
for i in range(3):
    im = Image.new("RGB", (64, 48), (i * 80, 120, 200 - i * 60))
    for _ in range(200):
        im.putpixel((random.randrange(64), random.randrange(48)), (random.randrange(256),) * 3)
    im.save(f"{w}/foto_{i}.jpg", quality=85)
    im.save(f"{w}/img_{i}.png")
with zipfile.ZipFile(f"{w}/relatorio.docx", "w", zipfile.ZIP_DEFLATED) as z:
    z.writestr("[Content_Types].xml", "<Types/>")
    z.writestr("word/document.xml", "<w:document><w:body><w:p><w:r><w:t>Teste</w:t></w:r></w:p></w:body></w:document>")
open(f"{w}/nota.txt", "w").write("arquivo de texto de teste\n" * 40)
PY
mkdir -p originais; cp "$W"/*.jpg "$W"/*.png "$W"/*.docx "$W"/*.txt originais/
M=$W/mnt; mkdir -p "$M"
# FAT32
truncate -s 34M fat32.img; mkfs.vfat -F 32 -n CAMERA fat32.img >/dev/null
export MTOOLS_SKIP_CHECK=1
mmd -i fat32.img ::DCIM; mmd -i fat32.img ::DCIM/100CANON
mcopy -i fat32.img "$W"/foto_*.jpg ::DCIM/100CANON/
mcopy -i fat32.img "$W"/img_*.png "$W"/relatorio.docx "$W"/nota.txt ::/
mdel -i fat32.img ::DCIM/100CANON/foto_1.jpg ::/relatorio.docx
# exFAT
truncate -s 8M exfat.img; mkfs.exfat -L SDCARD exfat.img >/dev/null
L=$(losetup -f --show exfat.img); mount.exfat-fuse "$L" "$M"
mkdir -p "$M/DCIM/Camera"; cp "$W"/foto_*.jpg "$M/DCIM/Camera/"; cp "$W"/img_*.png "$W"/relatorio.docx "$M/"
rm "$M/DCIM/Camera/foto_2.jpg" "$M/img_1.png"; sync; fusermount -u "$M"; losetup -d "$L"
# NTFS
truncate -s 8M ntfs.img; mkntfs -F -Q -L HD ntfs.img >/dev/null 2>&1
ntfs-3g ntfs.img "$M"; mkdir -p "$M/Documentos/Fotos"
cp "$W"/foto_*.jpg "$M/Documentos/Fotos/"; cp "$W"/img_*.png "$W"/relatorio.docx "$W"/nota.txt "$M/Documentos/"
rm "$M/Documentos/Fotos/foto_0.jpg" "$M/Documentos/nota.txt"; sync; fusermount -u "$M"
# vídeos (referência + gravação interrompida, sem o índice moov)
ffmpeg -loglevel error -y -f lavfi -i testsrc=size=160x120:rate=15 -f lavfi -i sine=f=440 -t 2 \
  -c:v libx264 -g 15 -pix_fmt yuv420p -c:a aac ref.mp4
ffmpeg -loglevel error -y -f lavfi -i mandelbrot=size=160x120:rate=15 -f lavfi -i sine=f=300 -t 4 \
  -c:v libx264 -g 15 -pix_fmt yuv420p -c:a aac "$W/full.mp4"
python3 -c "import sys;d=open(sys.argv[1],'rb').read();open('interrompido.mp4','wb').write(d[:d.find(b'moov')-4])" "$W/full.mp4"
gzip -9 -f fat32.img exfat.img ntfs.img
