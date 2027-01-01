/** 窗格拖放提交事件：由 App 订阅并走 useFileOps（与 F5/F6 完全同函数） */

export const FILE_PANE_DROP_COMMIT_EVENT = "goofy:file-pane-drop-commit";

export type FilePaneDropCommitDetail = {
  paths: string[];
  /** 拖起方窗格；目标为对侧，与 F5/F6 的 doCopy/doMove 一致 */
  sourcePaneIndex: 0 | 1;
  kind: "copy" | "move";
};

export type FilePaneDropHandlers = {
  doCopy: (pane: 0 | 1, paths: string[]) => void | Promise<void>;
  doMove: (pane: 0 | 1, paths: string[]) => void | Promise<void>;
};

export function requestFilePaneDropCommit(
  detail: FilePaneDropCommitDetail,
): void {
  window.dispatchEvent(
    new CustomEvent<FilePaneDropCommitDetail>(FILE_PANE_DROP_COMMIT_EVENT, {
      detail,
    }),
  );
}

/** App 与测试共用：将 drop 提交接到 doCopy/doMove（禁止 doCopyTo 漂移） */
export function applyFilePaneDropCommit(
  detail: FilePaneDropCommitDetail | undefined,
  handlers: FilePaneDropHandlers,
): void {
  if (!detail?.paths?.length) return;
  if (detail.kind === "move") {
    void handlers.doMove(detail.sourcePaneIndex, detail.paths);
  } else {
    void handlers.doCopy(detail.sourcePaneIndex, detail.paths);
  }
}
