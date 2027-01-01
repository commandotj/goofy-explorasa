import { useCallback, useEffect, useMemo } from "react";
import { useAppDispatch } from "../app/hooks";
import { fetchDirectoryForTab } from "../app/tabsSlice";
import {
  onCurrentDirChanged,
  syncCurrentDirWatches,
  type CurrentDirChangedPayload,
} from "../api/dir-watch-bridge";
import { useTauriListen } from "./useTauriListen";
import {
  normalizeWatchPath,
  resolveWatchableDirPath,
} from "../utils/watchableDirPath";

export interface UseCurrentDirectoryWatchOptions {
  pane0Path: string | undefined;
  pane1Path: string | undefined;
  /** 内部 file op 进行中时跳过（完成时已有 refreshBothPanes） */
  fileOpsBusy: boolean;
}

/**
 * 监听两窗格「当前目录」的外部 fs 变化，触发对应窗格列表刷新。
 */
export function useCurrentDirectoryWatch({
  pane0Path,
  pane1Path,
  fileOpsBusy,
}: UseCurrentDirectoryWatchOptions): void {
  const dispatch = useAppDispatch();

  const watch0 = useMemo(
    () => resolveWatchableDirPath(pane0Path),
    [pane0Path],
  );
  const watch1 = useMemo(
    () => resolveWatchableDirPath(pane1Path),
    [pane1Path],
  );

  useEffect(() => {
    void syncCurrentDirWatches({ pane0: watch0, pane1: watch1 }).catch((err) => {
      console.warn("sync_current_dir_watches failed:", err);
    });
  }, [watch0, watch1]);

  const handleDirChanged = useCallback(
    (payload: CurrentDirChangedPayload) => {
      if (fileOpsBusy) return;

      const changed = normalizeWatchPath(payload.path);
      if (watch0 && changed === watch0) {
        dispatch(fetchDirectoryForTab({ paneIndex: 0, path: watch0 }));
      }
      if (watch1 && changed === watch1) {
        dispatch(fetchDirectoryForTab({ paneIndex: 1, path: watch1 }));
      }
    },
    [dispatch, fileOpsBusy, watch0, watch1],
  );

  useTauriListen(onCurrentDirChanged, handleDirChanged);
}
