import { useCallback } from "react";
import { useAppDispatch } from "../app/hooks";
import store from "../app/store";
import {
  fetchDirectoryForTab,
  selectActiveTab,
} from "../app/tabsSlice";
import { effectiveDir, pathBasename, pathDirname, pathJoin } from "@goofy/file-ops";
import { openDirectoryDialog, saveFileDialog } from "../api/dialog-bridge";
import { copyFiles, renameFile } from "../api/file-ops-bridge";

interface UseNativeDialogsOptions {
  focusedPaneIndex: 0 | 1;
  homeDir: string | null;
  pane0Path: string;
  pane1Path: string;
}

/**
 * RFC-024：File → Open / Save 原生对话框，defaultPath 对齐 effectiveDir。
 */
export function useNativeDialogs({
  focusedPaneIndex,
  homeDir,
  pane0Path,
  pane1Path,
}: UseNativeDialogsOptions) {
  const dispatch = useAppDispatch();

  const getFocusedDefaultPath = useCallback((): string => {
    const panePath = focusedPaneIndex === 0 ? pane0Path : pane1Path;
    return effectiveDir(panePath, homeDir);
  }, [focusedPaneIndex, pane0Path, pane1Path, homeDir]);

  const handleOpenFolder = useCallback(async () => {
    const defaultPath = getFocusedDefaultPath();
    const selected = await openDirectoryDialog({ defaultPath });
    if (!selected) return;
    dispatch(
      fetchDirectoryForTab({ paneIndex: focusedPaneIndex, path: selected })
    );
  }, [dispatch, focusedPaneIndex, getFocusedDefaultPath]);

  const handleSaveAs = useCallback(async () => {
    const tab = selectActiveTab(store.getState(), focusedPaneIndex);
    const panePath = focusedPaneIndex === 0 ? pane0Path : pane1Path;
    const defaultDir = effectiveDir(panePath, homeDir);
    const selectedName = tab?.selectedItems?.[0];

    if (!selectedName || !tab?.path) return;

    const sourcePath = pathJoin(tab.path, selectedName);
    const defaultFileName = pathBasename(sourcePath);

    const destPath = await saveFileDialog({
      defaultPath: defaultDir,
      defaultFileName,
    });
    if (!destPath) return;

    const destDir = pathDirname(destPath);
    const destName = pathBasename(destPath);
    const sourceBase = pathBasename(sourcePath);

    await copyFiles([sourcePath], destDir, "overwrite");

    if (destName !== sourceBase) {
      const copiedPath = pathJoin(destDir, sourceBase);
      await renameFile(copiedPath, destName);
    }
  }, [focusedPaneIndex, homeDir, pane0Path, pane1Path]);

  return { handleOpenFolder, handleSaveAs, getFocusedDefaultPath };
}
