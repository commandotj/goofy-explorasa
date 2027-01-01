/** 窗格级文件操作命令（F7/F8 等），供 Tauri 菜单与键盘共用 */

export const FILE_PANE_COMMAND_EVENT = "goofy:file-pane-command";

export type FilePaneCommandType = "create-dir" | "delete";

export interface FilePaneCommandDetail {
  paneIndex: 0 | 1;
  command: FilePaneCommandType;
  /** delete：true=回收站偏好，false=永久删除偏好 */
  useTrash?: boolean;
}

/** 向指定窗格派发命令（Tauri 菜单 / 全局快捷键入口） */
export function triggerFilePaneCommand(
  paneIndex: 0 | 1,
  command: FilePaneCommandType,
  options?: { useTrash?: boolean }
): void {
  const detail: FilePaneCommandDetail = {
    paneIndex,
    command,
    useTrash: options?.useTrash ?? true,
  };
  window.dispatchEvent(
    new CustomEvent<FilePaneCommandDetail>(FILE_PANE_COMMAND_EVENT, { detail })
  );
}
