// Try several native ways to start a window move on a top-level HWND.
// Usage: node test-scmove.mjs <hwndDecimal> <method> <screenX> <screenY>
//   method: scmove | scmovePt | nclb
import koffi from 'koffi';

const user32 = koffi.load('user32.dll');
const SendMessageW = user32.func('__stdcall', 'SendMessageW', 'long', ['uint64', 'uint32', 'uint64', 'int64']);
const PostMessageW = user32.func('__stdcall', 'PostMessageW', 'int', ['uint64', 'uint32', 'uint64', 'int64']);

const hwnd = BigInt(process.argv[2]);
const method = process.argv[3] || 'scmove';
const sx = Number(process.argv[4] || 0);
const sy = Number(process.argv[5] || 0);

const WM_SYSCOMMAND = 0x0112;
const SC_MOVE = 0xf010;
const HTCAPTION = 2;
const WM_NCLBUTTONDOWN = 0x00a1;
const mkLPARAM = (x, y) => BigInt((y & 0xffff) << 16 | (x & 0xffff));

if (method === 'scmove') {
  console.log('SC_MOVE lParam=0 ->', SendMessageW(hwnd, WM_SYSCOMMAND, BigInt(SC_MOVE | HTCAPTION), 0));
} else if (method === 'scmovePt') {
  console.log('SC_MOVE lParam=pt ->', SendMessageW(hwnd, WM_SYSCOMMAND, BigInt(SC_MOVE | HTCAPTION), mkLPARAM(sx, sy)));
} else if (method === 'nclb') {
  console.log('WM_NCLBUTTONDOWN HTCAPTION ->', SendMessageW(hwnd, WM_NCLBUTTONDOWN, BigInt(HTCAPTION), mkLPARAM(sx, sy)));
} else if (method === 'nclbPost') {
  console.log('PostMessage WM_NCLBUTTONDOWN ->', PostMessageW(hwnd, WM_NCLBUTTONDOWN, BigInt(HTCAPTION), mkLPARAM(sx, sy)));
}
