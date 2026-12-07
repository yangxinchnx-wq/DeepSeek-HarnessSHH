// Call startWindowDrag() directly from the page, then move the real cursor.
// If the window follows, the bridge+main SC_MOVE path works and the break is
// in the mousedown listener; if not, the break is in main/koffi.
import WebSocket from 'ws';
import { execSync } from 'node:child_process';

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

const rect = () => execSync('powershell -NoProfile -File D:/D/deepseek-harness-2026-11-14-21-23-03/notes/get-rect.ps1', { encoding: 'utf8' }).trim();
console.log('before:', rect());

// park the cursor somewhere harmless, then trigger the drag
execSync('powershell -NoProfile -Command "Add-Type \'using System; using System.Runtime.InteropServices; public class M { [DllImport(\\"user32.dll\\")] public static extern bool SetCursorPos(int x, int y); }\'" 2>$null');
execSync(`powershell -NoProfile -Command "[System.Reflection.Assembly]::LoadWithPartialName('System.Windows.Forms') | Out-Null; [System.Windows.Forms.Cursor]::Position = '960,600'"`);

// This evaluate call BLOCKS until the move loop ends, so run it and keep the WS alive.
const dragPromise = send('Runtime.evaluate', { expression: `window.dshDesktopShell.startWindowDrag(); 'returned'`, returnByValue: true, awaitPromise: false });

// give the move loop a moment to engage, then drag the real cursor downward
await new Promise((r) => setTimeout(r, 600));
execSync(`powershell -NoProfile -Command "[System.Reflection.Assembly]::LoadWithPartialName('System.Windows.Forms') | Out-Null; [System.Windows.Forms.Cursor]::Position = '900,700'"`);
await new Promise((r) => setTimeout(r, 300));
execSync(`powershell -NoProfile -Command "[System.Reflection.Assembly]::LoadWithPartialName('System.Windows.Forms') | Out-Null; [System.Windows.Forms.Cursor]::Position = '840,800'"`);
await new Promise((r) => setTimeout(r, 300));
console.log('mid-drag:', rect());

// release the (real) left button to close the move loop
execSync(`powershell -NoProfile -Command "Add-Type 'using System; public class E { [DllImport(\\"user32.dll\\")] public static extern void mouse_event(uint f, uint dx, uint dy, uint d, UIntPtr e); }'; [E]::mouse_event(4,0,0,0,[UIntPtr]::Zero)"`);
const result = await dragPromise;
console.log('evaluate result:', result.result?.value ?? JSON.stringify(result));
await new Promise((r) => setTimeout(r, 400));
console.log('after: ', rect());
ws.close();
process.exit(0);
