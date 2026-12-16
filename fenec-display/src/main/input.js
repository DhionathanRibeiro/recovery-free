// Mouse e teclado no computador acessado, sem módulos nativos para compilar.
//
//   Windows: um ajudante em C# (compilado pelo próprio PowerShell do Windows) que chama SendInput.
//   macOS:   um ajudante em JavaScript for Automation que posta eventos CGEvent
//            (pede a permissão de Acessibilidade na primeira vez).
//   Linux:   xdotool (X11). No Wayland o controle depende do XWayland.
//
// Os ajudantes ficam abertos durante a sessão e recebem um comando por linha na entrada padrão.
'use strict';

const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { KEYS, WIN_VK } = require('./keymap');

const WIN_HELPER = String.raw`
using System;
using System.Runtime.InteropServices;

public static class FenecInput {
  [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)] struct UNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public UNION u; }

  [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, INPUT[] inputs, int size);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);

  static void Send(INPUT i) { SendInput(1, new INPUT[] { i }, Marshal.SizeOf(typeof(INPUT))); }

  static void Mouse(uint flags, int data) {
    INPUT i = new INPUT(); i.type = 0; i.u.mi.dwFlags = flags; i.u.mi.mouseData = unchecked((uint)data); Send(i);
  }

  static void Key(ushort scan, bool ext, bool up) {
    INPUT i = new INPUT(); i.type = 1; i.u.ki.wScan = scan;
    i.u.ki.dwFlags = 0x0008u | (ext ? 0x0001u : 0u) | (up ? 0x0002u : 0u); Send(i);
  }

  static void Vk(ushort vk, bool up) {
    INPUT i = new INPUT(); i.type = 1; i.u.ki.wVk = vk; i.u.ki.dwFlags = up ? 0x0002u : 0u; Send(i);
  }

  static readonly uint[] DOWN = { 0x0002, 0x0020, 0x0008, 0x0080, 0x0080 };
  static readonly uint[] UP = { 0x0004, 0x0040, 0x0010, 0x0100, 0x0100 };

  public static void Run() {
    try { if (!SetProcessDpiAwarenessContext(new IntPtr(-4))) SetProcessDPIAware(); } catch { try { SetProcessDPIAware(); } catch { } }
    Console.Out.WriteLine("ready"); Console.Out.Flush();
    string line;
    while ((line = Console.In.ReadLine()) != null) {
      try {
        string[] p = line.Split(' ');
        switch (p[0]) {
          case "m": SetCursorPos(int.Parse(p[1]), int.Parse(p[2])); break;
          case "d": case "u": {
            int b = int.Parse(p[1]); if (b < 0 || b > 4) break;
            int x = b == 3 ? 1 : b == 4 ? 2 : 0;
            Mouse(p[0] == "d" ? DOWN[b] : UP[b], x); break;
          }
          case "w": Mouse(0x0800, int.Parse(p[1])); break;
          case "h": Mouse(0x1000, int.Parse(p[1])); break;
          case "k": Key(ushort.Parse(p[1]), p[2] == "1", p[3] == "1"); break;
          case "v": Vk(ushort.Parse(p[1]), p[2] == "1"); break;
        }
      } catch { }
    }
  }
}
`;

const WIN_PS1 = `$ErrorActionPreference = 'Stop'
$src = Get-Content -Raw -LiteralPath $args[0]
Add-Type -TypeDefinition $src -Language CSharp
[FenecInput]::Run()
`;

const MAC_JXA = String.raw`
ObjC.import('Cocoa');
ObjC.import('CoreGraphics');
function run() {
  var fh = $.NSFileHandle.fileHandleWithStandardInput;
  var buf = '';
  var pos = { x: 0, y: 0 };
  var held = [false, false, false];
  var post = function (ev) { if (ev) $.CGEventPost($.kCGHIDEventTap, ev); };
  var TYPES = { d: [1, 25, 3], u: [2, 26, 4] };
  var DRAG = [6, 27, 7];
  var handle = function (line) {
    var p = line.split(' ');
    var c = p[0];
    if (c === 'm') {
      pos = { x: Number(p[1]), y: Number(p[2]) };
      var t = held[0] ? DRAG[0] : held[2] ? DRAG[2] : held[1] ? DRAG[1] : 5;
      var b = held[2] ? 1 : held[1] ? 2 : 0;
      post($.CGEventCreateMouseEvent($(), t, $.CGPointMake(pos.x, pos.y), b));
    } else if (c === 'd' || c === 'u') {
      var i = Number(p[1]);
      if (i < 0 || i > 2) return;
      held[i] = c === 'd';
      var btn = i === 0 ? 0 : i === 2 ? 1 : 2;
      post($.CGEventCreateMouseEvent($(), TYPES[c][i], $.CGPointMake(pos.x, pos.y), btn));
    } else if (c === 'w') {
      try { post($.CGEventCreateScrollWheelEvent2($(), 0, 2, Number(p[1]), Number(p[2]), 0)); } catch (e) {}
    } else if (c === 'k') {
      post($.CGEventCreateKeyboardEvent($(), Number(p[1]), p[2] === '1'));
    }
  };
  console.log('ready');
  while (true) {
    var data = fh.availableData;
    if (!data || data.length === 0) break;
    buf += $.NSString.alloc.initWithDataEncoding(data, $.NSUTF8StringEncoding).js;
    var n;
    while ((n = buf.indexOf('\n')) >= 0) {
      var line = buf.slice(0, n);
      buf = buf.slice(n + 1);
      try { handle(line); } catch (e) {}
    }
  }
}
`;

class Input {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.proc = null;
    this.down = new Set(); // teclas e botões pressionados, para soltar tudo ao fim da sessão
    this.wheelAcc = { x: 0, y: 0 };
    this.lastMove = null;
    this.moveTimer = null;
    this.error = null;
  }

  /** Abre o ajudante do sistema (uma vez por sessão). */
  start() {
    if (this.proc && !this.proc.killed && this.proc.exitCode === null) return;
    const p = process.platform;
    try {
      if (p === 'win32') {
        fs.mkdirSync(this.dataDir, { recursive: true });
        const cs = path.join(this.dataDir, 'fenec-input.cs');
        const ps1 = path.join(this.dataDir, 'fenec-input.ps1');
        fs.writeFileSync(cs, WIN_HELPER);
        fs.writeFileSync(ps1, WIN_PS1);
        this.proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ps1, cs], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
      } else if (p === 'darwin') {
        const js = path.join(this.dataDir, 'fenec-input.js');
        fs.mkdirSync(this.dataDir, { recursive: true });
        fs.writeFileSync(js, MAC_JXA);
        this.proc = spawn('osascript', ['-l', 'JavaScript', js], { stdio: ['pipe', 'pipe', 'pipe'] });
      } else {
        const ok = spawnSync('xdotool', ['version'], { timeout: 3000 }).status === 0;
        if (!ok) {
          this.error = 'Instale o xdotool para controlar este computador (ex.: sudo apt install xdotool).';
          return;
        }
        this.proc = null; // no Linux cada comando é um xdotool curto (veja _x)
        this.linux = true;
        return;
      }
      this.proc.stdin.on('error', () => {});
      this.proc.stderr.on('data', (d) => {
        const msg = String(d).trim();
        if (msg && msg !== 'ready') this.error = msg.slice(0, 300);
      });
      this.proc.on('exit', () => (this.proc = null));
    } catch (err) {
      this.error = err.message;
    }
  }

  _w(line) {
    if (!this.proc || !this.proc.stdin.writable) this.start();
    this.proc?.stdin.write(`${line}\n`);
  }

  _x(args) {
    const child = spawn('xdotool', args, { stdio: 'ignore' });
    child.on('error', () => {});
  }

  /** Posição absoluta em coordenadas do sistema (pixels físicos no Windows/Linux, pontos no macOS). */
  move(x, y) {
    x = Math.round(x);
    y = Math.round(y);
    if (this.linux) {
      // Junta movimentos: no máximo um xdotool a cada 12 ms.
      this.lastMove = [x, y];
      if (!this.moveTimer)
        this.moveTimer = setTimeout(() => {
          this.moveTimer = null;
          const [mx, my] = this.lastMove;
          this._x(['mousemove', String(mx), String(my)]);
        }, 12);
      return;
    }
    this._w(`m ${x} ${y}`);
  }

  button(b, isDown) {
    b = Math.max(0, Math.min(4, b | 0));
    if (isDown) this.down.add(`b${b}`);
    else this.down.delete(`b${b}`);
    if (this.linux) {
      const xb = [1, 2, 3, 8, 9][b];
      if (this.moveTimer) {
        clearTimeout(this.moveTimer);
        this.moveTimer = null;
        const [mx, my] = this.lastMove;
        this._x(['mousemove', String(mx), String(my), isDown ? 'mousedown' : 'mouseup', String(xb)]);
        return;
      }
      return this._x([isDown ? 'mousedown' : 'mouseup', String(xb)]);
    }
    this._w(`${isDown ? 'd' : 'u'} ${b}`);
  }

  /** dx/dy em pixels, como o navegador entrega (positivo = para baixo / para a direita). */
  wheel(dx, dy) {
    if (process.platform === 'darwin') return this._w(`w ${Math.round(-dy)} ${Math.round(-dx)}`);
    if (process.platform === 'win32') {
      if (dy) this._w(`w ${Math.round(-dy * 1.2)}`);
      if (dx) this._w(`h ${Math.round(dx * 1.2)}`);
      return;
    }
    // Linux: cliques de roda (4/5 vertical, 6/7 horizontal) a cada ~100 px.
    this.wheelAcc.y += dy;
    this.wheelAcc.x += dx;
    const steps = (v) => Math.trunc(v / 100);
    const sy = steps(this.wheelAcc.y);
    const sx = steps(this.wheelAcc.x);
    if (sy) {
      this.wheelAcc.y -= sy * 100;
      this._x(['click', '--repeat', String(Math.min(10, Math.abs(sy))), sy > 0 ? '5' : '4']);
    }
    if (sx) {
      this.wheelAcc.x -= sx * 100;
      this._x(['click', '--repeat', String(Math.min(10, Math.abs(sx))), sx > 0 ? '7' : '6']);
    }
  }

  key(code, isDown) {
    const k = KEYS.get(code);
    if (!k && !WIN_VK[code]) return;
    if (isDown) this.down.add(code);
    else this.down.delete(code);
    const p = process.platform;
    if (p === 'win32') {
      if (k && k.win != null) return this._w(`k ${k.win & 0xff} ${k.win & 0xe000 ? 1 : 0} ${isDown ? 0 : 1}`);
      if (WIN_VK[code]) return this._w(`v ${WIN_VK[code]} ${isDown ? 0 : 1}`);
      return;
    }
    if (p === 'darwin') {
      if (k && k.mac != null) this._w(`k ${k.mac} ${isDown ? 1 : 0}`);
      return;
    }
    if (k && k.linux != null) this._x([isDown ? 'keydown' : 'keyup', String(k.linux + 8)]);
  }

  /** Solta tudo o que ficou pressionado (sessão caiu no meio de um Ctrl, por exemplo). */
  releaseAll() {
    for (const k of [...this.down]) {
      if (k.startsWith('b') && /^b\d$/.test(k)) this.button(Number(k.slice(1)), false);
      else this.key(k, false);
    }
    this.down.clear();
  }

  stop() {
    this.releaseAll();
    if (this.proc) {
      try {
        this.proc.stdin.end();
        this.proc.kill();
      } catch {}
      this.proc = null;
    }
  }
}

module.exports = { Input };
