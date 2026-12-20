import http from 'node:http';
import net from 'node:net';
import { APP_URL } from './config.mjs';

// 纯 Node 就绪探测，不依赖 Electron，可独立测试或复用。
export function waitForServer(timeoutMs) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const probe = () => {
      const req = http.get(APP_URL, (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          if (body.length < 6000) body += chunk;
        });
        res.on('end', () => {
          // Express listening on :3000 is not enough: until the dsh web child
          // prints its launch token the proxy can answer with a bare
          // "unauthorized" or a proxy-error page. Only treat a real HTML app
          // shell as ready so the first window load never lands on those pages.
          const looksLikeApp = res.statusCode === 200 && body.length > 1500 && /<html|<!doctype html/i.test(body);
          if (looksLikeApp) {
            resolve(res.statusCode || 200);
          } else if (Date.now() - startedAt > timeoutMs) {
            reject(new Error(`server did not become ready within ${timeoutMs / 1000}s at ${APP_URL}`));
          } else {
            setTimeout(probe, 500);
          }
        });
      });
      req.on('error', () => {
        if (Date.now() - startedAt > timeoutMs) {
          reject(new Error(`server did not become ready within ${timeoutMs / 1000}s at ${APP_URL}`));
        } else {
          setTimeout(probe, 500);
        }
      });
    };
    probe();
  });
}

// The Express proxy on :3000 answers as soon as it listens, but the dsh web UI
// on :3080 is spawned asynchronously and can take several more seconds. Loading
// the window before :3080 accepts connections shows the proxy's
// "deepseek harness proxy error: connect ECONNREFUSED 127.0.0.1:3080" page.
export function waitForDshWeb(port, timeoutMs) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const probe = () => {
      const socket = net.connect({ host: '127.0.0.1', port });
      socket.setTimeout(1500);
      socket.once('connect', () => {
        socket.destroy();
        resolve(true);
      });
      const retry = () => {
        socket.destroy();
        if (Date.now() - startedAt > timeoutMs) {
          reject(new Error(`dsh web did not become ready within ${timeoutMs / 1000}s at 127.0.0.1:${port}`));
        } else {
          setTimeout(probe, 400);
        }
      };
      socket.once('error', retry);
      socket.once('timeout', retry);
    };
    probe();
  });
}
