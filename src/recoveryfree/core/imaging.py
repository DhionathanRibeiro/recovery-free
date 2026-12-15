"""Criação de imagem (cópia setor a setor) de um disco ou cartão.

Quando o cartão SD/HD está falhando, cada leitura pode piorar o estado dele.
O mais seguro é copiá-lo UMA vez para um arquivo .img e fazer toda a
recuperação a partir dessa imagem. Setores ilegíveis são preenchidos com
zeros e registrados em um arquivo .log.
"""
from __future__ import annotations

import time

from .reader import SafeReader


def create_image(source: str, dest: str, progress=None, cancel=None, block: int = 4 * 1024 * 1024,
                 on_stats=None) -> dict:
    """Copia `source` para `dest`. `on_stats(copiado, total, bytes_por_s, segundos_restantes, setores_ruins)`
    é opcional e recebe os números crus (a interface formata do seu jeito)."""
    r = SafeReader(source)
    total = r.size
    if not total:
        r.close()
        raise OSError("Não foi possível determinar o tamanho do dispositivo.")
    t0 = time.time()
    pos = 0
    with open(dest, "wb") as out:
        while pos < total:
            if cancel and cancel.is_set():
                break
            n = min(block, total - pos)
            data = r.read(pos, n)
            if len(data) < n:
                data += b"\0" * (n - len(data))
            out.write(data)
            pos += n
            el = max(time.time() - t0, 0.001)
            speed = pos / el
            eta = (total - pos) / speed if speed else 0
            if on_stats:
                on_stats(pos, total, speed, eta, len(r.bad_sectors))
            if progress:
                progress(pos / total, f"{pos / 1e9:.2f} de {total / 1e9:.2f} GB — "
                                      f"{speed / 1e6:.1f} MB/s — faltam {int(eta // 60)} min {int(eta % 60)} s — "
                                      f"setores ruins: {len(r.bad_sectors)}")
    bad = list(r.bad_sectors)
    r.close()
    with open(dest + ".log", "w", encoding="utf-8") as lg:
        lg.write(f"Origem: {source}\nTamanho: {total} bytes\nCopiado: {pos} bytes\n")
        lg.write(f"Setores ilegíveis (preenchidos com zeros): {len(bad)}\n")
        for s in bad:
            lg.write(f"{s}\n")
    return {"copied": pos, "total": total, "bad_sectors": len(bad), "complete": pos >= total}
