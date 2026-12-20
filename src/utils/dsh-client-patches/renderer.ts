import fs from 'node:fs';
import path from 'node:path';
import { makeDshRep, markApplied, markMissing, writePatchFile } from './infra.ts';

// The web shell renders the `root` slot as soon as the module loader reports
// ready. `ui-layout` registers that slot inside a ctx.effect, so on a slow boot
// (big plugin bundles, cold disk) the outlet can render first — upstream then
// throws SlotAssemblyError, which unmounts the whole React tree and leaves a
// permanently white `#root` with no retry. RootOutlet already subscribes to the
// `root` slice, so returning null while waiting makes it self-heal the moment
// ui-layout registers, instead of killing the app.
export function patchRendererClient(rootDir: string): void {
  const filePath = path.join(
    rootDir,
    'node_modules',
    '@deepseek-ai',
    'dsh-client-ui-renderer',
    'lib',
    'client.js',
  );
  if (!fs.existsSync(filePath)) {
    markMissing('client-ui-renderer', filePath);
    return;
  }
  let content = fs.readFileSync(filePath, 'utf8');
  const GUARD = 'globalThis.__dshRootWait';
  if (content.includes(GUARD)) {
    markApplied('client-ui-renderer', filePath);
    return;
  }
  const { rep, tracker } = makeDshRep();
  content = rep(
    content,
    "throw new SlotAssemblyError(`renderSlot('root') before any 'root' registration (boot order)`)",
    "if(!globalThis.__dshRootWait){globalThis.__dshRootWait=true;console.warn(`[dsh-boot] root slot not registered yet; waiting for ui-layout (self-healing)`)}return null",
    { label: 'root outlet waits for ui-layout instead of throwing (boot race -> white screen)' },
  );
  // Second gate on the same race: the shell builds the app with a synchronous
  // ctx.slots.renderSlot('root'), which also refuses to render while the root
  // slot is empty. Since the returned tree now tolerates a missing registration
  // and subscribes to it, let it render instead of throwing before React mounts.
  content = rep(
    content,
    "if(this._core.entries(`root`).length===0)throw new Error(`'root' has no registration — a layout entry must register into 'root' before the shell renders it`);",
    "",
    { label: 'renderSlot(root) renders a waiting tree instead of throwing' },
  );
  // Boot race #2: a slot entry can render before the Cordis service it reads is
  // registered (e.g. "ui-conversation: conversation service unavailable" while
  // the composer bar mounts). Upstream replaces the whole entry with an error
  // anchor, so the input box stays gone until reload. Retry such entries on a
  // time budget (5 min, 250ms for the first 10s then 1s) so a slow cold boot
  // cannot leave the composer permanently missing; log only the first few
  // attempts so a long boot does not flood the console.
  content = rep(
    content,
    "componentDidCatch(error){console.error(`slot entry crashed in '${this.props.slotKey}':`,error);this.props.onEntryError(error)}",
    "componentDidCatch(error){var msg=String(error&&error.message||error||'');var boot=/service unavailable|not ready|unavailable through|尚未就绪/i.test(msg);if(!boot||this.__dshRetry===void 0||this.__dshRetry<3)console.error(`slot entry crashed in '${this.props.slotKey}':`,error);this.props.onEntryError(error);if(boot){try{if(this.__dshRetry===void 0){this.__dshRetry=0;this.__dshRetryT0=Date.now()}var el=Date.now()-this.__dshRetryT0;if(el<300000){this.__dshRetry+=1;var self=this;setTimeout(function(){try{self.setState({failed:false})}catch(_e){}},el<10000?250:1000)}}catch(_e){}}}",
    { label: 'slot entries retry on a 5-minute time budget while a service is still booting (keeps the composer alive)' },
  );
  writePatchFile('client-ui-renderer', filePath, content, [GUARD, '__dshRetry'], tracker);
}
