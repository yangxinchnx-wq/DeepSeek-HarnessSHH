// Read-only probe: replicates server.ts boot-guard work (no servers, no writes).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
const root = process.cwd();
const aiBase = path.join(root, 'node_modules', '@deepseek-ai');
const stampPath = path.join(aiBase, '.dsh-boot-sync-stamp.json');
const profilePurge = path.join(os.homedir(), '.dsh', 'profiles', 'web', 'node_modules', 'dsh-purge-community');
const outputRoots = [aiBase, path.join(root,'node_modules','dsh-purge-community'), path.join(root,'node_modules','dsh-harness-community'), path.join(root,'node_modules','dsh-superagent'), profilePurge];
function statTreeEntries(roots){ const out={}; let n=0; const walk=(dir)=>{ let names; try{ names=fs.readdirSync(dir);}catch{return;} for(const name of names){ if(name==='.dsh-boot-sync-stamp.json') continue; const p=path.join(dir,name); let st; try{ st=fs.statSync(p);}catch{continue;} if(st.isDirectory()) walk(p); else { out[p]=`${st.size}:${Math.round(st.mtimeMs)}`; n++; } } }; for(const r of roots){ if(!fs.existsSync(r)) continue; walk(r);} return {out,n}; }
function bootSyncInputHash(rootDir){ const hash=crypto.createHash('sha1'); const addFile=(p)=>{ try{ hash.update(p).update('\0').update(fs.readFileSync(p)); }catch{} }; for(const p of ['src/utils/dsh-upstream-sync.ts','src/utils/dsh-client-patches.ts','server.ts','package.json']) addFile(path.join(rootDir,p)); const walkInputs=(dir)=>{ const out=[]; for(const name of fs.readdirSync(dir)){ const p=path.join(dir,name); const st=fs.statSync(p); if(st.isDirectory()) out.push(...walkInputs(p)); else out.push(p);} return out; }; for(const r of ['vendor/dsh-harness-community','vendor/dsh-superagent','src/utils/upstream-sync-assets']){ if(!fs.existsSync(path.join(rootDir,r))) continue; for(const f of walkInputs(path.join(rootDir,r))) addFile(f);} return hash.digest('hex'); }
const fmt=(ms)=>ms.toFixed(0).padStart(6)+' ms';
console.log('t(start of script)              =', fmt(performance.now()));
let t=performance.now(); const {out:stats,n}=statTreeEntries(outputRoots); const tStat=performance.now()-t;
console.log('statTreeEntries (boot guard out) =', fmt(tStat), `(${n} files, ${(n/(tStat/1000)).toFixed(0)} stats/s)`);
t=performance.now(); const stamp=JSON.parse(fs.readFileSync(stampPath,'utf8')); const tStamp=performance.now()-t;
console.log('read+parse 3.1MB stamp           =', fmt(tStamp), `(${Object.keys(stamp.outputs).length} entries)`);
t=performance.now(); let same = Object.keys(stats).length===Object.keys(stamp.outputs).length; if(same){ for(const k of Object.keys(stats)){ if(stats[k]!==stamp.outputs[k]){ same=false; console.log('  drift:',k); break; } } } const tCmp=performance.now()-t;
console.log('compare outputs                  =', fmt(tCmp), same?'(identical → sync would be skipped)':'(DIFFERENT → sync would run)');
t=performance.now(); const h=bootSyncInputHash(root); const tHash=performance.now()-t;
console.log('bootSyncInputHash                =', fmt(tHash), h);
console.log('TOTAL boot-guard cost per start  =', fmt(tStat+tStamp+tCmp+tHash));
// Second pass (warm) to separate cold-cache cost
t=performance.now(); statTreeEntries(outputRoots); console.log('statTreeEntries 2nd pass (warm)  =', fmt(performance.now()-t));
// Top-level dir breakdown
for (const r of outputRoots){ t=performance.now(); const x=statTreeEntries([r]); console.log('   ', fmt(performance.now()-t).trim(), String(x.n).padStart(6), 'files ', path.relative(root,r)||r); }
