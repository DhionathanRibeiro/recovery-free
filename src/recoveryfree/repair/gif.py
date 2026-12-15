"""Reparo de GIF: fecha animações cortadas (adiciona o terminador 0x3B)
mantendo todos os quadros completos."""
from __future__ import annotations


def _walk(data: bytes):
    """Devolve (posição do fim do último bloco completo, quadros, terminou?)."""
    if len(data) < 13 or data[:3] != b"GIF":
        return None
    flags = data[10]
    pos = 13
    if flags & 0x80:
        pos += 3 * (2 ** ((flags & 7) + 1))
    good = pos
    frames = 0
    n = len(data)
    while pos < n:
        t = data[pos]
        if t == 0x3B:
            return pos + 1, frames, True
        if t == 0x2C:
            if pos + 10 > n:
                break
            f = data[pos + 9]
            pos += 10
            if f & 0x80:
                pos += 3 * (2 ** ((f & 7) + 1))
            pos += 1
            img = True
        elif t == 0x21:
            pos += 2
            img = False
        else:
            break
        while pos < n:
            ln = data[pos]
            pos += 1 + ln
            if ln == 0:
                break
        if pos > n:
            break
        good = pos
        if img:
            frames += 1
    return good, frames, False


def diagnose(data: bytes):
    r = _walk(data)
    if r is None:
        return False, ["Cabeçalho GIF inválido"], False
    end, frames, done = r
    problems = []
    if not done:
        problems.append(f"Animação cortada: {frames} quadro(s) completo(s), terminador ausente")
    elif end < len(data) and data[end:].strip(b"\0"):
        problems.append("Dados extras após o fim do GIF")
    return not problems, problems, False


def repair(data: bytes, reference: bytes | None = None):
    r = _walk(data)
    if r is None:
        return None, ["Cabeçalho GIF inválido — não é possível reparar"], []
    end, frames, done = r
    if frames == 0:
        return None, ["Nenhum quadro completo encontrado"], []
    out = data[:end] + (b"" if done else b"\x3B")
    actions = [f"GIF fechado corretamente com {frames} quadro(s)"] if not done else ["Dados extras removidos"]
    return out, actions, []
