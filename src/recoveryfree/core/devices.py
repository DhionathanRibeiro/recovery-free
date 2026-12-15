"""Lista os dispositivos de armazenamento disponíveis (HDs, SSDs, cartões SD,
pendrives) no Windows, Linux e macOS."""
from __future__ import annotations

import json
import os
import plistlib
import subprocess
import sys
from dataclasses import dataclass


@dataclass
class Device:
    path: str               # caminho para leitura bruta
    name: str               # nome amigável
    size: int
    kind: str               # "removable" | "disk" | "volume" | "image"
    fs: str = ""
    mount: str = ""
    parent: str = ""        # para volumes: disco físico de origem

    @property
    def icon(self) -> str:
        return {"removable": "sd", "disk": "hdd", "volume": "volume", "image": "image"}.get(self.kind, "hdd")


def _run(cmd, timeout=15) -> str:
    try:
        kw = {}
        if sys.platform == "win32":
            kw["creationflags"] = 0x08000000  # CREATE_NO_WINDOW
        return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, **kw).stdout
    except (OSError, subprocess.SubprocessError):
        return ""


# ------------------------------------------------------------------ Windows
def _windows_devices() -> list[Device]:
    import ctypes
    from ctypes import wintypes

    from .reader import SafeReader

    k32 = ctypes.windll.kernel32
    devs: list[Device] = []
    buf = ctypes.create_unicode_buffer(512)
    k32.GetLogicalDriveStringsW(512, buf)
    letters = [d for d in buf[:].split("\x00") if d]
    for root in letters:
        dtype = k32.GetDriveTypeW(root)
        if dtype not in (2, 3):  # removível ou fixo
            continue
        label = ctypes.create_unicode_buffer(261)
        fsname = ctypes.create_unicode_buffer(261)
        ok = k32.GetVolumeInformationW(root, label, 261, None, None, None, fsname, 261)
        fs = fsname.value if ok else "RAW (danificado)"
        letter = root[0]
        path = f"\\\\.\\{letter}:"
        size = 0
        free = ctypes.c_ulonglong(0)
        total = ctypes.c_ulonglong(0)
        if k32.GetDiskFreeSpaceExW(root, None, ctypes.byref(total), ctypes.byref(free)):
            size = total.value
        else:
            try:
                with SafeReader(path) as r:
                    size = r.size
            except OSError:
                pass
        kind = "removable" if dtype == 2 else "volume"
        nm = label.value or ("Disco removível" if dtype == 2 else "Disco local")
        devs.append(Device(path, f"{nm} ({letter}:)", size, kind, fs, root))
    # discos físicos (exigem administrador)
    info = {}
    out = _run(["powershell", "-NoProfile", "-Command",
                "Get-Disk | Select-Object Number,FriendlyName,Size,BusType | ConvertTo-Json"])
    try:
        data = json.loads(out) if out.strip() else []
        if isinstance(data, dict):
            data = [data]
        for d in data:
            info[int(d.get("Number"))] = d
    except (ValueError, TypeError):
        pass
    for i in range(32):
        path = f"\\\\.\\PhysicalDrive{i}"
        try:
            with SafeReader(path) as r:
                size = r.size
        except OSError:
            if i in info:
                size = int(info[i].get("Size") or 0)
            else:
                continue
        d = info.get(i, {})
        bus = str(d.get("BusType", ""))
        name = d.get("FriendlyName") or f"Disco físico {i}"
        kind = "removable" if bus in ("7", "USB", "SD", "12", "MMC", "13") else "disk"
        devs.append(Device(path, f"{name} (Disco {i})", size, kind, "", ""))
    return devs


# -------------------------------------------------------------------- Linux
def _linux_devices() -> list[Device]:
    mounts = {}
    try:
        with open("/proc/mounts") as fh:
            for line in fh:
                p = line.split()
                if p[0].startswith("/dev/"):
                    mounts[p[0]] = (p[1].replace("\\040", " "), p[2])
    except OSError:
        pass
    devs = []
    base = "/sys/block"
    if not os.path.isdir(base):
        return devs

    def rd(p, default=""):
        try:
            with open(p) as fh:
                return fh.read().strip()
        except OSError:
            return default

    for name in sorted(os.listdir(base)):
        if name.startswith(("loop", "ram", "zram", "dm-", "sr", "md", "nbd")):
            continue
        size = int(rd(f"{base}/{name}/size", "0") or 0) * 512
        if size == 0:
            continue
        removable = rd(f"{base}/{name}/removable") == "1" or name.startswith("mmcblk")
        vendor = rd(f"{base}/{name}/device/vendor")
        if vendor.startswith("0x"):
            vendor = ""
        model = (vendor + " " + rd(f"{base}/{name}/device/model")).strip()
        if name.startswith("mmcblk"):
            model = model or "Cartão SD"
        kind = "removable" if removable else "disk"
        devs.append(Device(f"/dev/{name}", f"{model or 'Disco'} ({name})", size, kind))
        for sub in sorted(os.listdir(f"{base}/{name}")):
            if not sub.startswith(name):
                continue
            psize = int(rd(f"{base}/{name}/{sub}/size", "0") or 0) * 512
            m, fs = mounts.get(f"/dev/{sub}", ("", ""))
            label = os.path.basename(m) if m else sub
            devs.append(Device(f"/dev/{sub}", f"{label} ({sub})", psize, "volume", fs, m, f"/dev/{name}"))
    return devs


# -------------------------------------------------------------------- macOS
def _mac_devices() -> list[Device]:
    out = _run(["diskutil", "list", "-plist"])
    devs = []
    try:
        pl = plistlib.loads(out.encode())
    except Exception:
        return devs
    for d in pl.get("AllDisksAndPartitions", []):
        ident = d.get("DeviceIdentifier", "")
        info_raw = _run(["diskutil", "info", "-plist", ident])
        try:
            info = plistlib.loads(info_raw.encode())
        except Exception:
            info = {}
        if info.get("VirtualOrPhysical") == "Virtual":
            continue
        removable = info.get("Removable") or info.get("RemovableMedia") or info.get("Ejectable")
        name = info.get("MediaName") or ident
        devs.append(Device(f"/dev/r{ident}", f"{name} ({ident})", d.get("Size", 0),
                           "removable" if removable else "disk"))
        for p in d.get("Partitions", []):
            pid = p.get("DeviceIdentifier", "")
            devs.append(Device(f"/dev/r{pid}", f"{p.get('VolumeName') or pid} ({pid})", p.get("Size", 0),
                               "volume", p.get("Content", ""), p.get("MountPoint", ""), f"/dev/r{ident}"))
    return devs


def list_devices() -> list[Device]:
    try:
        if sys.platform == "win32":
            return _windows_devices()
        if sys.platform == "darwin":
            return _mac_devices()
        return _linux_devices()
    except Exception:
        return []


def is_admin() -> bool:
    try:
        if sys.platform == "win32":
            import ctypes
            return bool(ctypes.windll.shell32.IsUserAnAdmin())
        return os.geteuid() == 0
    except Exception:
        return False
