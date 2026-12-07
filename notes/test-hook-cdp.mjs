// Check hook presence + end-to-end: dispatch a real CDP mousedown at a point
// and see whether the window moves (the hook sends SC_MOVE which enters the
// native move loop tracking the real cursor).
import WebSocket from 'ws';
import { execSync } from 'node:child_process';

const x = Number(process.argv[2]);
const y = Number(process.argv[3]);

const state = () => {
  try {
    return execSync(`powershell -NoProfile -File D:/D/deepseek-harness-2026-11-14-21-23-03/notes/get-rect.ps1`, { encoding: 'utf8' }).trim();
  } catch (e) { return 'ERR'; }
};

const res = await fetch('http://127.0.0.1:9222/json');
const targets = await res.json();
const page = targets.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:3000'));
if (!page) { console.log('PAGE_NOT_FOUND'); process.exit(1); }

const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const send = (method, params) => new Promise((resolve) => {
  const mid = ++id;
  pending.set(mid, resolve);
  ws.send(JSON.stringify({ id: mid, method, params }));
});
ws.on('message', (data) => {
  const msg = JSON.parse(data.toString());
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg.result); pending.delete(msg.id); }
});
await new Promise((r) => ws.once('open', r));

const hook = await send('Runtime.evaluate', { expression: `JSON.stringify({ hookFlag: !!window.__dshShellDragHook, shell: typeof window.dshDesktopShell, startDrag: typeof window.dshDesktopShell?.startWindowDrag })`, returnByValue: true });
console.log('hook state:', hook.result?.value);

const before = state();
console.log('window before:', before);

await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
await new Promise((r) => setTimeout(r, 400));
// move the real cursor while the move loop is (hopefully) active
execSync(`powershell -NoProfile -Command "Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class M { [DllImport(\\"user32.dll\\")] public static extern bool SetCursorPos(int x, int y); }'; [M]::SetCursorPos(${x} - 60, ${y} + 80)"`);
await new Promise((r) => setTimeout(r, 400));
execSync(`powershell -NoProfile -Command "Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class M { [DllImport(\\"user32.dll\\")] public static extern void mouse_event(uint f, uint dx, uint dy, uint d, UIntPtr e); }'; [M]::mouse_event(4,0,0,0,[UIntPtr]::Zero)"`);
await new Promise((r) => setTimeout(r, 400));
const after = state();
console.log('window after: ', after);

ws.close();
process.exit(0);
