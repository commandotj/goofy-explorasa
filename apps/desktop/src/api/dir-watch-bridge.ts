import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export const CURRENT_DIR_CHANGED_EVENT = "current-dir-changed";

export interface CurrentDirChangedPayload {
  path: string;
}

/** 同步两窗格当前目录的 fs watch 目标（仅本地目录；null 表示不监听）。 */
export const syncCurrentDirWatches = (targets: {
  pane0: string | null;
  pane1: string | null;
}): Promise<void> =>
  invoke<void>("sync_current_dir_watches", {
    pane0: targets.pane0,
    pane1: targets.pane1,
  });

export const onCurrentDirChanged = (
  callback: (payload: CurrentDirChangedPayload) => void,
): Promise<UnlistenFn> =>
  listen<CurrentDirChangedPayload>(CURRENT_DIR_CHANGED_EVENT, (event) => {
    callback(event.payload);
  });
