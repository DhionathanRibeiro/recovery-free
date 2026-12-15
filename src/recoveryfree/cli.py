"""Interface de linha de comando (para usuários avançados e automação).

Exemplos:
    recoveryfree devices
    recoveryfree scan /dev/sdb --out ~/Recuperados --types image,video
    recoveryfree scan E: --quick
    recoveryfree image /dev/sdb cartao.img
    recoveryfree repair foto.jpg --reference foto_boa.jpg
"""
from __future__ import annotations

import argparse
import os
import sys

from . import __version__
from .core.models import human_size


def _norm_source(src: str) -> str:
    if os.name == "nt" and len(src) == 2 and src[1] == ":":
        return f"\\\\.\\{src}"
    return src


def cmd_devices(a):
    from .core.devices import is_admin, list_devices
    devs = list_devices()
    if not devs:
        print("Nenhum dispositivo encontrado.")
    for d in devs:
        print(f"{d.path:28} {human_size(d.size):>10}  {d.kind:9} {d.fs:10} {d.name}")
    if not is_admin():
        print("\nAviso: execute como Administrador/sudo para acessar todos os discos.")


def cmd_scan(a):
    from .core.reader import SafeReader
    from .core.recover import recover_files
    from .core.scanner import Scanner, same_device_warning

    groups = set(a.types.split(",")) if a.types else None
    last = [""]

    def stage(t):
        print(f"\n» {t}")

    def prog(f, t):
        if t != last[0]:
            print(f"\r  {t[:100]:100}", end="", flush=True)
            last[0] = t

    sc = Scanner(_norm_source(a.source), deep=not a.quick, groups=groups, on_stage=stage, on_progress=prog)
    try:
        res = sc.run()
    except KeyboardInterrupt:
        sc.cancel()
        return 1
    print(f"\n\nConcluído em {res.seconds:.1f}s — {len(res.files)} arquivos encontrados.")
    if res.bad_sectors:
        print(f"Atenção: {res.bad_sectors} setores ilegíveis (dispositivo com defeito físico?)")
    files = res.files
    if a.deleted_only:
        files = [f for f in files if f.status != "existing"]
    for f in files[: a.list]:
        print(f"  [{f.status:8}] {human_size(f.size):>9}  {f.full_path}")
    if len(files) > a.list:
        print(f"  … e mais {len(files) - a.list}")
    if a.out:
        if same_device_warning(sc.source, a.out):
            print("ERRO: a pasta de destino está no mesmo dispositivo que está sendo recuperado. "
                  "Escolha outro disco para não sobrescrever seus arquivos.")
            return 2
        with SafeReader(sc.source) as r:
            rep = recover_files(r, files, a.out,
                                progress=lambda f, t: print(f"\r  Salvando {f * 100:5.1f}% {t[:70]:70}", end=""))
        print(f"\n{rep.ok} arquivos salvos em {a.out} ({human_size(rep.bytes_written)}). Falhas: {rep.failed}")
    return 0


def cmd_image(a):
    from .core.imaging import create_image
    r = create_image(_norm_source(a.source), a.dest,
                     progress=lambda f, t: print(f"\r  {f * 100:5.1f}% {t}", end="", flush=True))
    print(f"\nImagem criada: {a.dest} — setores ilegíveis: {r['bad_sectors']}")
    return 0


def cmd_repair(a):
    from . import repair
    code = 0
    for path in a.files:
        d = repair.diagnose(path)
        print(f"\n{path} — {d.label}")
        if d.healthy:
            print("  ✔ Nenhum problema encontrado.")
            continue
        for p in d.problems:
            print(f"  ✖ {p}")
        r = repair.repair(path, a.out, a.reference)
        for act in r.actions:
            print(f"  → {act}")
        if r.ok:
            print(f"  ✔ Salvo em: {r.output}")
        else:
            code = 1
        for e in r.extra_outputs:
            print(f"  + Extra: {e}")
    return code


def main(argv=None):
    p = argparse.ArgumentParser(prog="recoveryfree", description="Fenec Recovery — recuperação e reparo de arquivos")
    p.add_argument("--version", action="version", version=__version__)
    sub = p.add_subparsers(dest="cmd")
    sub.add_parser("devices", help="lista discos, cartões SD e pendrives")
    s = sub.add_parser("scan", help="procura arquivos apagados/perdidos")
    s.add_argument("source", help="dispositivo (ex.: /dev/sdb, E:) ou arquivo de imagem")
    s.add_argument("--quick", action="store_true", help="somente verificação rápida (sem assinatura)")
    s.add_argument("--types", help="image,raw,video,audio,document,archive")
    s.add_argument("--out", help="pasta onde salvar os arquivos encontrados")
    s.add_argument("--deleted-only", action="store_true", help="somente apagados/perdidos")
    s.add_argument("--list", type=int, default=50, help="quantos itens listar")
    i = sub.add_parser("image", help="cria uma imagem .img de um disco/cartão (com defeito)")
    i.add_argument("source")
    i.add_argument("dest")
    r = sub.add_parser("repair", help="repara arquivos corrompidos (JPEG, PNG, GIF, PDF, DOCX/XLSX/PPTX, ZIP, MP4/MOV)")
    r.add_argument("files", nargs="+")
    r.add_argument("--reference", help="arquivo de referência (mesma câmera/aparelho) para cabeçalhos destruídos")
    r.add_argument("--out", help="pasta de saída (padrão: mesma pasta do arquivo)")
    a = p.parse_args(argv)
    cmds = {"devices": cmd_devices, "scan": cmd_scan, "image": cmd_image, "repair": cmd_repair}
    if not a.cmd:
        p.print_help()
        return 0
    try:
        return cmds[a.cmd](a) or 0
    except OSError as e:
        print(f"Erro: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
