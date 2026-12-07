// Screenshot of the live shell page -> notes/perf-probe/shot.png
import fs from 'node:fs';
import { connectPage } from './cdp-lib.mjs';
const cdp = await connectPage();
await cdp.send('Page.enable');
const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(process.argv[2] || 'notes/perf-probe/shot.png', Buffer.from(data, 'base64'));
const diag = await cdp.evaluate(`JSON.stringify({ readyState: document.readyState, moduleLoader: !!window.__ModuleLoader__, root: !!document.getElementById('root'), rootChildren: document.getElementById('root') ? document.getElementById('root').children.length : -1, bodyChildren: document.body.children.length, bodyHtmlHead: document.body.innerHTML.slice(0, 300) })`);
console.log(diag);
cdp.close();
process.exit(0);
