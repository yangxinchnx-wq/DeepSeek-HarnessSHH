import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  buildLuminexCanvasRuntimeCode,
  buildLuminexPresetCss,
} from '../../../plugins/theme/lib/luminex-theme.ts';
import { getEnabledClientFragments } from '../local-plugins.ts';

// Custom tabs CSS (BROWSER_TAB_CSS_APPEND) — quoted string-concat const,
// evaluated as a JS expression inside buildHarnessClientPlugin. The regex
// matches a bare-LF blank-line boundary, exported so the test suite can lock
// the CRLF-normalize contract.
export const BROWSER_TAB_CSS_APPEND_SOURCE_RE =
  /const BROWSER_TAB_CSS_APPEND\s*=\s*([\s\S]*?);\n\n(?:export )?const BROWSER_TASK_TABS_COMPONENT/;

function evalTemplate(inner: string, scope: Record<string, string> = {}): string {
  const keys = Object.keys(scope);
  // eslint-disable-next-line no-new-func -- build-time template materialization
  const fn = new Function(...keys, 'return `' + inner + '`');
  return fn(...keys.map((k) => scope[k]));
}

function deriveCssClassMap(bundleCode: string, distinctiveKey: string, keys: string[], legacyHash: string): Record<string, string> {
  const hashMatch = bundleCode.match(new RegExp(`\\.([A-Za-z][\\w-]{0,7})_${distinctiveKey}(?![\\w-])`));
  if (!hashMatch) {
    console.warn(`[dsh-upstream-sync] distinctive key "${distinctiveKey}" not found; falling back to legacy hash "${legacyHash}"`);
    return Object.fromEntries(keys.map((key) => [key, legacyHash + '_' + key]));
  }
  const hash = hashMatch[1];
  const map: Record<string, string> = {};
  for (const key of keys) {
    const present = new RegExp(`\\.${hash}_${key}(?![\\w-])`).test(bundleCode);
    map[key] = hash + '_' + key;
    if (!present) console.warn(`[dsh-upstream-sync] class "${hash}_${key}" not found in bundle CSS (key: ${key})`);
  }
  return map;
}

function extractNamedTemplateBlock(source: string, constName: string): string {
  const lines = source.split('\n');
  const needle = `const ${constName} = \``;
  const startIdx = lines.findIndex((l) => l.includes(needle));
  if (startIdx === -1) {
    throw new Error(`template block const ${constName} not found`);
  }
  let endIdx = -1;
  for (let i = startIdx; i < lines.length; i++) {
    const trimmed = lines[i].trimEnd();
    if (trimmed.endsWith('`;') && !trimmed.endsWith('\\`;')) {
      endIdx = i;
      break;
    }
  }
  if (endIdx === -1) {
    throw new Error(`template block const ${constName} closing backtick not found`);
  }
  const first = lines[startIdx];
  const backtickAt = first.indexOf('`');
  const head = first.slice(backtickAt + 1);
  if (endIdx === startIdx) {
    return head.replace(/`;\s*$/, '');
  }
  const tail = lines[endIdx].replace(/`;\s*$/, '');
  return [head, ...lines.slice(startIdx + 1, endIdx), tail].join('\n');
}

export function buildHarnessClientPlugin(rootDir: string, nmScopeDir: string): void {
  if (process.env.DSH_DISABLE_HARNESS_PLUGIN === '1') return;
  const vendorDir = path.join(rootDir, 'vendor/dsh-harness-community');
  const gluePath = path.join(vendorDir, 'glue.js');
  if (!fs.existsSync(gluePath)) return;

  // dsh-client-patches 已拆分为入口 + 目录模块，模板抽取按文本拼接全部源文件。
  // Windows clones check out with CRLF (core.autocrlf); the template extraction
  // below matches bare-LF boundaries (`;\n\n`), so normalize every file to LF
  // before the scans — otherwise a fresh Windows clone fatals at boot sync
  // (repro: clean clone -> npm install -> npm run dev).
  const readText = (p: string): string => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
  const patchesDir = path.join(rootDir, 'src/utils/dsh-client-patches');
  const patchesSource = [
    readText(path.join(rootDir, 'src/utils/dsh-client-patches.ts')),
    ...(fs.existsSync(patchesDir) ? fs.readdirSync(patchesDir).filter((n) => n.endsWith('.ts')).sort() : []).map(
      (n) => readText(path.join(patchesDir, n)),
    ),
  ].join('\n\n');
  const tabsBlock = evalTemplate(extractNamedTemplateBlock(patchesSource, 'BROWSER_TASK_TABS_COMPONENT'));
  const groupsBlock = evalTemplate(extractNamedTemplateBlock(patchesSource, 'workspaceGroupsSectionCode'));
  const hubBlock = evalTemplate(extractNamedTemplateBlock(patchesSource, 'SCHEDULE_GROUP_HUB_COMPONENT'));
  const groupBarBlock = evalTemplate(extractNamedTemplateBlock(patchesSource, 'groupRoomNativeBarCode'));

  // Custom tabs CSS (BROWSER_TAB_CSS_APPEND) — quoted string-concat const,
  // evaluated as a JS expression.
  const evalJsExpression = (expr: string): string =>
    // eslint-disable-next-line no-new-func -- build-time const materialization
    new Function('return (' + expr + ');')() as string;
  const browserCssMatch = patchesSource.match(BROWSER_TAB_CSS_APPEND_SOURCE_RE);
  if (!browserCssMatch) {
    throw new Error('Could not locate BROWSER_TAB_CSS_APPEND in dsh-client-patches.ts');
  }
  const browserTabCss = evalJsExpression(browserCssMatch[1].trim());

  const workspaceBundle = safeRead(path.join(nmScopeDir, 'dsh-client-ui-workspace/lib/client.js'));
  const conversationBundle = safeRead(path.join(nmScopeDir, 'dsh-client-ui-conversation/lib/client.js'));
  const scheduleBundle = safeRead(path.join(nmScopeDir, 'dsh-client-ui-schedule/lib/client.js'));

  const rowsKeys = ['projectRow', 'sessionRow', 'selected', 'slot', 'folder', 'chevron', 'arrowOpen', 'projectText', 'title', 'rowActions', 'iconButton', 'rowResting', 'time', 'timestamp'];
  const wbKeys = ['groupSection'];
  // browserTab* keys are the harness's own custom classes (BROWSER_TAB_CSS_APPEND),
  // always hardcoded to the stable wSkVaW_ prefix; conversation-module keys are derived.
  // `headerSessionless` was removed upstream in alpha.4; the patched
  // ConversationHeader no longer references it.
  const convDerivedKeys = ['header', 'headerBlank', 'headerLeading', 'titleRow'];
  const convCustomKeys = ['browserTab', 'browserTabActive', 'browserTabAdd', 'browserTabClose', 'browserTabDragging', 'browserTabRenameInput', 'browserTabTitle', 'browserTabWs', 'browserTabsBar'];
  const tmKeys = ['listPane', 'page', 'pageContent', 'pageHeading', 'pageScroll'];

  const legacyHash = 'wSkVaW';
  const classMaps = [
    workspaceBundle ? `var Rows_module_css_default = ${JSON.stringify(deriveCssClassMap(workspaceBundle, 'projectRow', rowsKeys, legacyHash))};` : '',
    workspaceBundle ? `var WorkspaceBrowser_module_css_default = ${JSON.stringify(deriveCssClassMap(workspaceBundle, 'groupSection', wbKeys, legacyHash))};` : '',
    conversationBundle
      ? `var ConversationRoot_module_css_default = ${JSON.stringify({
          ...deriveCssClassMap(conversationBundle, 'titleRow', convDerivedKeys, legacyHash),
          ...Object.fromEntries(convCustomKeys.map((k) => [k, legacyHash + '_' + k])),
        })};`
      : '',
    scheduleBundle ? `var TaskManagerPage_module_css_default = ${JSON.stringify(deriveCssClassMap(scheduleBundle, 'pageHeading', tmKeys, 'dt'))};` : '',
  ].join('\n');

  const glue = fs.readFileSync(gluePath, 'utf8');
  // 本地插件客户端片段：按 plugins/<id>/plugin.json 的 enabled / order 拼入内核。
  // 停用或删除某个插件目录后，其片段不再出现，功能随之摘除。
  const pluginFragments = getEnabledClientFragments(rootDir)
    .map((fragment) => `// >>> local plugin: ${fragment.id}\n${fragment.source}`)
    .join('\n');
  const assembled = glue
    .replaceAll('/*__CLASS_MAPS__*/', () => classMaps)
    .replaceAll('/*__LOCAL_PLUGIN_FRAGMENTS__*/', () => pluginFragments)
    .replaceAll('/*__BLOCK_TABS__*/', () => tabsBlock)
    .replaceAll('/*__BLOCK_GROUPS__*/', () => groupsBlock)
    .replaceAll('/*__BLOCK_HUB__*/', () => hubBlock)
    .replaceAll('/*__BLOCK_GROUP_BAR__*/', () => groupBarBlock)
    .replaceAll('/*__BLOCK_THEME_RUNTIME__*/', () => buildLuminexCanvasRuntimeCode())
    .replaceAll('/*__BROWSER_TAB_CSS__*/', () => JSON.stringify(browserTabCss))
    .replaceAll('__LUMINEX_CSS__', () => JSON.stringify(buildLuminexPresetCss()));

  // Syntax gate: fail loudly at boot instead of shipping a broken bundle.
  void new vm.Script(assembled, { filename: 'dsh-harness-community.client.js' });

  const targetDir = path.join(rootDir, 'node_modules/dsh-harness-community');
  // Content-aware mirror: the previous rm+cp+write re-created every file on
  // each boot, resetting ctime and bumping mtime. dsh-client-modules hashes
  // plugin artifacts from mtime/ctime/size (artifactRevision), so re-created
  // files minted fresh /plugins/ revisions on every session and voided the
  // browser's immutable cache. Copy/write only what differs so unchanged
  // files (and their timestamps) stay untouched; stale entries are pruned.
  fs.mkdirSync(targetDir, { recursive: true });
  const vendorFiles = new Map<string, string>();
  const collectVendorFiles = (dir: string, prefix: string): void => {
    for (const name of fs.readdirSync(dir)) {
      const p = path.join(dir, name);
      const st = fs.statSync(p);
      if (st.isDirectory()) collectVendorFiles(p, prefix ? `${prefix}/${name}` : name);
      else vendorFiles.set(prefix ? `${prefix}/${name}` : name, p);
    }
  };
  collectVendorFiles(vendorDir, '');
  const copyIfChanged = (abs: string, source: string): void => {
    try {
      if (fs.readFileSync(abs).equals(fs.readFileSync(source))) return;
    } catch {
      // target missing — fall through to the copy
    }
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.copyFileSync(source, abs);
  };
  for (const [rel, src] of vendorFiles) copyIfChanged(path.join(targetDir, rel), src);
  const clientPath = path.join(targetDir, 'client.js');
  const assembledBuf = Buffer.from(assembled, 'utf8');
  try {
    if (!fs.readFileSync(clientPath).equals(assembledBuf)) fs.writeFileSync(clientPath, assembledBuf);
  } catch {
    fs.writeFileSync(clientPath, assembledBuf);
  }
  const pruneStale = (dir: string, prefix: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      const rel = prefix ? `${prefix}/${ent.name}` : ent.name;
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) pruneStale(p, rel);
      else if (!vendorFiles.has(rel) && rel !== 'client.js') fs.rmSync(p, { force: true });
    }
  };
  pruneStale(targetDir, '');

  const webAppDir = path.join(nmScopeDir, 'dsh-web-app');
  const webAppPkgPath = path.join(webAppDir, 'package.json');
  const webAppPresetsDir = path.join(webAppDir, 'presets');
  const patchSrc = path.join(vendorDir, 'cordis.patch.yml');
  if (fs.existsSync(webAppPresetsDir) && fs.existsSync(patchSrc)) {
    fs.copyFileSync(patchSrc, path.join(webAppPresetsDir, 'harness.patch.yml'));
  }
  if (fs.existsSync(webAppPkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(webAppPkgPath, 'utf8'));
    let changed = false;
    const patches: string[] = pkg.dsh?.bundle?.patch ?? [];
    if (!patches.includes('./presets/harness.patch.yml')) {
      pkg.dsh = {
        ...pkg.dsh,
        bundle: {
          ...pkg.dsh?.bundle,
          patch: [...patches, './presets/harness.patch.yml'],
        },
      };
      changed = true;
    }
    if (pkg.dependencies?.['dsh-harness-community'] !== '1.0.0') {
      pkg.dependencies = {
        ...pkg.dependencies,
        'dsh-harness-community': '1.0.0',
      };
      changed = true;
    }
    if (changed) {
      fs.writeFileSync(webAppPkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
    }
  }
}

function safeRead(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch (_e) {
    return null;
  }
}
