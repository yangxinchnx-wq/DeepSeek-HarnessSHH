import fs from 'node:fs';
import path from 'node:path';
import {
  DSH_PATCH_VERIFY_ONLY,
  makeDshRep,
  markApplied,
  markMissing,
  writePatchFile,
} from './infra.ts';

export function patchSidebarClient(rootDir: string): void {
  const filePath = path.join(
    rootDir,
    'node_modules',
    '@deepseek-ai',
    'dsh-client-ui-sidebar',
    'lib',
    'client.js',
  );
  if (!fs.existsSync(filePath)) {
    markMissing('client-ui-sidebar', filePath);
    return;
  }
  let content = fs.readFileSync(filePath, 'utf8');
  if (content.includes('.pI_x6G_frame:not([data-dragging]){transition:grid-template-columns')) {
    markApplied('client-ui-sidebar', filePath);
    return;
  }
  const { rep, tracker } = makeDshRep();

  // Repair the stray double comma left by an earlier version of the
  // startSession replacement below (the replacement used to end with a comma
  // while the upstream anchor already had one). Idempotent and safe to keep:
  // a freshly installed file never contains this sequence.
  if (content.includes('},,toggleSidebar:')) {
    content = rep(content, '},,toggleSidebar:', '},toggleSidebar:', { all: true, label: 'sidebar double-comma repair' });
    if (!DSH_PATCH_VERIFY_ONLY) fs.writeFileSync(filePath, content, 'utf8');
  }

  const sidebarCssAppend =
    '.hHd-Xa_root{background:transparent!important;box-sizing:border-box!important}' +
    '.hHd-Xa_root:not(.hHd-Xa_collapsed){min-width:264px!important;overflow:hidden!important}' +
    '.hHd-Xa_root:not(.hHd-Xa_collapsed) .hHd-Xa_logoRow{height:40px!important;min-height:40px!important;margin:0 0 8px 0!important;padding:0 0 0 calc(var(--dsh-sidebar-paint-inset) + 1px)!important;gap:8px;align-items:center;box-sizing:border-box}' +
    '.hHd-Xa_logoRow .hHd-Xa_newSession{flex:1;min-width:0;height:34px!important;margin:0!important;-webkit-app-region:no-drag;container-type:normal!important}' +
    '.hHd-Xa_newSession{container-type:normal!important;position:relative!important}' +
    '.hHd-Xa_newSessionLabelMask{flex:1 1 auto!important;min-width:0!important;display:flex!important;align-items:center!important;justify-content:center!important;overflow:visible!important;mask-image:none!important;-webkit-mask-image:none!important}' +
    '.hHd-Xa_newSessionContent{width:100%!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:6px!important;transform:none!important;transition:color .22s ease!important}' +
    '.hHd-Xa_newSessionContent > svg{flex:0 0 auto!important;display:inline-block!important;width:15px!important;height:15px!important;visibility:visible!important;opacity:1!important;color:currentColor!important}' +
    '.hHd-Xa_newSessionShortcut{position:absolute!important;right:10px!important;top:50%!important;transform:translateY(-50%)!important;margin:0!important;pointer-events:none!important}' +
    '.hHd-Xa_panelRow,.hHd-Xa_collapsed .hHd-Xa_panelRow{border:0 none transparent!important;border-inline:0 none transparent!important;border-left:0 none transparent!important;border-right:0 none transparent!important;border-color:transparent!important;background-clip:border-box!important;background-origin:border-box!important;box-shadow:none!important;transition:background-color .2s cubic-bezier(.22,1,.36,1),color .2s cubic-bezier(.22,1,.36,1)!important}' +
    '.hHd-Xa_root:not(.hHd-Xa_collapsed) .hHd-Xa_panelRow{margin-inline:var(--dsh-sidebar-paint-inset,3px)!important;padding:7px calc(var(--dsh-sidebar-row-padding,12px) - var(--dsh-sidebar-paint-inset,3px))!important}' +
    '.hHd-Xa_toggle .hHd-Xa_panelIcon,.hHd-Xa_collapsed .hHd-Xa_toggle .hHd-Xa_panelIcon{display:inline-flex!important;visibility:visible!important;opacity:1!important;color:currentColor!important;transform:none!important;transition:color .2s ease,opacity .2s ease!important}' +
    '.hHd-Xa_toggle .hHd-Xa_railMark{display:none!important}' +
    '.hHd-Xa_root.hHd-Xa_collapsed{width:56px!important;min-width:56px!important;max-width:56px!important;padding:8px 10px 6px!important;align-items:center!important;overflow:hidden!important}' +
    '.hHd-Xa_collapsed .hHd-Xa_logoRow{width:36px!important;padding:0!important;margin:0 0 6px 0!important;justify-content:center!important}' +
    '.hHd-Xa_collapsed .hHd-Xa_toggle{margin:0!important;width:36px!important;height:36px!important;display:inline-flex!important;align-items:center!important;justify-content:center!important}' +
    '.hHd-Xa_collapsed > .hHd-Xa_newSession{width:36px!important;height:36px!important;min-width:36px!important;padding:0!important;margin:0 0 6px 0!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;flex:0 0 auto!important}' +
    '.hHd-Xa_collapsed > .hHd-Xa_newSession .hHd-Xa_newSessionContent{width:auto!important;gap:0!important}' +
    '.hHd-Xa_collapsed > .hHd-Xa_newSession .hHd-Xa_newSessionContent > svg{width:18px!important;height:18px!important}' +
    '.hHd-Xa_collapsed .hHd-Xa_panelList,.hHd-Xa_collapsed .hHd-Xa_footArea,.hHd-Xa_collapsed .hHd-Xa_footerActions,.hHd-Xa_collapsed .hHd-Xa_settingsArea{width:36px!important;display:flex!important;flex-direction:column!important;align-items:center!important}' +
    '.hHd-Xa_collapsed .hHd-Xa_panelRow{width:36px!important;height:36px!important;min-width:36px!important;padding:0!important;margin:0!important;justify-content:center!important}' +
    '.hHd-Xa_collapsed .hHd-Xa_panelRow .hHd-Xa_panelSlot,.hHd-Xa_collapsed .hHd-Xa_panelRow .hHd-Xa_panelGlyph{margin:0!important;display:inline-flex!important;align-items:center!important;justify-content:center!important}' +
    '.hHd-Xa_collapsed .bhn1Oq_rail{width:36px!important;padding:6px 0!important;align-items:center!important}' +
    '.hHd-Xa_wide,.hHd-Xa_railIn .hHd-Xa_logoRow,.hHd-Xa_railIn .hHd-Xa_iconButton,.hHd-Xa_railIn .hHd-Xa_newSession,.hHd-Xa_railIn .hHd-Xa_panelList,.hHd-Xa_railIn .hHd-Xa_regionArea,.hHd-Xa_railIn .hHd-Xa_footArea{animation:none!important;transform:none!important}' +
    '.pI_x6G_frame:not([data-dragging]){transition:grid-template-columns .24s cubic-bezier(.22,1,.36,1),background-color .26s cubic-bezier(.22,1,.36,1)!important}' +
    // AB_SIDEBAR_NS_MOVE: alpha.4 moved .hHd-Xa_newSession into its own second row
    // (.hHd-Xa_newSessionRow); the old .logoRow > .newSession rules no longer match.
    // Lift the button (pure CSS, DOM/events untouched) into the top logoRow so it
    // sits on the same baseline as the sidebar-collapse toggle, with unified gaps.
    '.hHd-Xa_root:not(.hHd-Xa_collapsed){position:relative!important}' +
    '.hHd-Xa_root:not(.hHd-Xa_collapsed) .hHd-Xa_logoRow .hHd-Xa_brand{display:none!important}' +
    '.hHd-Xa_root:not(.hHd-Xa_collapsed) .hHd-Xa_logoRow{gap:8px!important;padding-left:calc(var(--dsh-sidebar-paint-inset,3px) + 1px)!important}' +
    '.hHd-Xa_root:not(.hHd-Xa_collapsed) .hHd-Xa_newSessionRow{height:0!important;min-height:0!important;margin:0!important;padding:0!important}' +
    '.hHd-Xa_root:not(.hHd-Xa_collapsed) .hHd-Xa_newSessionRow [data-slot="sidebar.session.action"]{display:contents!important}' +
    '.hHd-Xa_root:not(.hHd-Xa_collapsed) .hHd-Xa_newSession{position:absolute!important;top:9px!important;left:calc(8px + var(--dsh-sidebar-paint-inset,3px) + 1px)!important;width:calc(100% - 53px - var(--dsh-sidebar-paint-inset,3px))!important;height:34px!important;margin:0!important;z-index:20!important;-webkit-app-region:no-drag!important}';

  if (!content.includes('.pI_x6G_frame:not([data-dragging]){transition:grid-template-columns')) {
    content = rep(content,
      /("src\/client\/SidebarRoot\.module\.css":\{text:context=>`)([^`]*)(`\})/,
      (_m: string, p1: string, p2: string, p3: string) => p1 + p2 + sidebarCssAppend + p3,
    );
  }

  content = rep(content,
    /const wide=drawer\|\|\(windowsTitlebar\?!collapsed:!collapsed\|\|!settled\);/,
    'const wide = drawer || !collapsed;',
  );

  content = rep(content,
    /style:wide\?\{width:!drawer&&collapsed\?lastWideWidth\.current:width\}:void 0,/,
    'style: wide ? { width: `${width}px` } : { width: "56px" },',
  );

  content = rep(content,
    /startSession:workspaceId=>\{workspaceNavigation\.startSession\(workspaceId\)\}/,
    `startSession: (workspaceId) => {
					if (workspaceId === void 0 && typeof globalThis.__dshCreateNewTab === "function") {
						globalThis.__dshCreateNewTab(globalThis.__dshMainRetainedSessionId);
						return;
					}
					workspaceNavigation.startSession(workspaceId);
				}`,
  );

  // Filter "schedules" out of top sidebar panelList since 自动化任务 is now under 默认工作区
  content = rep(content,
    /panels\.filter\(\(\{id\}\)=>id===`plugins`\|\|!hasEntryActions\|\|!unpinned\.includes\(id\)\)/,
    'panels.filter(({ id }) => id !== "schedules" && (id === "plugins" || !hasEntryActions || !unpinned.includes(id)))',
  );
  content = rep(content,
    /entries:panels\.filter\(\(\{id\}\)=>id!==`plugins`\)/,
    'entries: panels.filter(({ id }) => id !== "plugins" && id !== "schedules")',
  );

  writePatchFile('client-ui-sidebar', filePath, content, [
    '.pI_x6G_frame:not([data-dragging]){transition:grid-template-columns',
    'const wide = drawer || !collapsed;',
    '__dshCreateNewTab(globalThis.__dshMainRetainedSessionId)',
    'id !== "schedules" && (id === "plugins"',
  ], tracker);
}
