import gzip
import os
import shutil
import sys

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "src"))
FIX = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures")


@pytest.fixture
def fixture_image(tmp_path):
    def _get(name):
        out = tmp_path / name
        with gzip.open(os.path.join(FIX, name + ".gz"), "rb") as src, open(out, "wb") as dst:
            shutil.copyfileobj(src, dst)
        return str(out)
    return _get


@pytest.fixture
def originals():
    d = os.path.join(FIX, "originais")
    return {f: open(os.path.join(d, f), "rb").read() for f in os.listdir(d)}
