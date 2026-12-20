/** 上游同步上下文：入口 applyDshUpstreamSync 解析一次后传给各节补丁函数。 */
export type UpstreamSyncContext = {
  rootDir: string;
  assetsDir: string;
  nmScopeDir: string;
  installedDshVersion: string;
  isDsh030Plus: boolean;
};
