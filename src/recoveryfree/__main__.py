"""Ponto de entrada: abre a interface gráfica; com argumentos, usa a linha de comando."""
import sys


def main():
    if len(sys.argv) > 1 and sys.argv[1] in ("devices", "scan", "image", "repair", "-h", "--help", "--version"):
        from .cli import main as cli_main
        sys.exit(cli_main())
    from .gui.app import run
    sys.exit(run())


if __name__ == "__main__":
    main()
