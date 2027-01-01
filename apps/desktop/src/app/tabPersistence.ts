import type { PaneTabState } from "./tabsSlice";

/** localStorage 键：左右窗格标签路径与会话状态 */
export const TAB_STORAGE_KEY = "goofy-tabs-v1";
const LEGACY_TAB_STORAGE_KEY = "explorasa-tabs-v1";

/** 持久化的单个标签字段（不含 entries 等运行时数据） */
export interface PersistedTabData {
  path: string;
  sortColumn: string;
  sortDirection: "asc" | "desc";
  isLocked: boolean;
}

/** 单个窗格的持久化快照 */
export interface PersistedPaneData {
  tabs: PersistedTabData[];
  activeTabIndex: number;
}

/** 完整持久化文档 */
export interface PersistedTabsState {
  version: 1;
  leftPane: PersistedPaneData;
  rightPane: PersistedPaneData;
}

/** 将窗格标签状态序列化为可持久化的最小数据 */
export const serializePane = (pane: PaneTabState): PersistedPaneData => ({
  tabs: pane.tabs.map((tab) => ({
    path: tab.path,
    sortColumn: tab.sortColumn,
    sortDirection: tab.sortDirection,
    isLocked: tab.isLocked,
  })),
  activeTabIndex: pane.activeTabIndex,
});

/** 由当前 Redux 窗格状态构建持久化文档 */
export const buildPersistedTabsState = (
  panes: [PaneTabState, PaneTabState]
): PersistedTabsState => ({
  version: 1,
  leftPane: serializePane(panes[0]),
  rightPane: serializePane(panes[1]),
});

/** 仅路径/活动标签/排序等可持久字段的变化指纹（忽略 entries） */
export const buildTabsPersistenceFingerprint = (
  panes: [PaneTabState, PaneTabState]
): string => JSON.stringify(buildPersistedTabsState(panes));

/** 写入 localStorage；失败时静默忽略 */
export const saveTabsToLocalStorage = (
  panes: [PaneTabState, PaneTabState]
): void => {
  try {
    localStorage.setItem(
      TAB_STORAGE_KEY,
      JSON.stringify(buildPersistedTabsState(panes))
    );
  } catch {
    /* quota exceeded or security restriction */
  }
};

/** 从 localStorage 读取；无效或缺失时返回 null */
export const loadPersistedTabs = (): PersistedTabsState | null => {
  try {
    const raw =
      localStorage.getItem(TAB_STORAGE_KEY) ??
      localStorage.getItem(LEGACY_TAB_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedTabsState;
    if (
      parsed.version !== 1 ||
      !parsed.leftPane?.tabs?.length ||
      !parsed.rightPane?.tabs?.length
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};
