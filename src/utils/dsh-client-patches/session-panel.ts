import fs from 'node:fs';
import path from 'node:path';
import { makeDshRep, markApplied, markMissing, writePatchFile } from './infra.ts';

// Session panel (conversation.chat.aside): upstream docks it by default, which
// parks a floating card over the chat in every session and, in a group room,
// overlays the first message / group bar. Default the pinned store to false so
// the panel starts collapsed; the header's session-panel toggle
// ([data-session-panel-toggle]) reveals it on demand and the choice persists.
export function patchSessionPanelClient(rootDir: string): void {
  const filePath = path.join(
    rootDir,
    'node_modules',
    '@deepseek-ai',
    'dsh-client-ui-session-panel',
    'lib',
    'client.js',
  );
  if (!fs.existsSync(filePath)) {
    markMissing('client-ui-session-panel', filePath);
    return;
  }
  let content = fs.readFileSync(filePath, 'utf8');
  const dockedByDefault = 'createSnapshotStore)(true,{persist:{name:PINNED_STORAGE_KEY}})';
  const collapsedByDefault = 'createSnapshotStore)(false,{persist:{name:PINNED_STORAGE_KEY}})';
  if (content.includes(collapsedByDefault) && content.includes('children:parent')) {
    markApplied('client-ui-session-panel', filePath);
    return;
  }
  const { rep, tracker } = makeDshRep();
  content = rep(content, dockedByDefault, collapsedByDefault, {
    label: 'default the session panel pinned store to collapsed',
  });
  content = rep(content, 'children:[(0,react_jsx_runtime.jsx)(`span`,{className:ProjectRow_module_css_default.name,children:name}),parent!==``&&(0,react_jsx_runtime.jsx)(`span`,{className:ProjectRow_module_css_default.parent,children:parent})]', 'children:[parent!==``&&(0,react_jsx_runtime.jsx)(`span`,{className:ProjectRow_module_css_default.parent,children:parent}),(0,react_jsx_runtime.jsx)(`span`,{className:ProjectRow_module_css_default.name,children:name})]', {
    label: 'environment row: render the folder path as dir + separator + name',
  });
  writePatchFile('client-ui-session-panel', filePath, content, [
    collapsedByDefault,
    'data-session-panel-toggle',
    'PINNED_STORAGE_KEY',
    'children:parent',
  ], tracker);
}
