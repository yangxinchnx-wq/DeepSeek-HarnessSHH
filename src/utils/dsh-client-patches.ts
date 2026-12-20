// 客户端补丁层入口。实现按上游 bundle 拆分为 src/utils/dsh-client-patches/*.ts：
// 每个补丁函数独立成文件，便于定位、验证与摘除。
// 注意：dsh-upstream-sync.ts 的 buildHarnessClientPlugin 会按文本读取这些文件，
// 抽取 BROWSER_TASK_TABS_COMPONENT / workspaceGroupsSectionCode /
// SCHEDULE_GROUP_HUB_COMPONENT / groupRoomNativeBarCode / BROWSER_TAB_CSS_APPEND 模板。
import { patchAgentPresetClient } from './dsh-client-patches/agent-preset.ts';
import { patchConversationClient } from './dsh-client-patches/conversation.ts';
import { reportPatchSummary } from './dsh-client-patches/infra.ts';
import { patchRendererClient } from './dsh-client-patches/renderer.ts';
import { patchScheduleGroupHubClient } from './dsh-client-patches/schedule.ts';
import { patchSessionPanelClient } from './dsh-client-patches/session-panel.ts';
import { patchSidebarClient } from './dsh-client-patches/sidebar.ts';
import { patchThemeClient } from './dsh-client-patches/theme.ts';
import { patchWorkspaceClient } from './dsh-client-patches/workspace.ts';

export function applyDshClientPatches(rootDir = process.cwd()): void {
  patchSidebarClient(rootDir);
  patchThemeClient(rootDir);
  patchConversationClient(rootDir);
  patchWorkspaceClient(rootDir);
  patchAgentPresetClient(rootDir);
  patchScheduleGroupHubClient(rootDir);
  patchSessionPanelClient(rootDir);
  patchRendererClient(rootDir);
  reportPatchSummary();
}
