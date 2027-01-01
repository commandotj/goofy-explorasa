import React, { useEffect, useCallback, useRef, useMemo, useState } from "react";
import { useAppDispatch, useAppSelector } from "./app/hooks";
import {
  SplitterLayout,
  ThemeSwitcher,
  ProgressDialog,
  ConflictDialog,
  SearchDialog,
  CommandBar,
  UserCommandsPanel,
  BookmarkDialog,
  BookmarkBar,
  FileViewer,
  MultiRenameDialog,
  DirCompareView,
  FileCompareView,
  SettingsDialog,
  ConnectDialog,
} from "@goofy/ui";
import type { ConnectDialogConfig, SearchDialogOptions, DirCompareOptions, SettingsTheme, SettingsColorRule } from "@goofy/ui";
import "@goofy/ui/styles";
import "./App.scss";
import FilePane from "./components/FilePane";
import AppShell from "./components/AppShell";
import TransferQueuePanel from "./components/TransferQueuePanel";
import { dispatchCliOpenPaths } from "./app/cliOpenPaths";
import { onCliOpenPaths, takePendingCliPaths } from "./api/cli-bridge";
import { useTauriListen } from "./hooks/useTauriListen";
import {
  fetchDirectoryForTab,
  selectActiveTabPath,
  addTab,
} from "./app/tabsSlice";
import { getHomeDir, onMenuAction } from "./api/tauri-bridge";
import {
  searchFiles,
  cancelSearch,
  onSearchProgress,
} from "./api/search-bridge";
import { useFileOps } from "./hooks/useFileOps";
import { useCurrentDirectoryWatch } from "./hooks/useCurrentDirectoryWatch";
import {
  FILE_PANE_DROP_COMMIT_EVENT,
  applyFilePaneDropCommit,
} from "./app/filePaneDropBridge";
import { useCommandBar } from "./hooks/useCommandBar";
import { useUserCommands } from "./hooks/useUserCommands";
import { useTabPersistence } from "./hooks/useTabPersistence";
import {
  setSearchDialogOpen,
  startSearch,
  appendResults,
  finishSearch,
  setSearchError,
  clearResults,
} from "./app/searchSlice";
import {
  fetchBookmarks,
  setBookmarkDialogOpen,
  addBookmark,
  updateBookmark,
  removeBookmark,
  addCategory,
  removeCategory,
  reorderBookmarks,
  toggleBookmarkBar,
  bookmarkStateToData,
} from "./app/bookmarkSlice";
import { saveBookmarks } from "./api/bookmark-bridge";
import {
  closeViewer,
  switchMode,
  loadTextChunk,
  loadHexChunk,
} from "./app/viewerSlice";
import type { ViewerMode } from "./app/viewerSlice";
import { openWithDefault } from "./api/viewer-bridge";
import store from "./app/store";
import {
  previewRename,
  executeRename,
  undoLastRename,
} from "./api/rename-bridge";
import { closeRenameDialog, setHasUndoLog } from "./app/renameSlice";
import {
  loadAppConfig,
  saveAppConfig,
  resetAppConfig,
  setSettingsOpen,
  setActiveTheme,
  addCustomTheme,
  removeCustomTheme,
  setActivePreset,
  toggleColumnVisibility,
  reorderColumns,
  addColorRule,
  updateColorRule,
  removeColorRule,
  setFontFamily,
  setFontSize,
  setRowHeight,
  toggleToolbar,
  toggleCommandBar as toggleCmdBarAction,
  toggleStatusBar,
  toggleDriveButtons,
  toggleTabsBar,
  getActiveTheme,
  getAllThemes,
  getAllPresets,
  setStartupMode,
  setCustomStartupPath,
  setFileOpsAuditLogEnabled,
  setUpdaterCheckOnStartup,
  setUpdaterLastCheckTimestamp,
} from "./app/configSlice";
import { APP_VERSION } from "./constants/release";
import { checkForAppUpdates, shouldCheckOnStartup } from "./app/updater";
import {
  compareDirectories,
  syncDirectories,
  compareFiles as compareFilesApi,
} from "./api/sync-bridge";
import type { SyncAction as SyncActionEntry } from "./api/sync-bridge";
import {
  openSyncDialog,
  closeSyncDialog,
  startCompare,
  setCompareResult,
  setCompareError,
  setEntryAction,
  setStatusFilter,
  startSync,
  setSyncResult,
  setSyncError,
  openFileDiff,
  setDiffResult,
  closeFileDiff,
} from "./app/syncSlice";
import {
  setConnectDialogOpen,
  setConnecting,
  addSession,
  setRemoteError,
} from "./app/remoteSlice";
import { connectRemote } from "./api/remote-bridge";
import {
  effectiveDir,
  getLastSessionPath,
  resolveBootstrapPath,
} from "@goofy/file-ops";
import { loadPersistedTabs } from "./app/tabPersistence";
import { triggerFilePaneCommand } from "./app/filePaneCommandBridge";
import { applyMenuAction } from "./app/menuActions";
import { useNativeDialogs } from "./hooks/useNativeDialogs";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { openDirectoryDialog } from "./api/dialog-bridge";

const ACTIVE_OP_TYPE_LABEL: Record<string, string> = {
  copy: "复制",
  move: "移动",
  delete: "删除",
};

const App: React.FC = () => {
  const dispatch = useAppDispatch();
  const {
    activeOps,
    conflict,
    pendingQueue,
    cancelPendingQueued,
    doCopy,
    doMove,
    doCancel,
    doResolveConflict,
    performFileOpUndo,
    refreshBothPanes,
  } = useFileOps({ subscribeFileOpEvents: true });

  const cmdBar = useCommandBar();
  const userCmds = useUserCommands();

  useTabPersistence();

  useEffect(() => {
    const onDropCommit = (event: Event) => {
      applyFilePaneDropCommit(
        (event as CustomEvent).detail,
        { doCopy, doMove },
      );
    };
    window.addEventListener(FILE_PANE_DROP_COMMIT_EVENT, onDropCommit);
    return () =>
      window.removeEventListener(FILE_PANE_DROP_COMMIT_EVENT, onDropCommit);
  }, [doCopy, doMove]);

  // 书签状态
  const bookmarkState = useAppSelector((state) => state.bookmarks);

  // 搜索相关状态
  const searchState = useAppSelector((state) => state.search);
  const pane0Path = useAppSelector((state) => selectActiveTabPath(state, 0));
  const focusedPaneIndex = useAppSelector(
    (state) => state.tabs.focusedPaneIndex
  );

  const currentSearchIdRef = useRef<string | null>(null);

  /** 用户主目录：对话框/同步在「尚无活动路径」时默认用 ~，而非根 `/` */
  const [homeDir, setHomeDir] = useState<string | null>(null);
  const bootstrappedRef = useRef(false);

  // 文件查看器状态
  const viewerState = useAppSelector((state) => state.viewer);

  // 批量重命名状态
  const renameState = useAppSelector((state) => state.rename);

  // 目录同步状态
  const syncState = useAppSelector((state) => state.sync);
  const pane1Path = useAppSelector((state) => selectActiveTabPath(state, 1));

  const fileOpsBusy =
    Object.keys(activeOps).length > 0 || conflict != null;

  useCurrentDirectoryWatch({
    pane0Path,
    pane1Path,
    fileOpsBusy,
  });

  const { handleOpenFolder, handleSaveAs } = useNativeDialogs({
    focusedPaneIndex,
    homeDir,
    pane0Path,
    pane1Path,
  });

  const handleMenuAction = useCallback(
    (action: string) => {
      applyMenuAction(action, focusedPaneIndex, {
        onNewTab: () => dispatch(addTab({ paneIndex: focusedPaneIndex })),
        onOpen: () => void handleOpenFolder(),
        onSave: () => void handleSaveAs(),
        onReload: () => window.location.reload(),
        onToggleFullscreen: () => {
          void (async () => {
            try {
              const win = getCurrentWindow();
              await win.setFullscreen(!(await win.isFullscreen()));
            } catch (err) {
              console.error("切换全屏失败:", err);
            }
          })();
        },
        onOpenSettings: () => dispatch(setSettingsOpen(true)),
        onRemoteConnect: () => dispatch(setConnectDialogOpen(true)),
        onCreateDir: (pane) => triggerFilePaneCommand(pane, "create-dir"),
        onDelete: (pane, useTrash) =>
          triggerFilePaneCommand(pane, "delete", { useTrash }),
      });
    },
    [dispatch, focusedPaneIndex, handleOpenFolder, handleSaveAs]
  );

  const handleCliOpenPaths = useCallback(
    (paths: string[]) => {
      dispatchCliOpenPaths(paths, dispatch, focusedPaneIndex);
    },
    [dispatch, focusedPaneIndex]
  );

  useTauriListen(onCliOpenPaths, handleCliOpenPaths);

  // 远程连接状态
  const remoteState = useAppSelector((state) => state.remote);

  // 全局配置状态（主题、列、颜色、字体、布局）
  const configState = useAppSelector((state) => state.config);
  const activeTheme = useMemo(() => getActiveTheme(configState), [configState]);
  const allThemes = useMemo(() => getAllThemes(configState), [configState]);
  const allPresets = useMemo(() => getAllPresets(configState), [configState]);

  const pane0FallbackPath = effectiveDir(pane0Path, homeDir);
  const pane1FallbackPath = effectiveDir(pane1Path, homeDir);

  const handleBrowseCustomStartupPath = useCallback(async () => {
    const selected = await openDirectoryDialog({
      defaultPath: effectiveDir(
        configState.startup.customPath || pane0FallbackPath,
        homeDir
      ),
      title: "选择启动目录",
    });
    if (selected) {
      dispatch(setCustomStartupPath(selected));
    }
  }, [configState.startup.customPath, dispatch, homeDir, pane0FallbackPath]);

  // debounced 自动保存配置（isDirty 变化后 1 秒保存）
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (configState.isDirty && configState.isLoaded) {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        dispatch(saveAppConfig());
      }, 1000);
    }
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [configState.isDirty, configState.isLoaded, dispatch]);

  // 初始化：restore 后按启动偏好 + 活动标签路径加载两窗格
  useEffect(() => {
    dispatch(fetchBookmarks());
    dispatch(loadAppConfig());

    getHomeDir()
      .then((h) => setHomeDir(h))
      .catch(() => setHomeDir("/"));

    const unlistenPromise = onMenuAction(handleMenuAction);

    return () => {
      unlistenPromise.then((unlisten) => unlisten());
    };
  }, [dispatch, handleMenuAction]);

  // 配置与主目录就绪后一次性 bootstrap（尊重 RFC-002 已恢复路径）
  useEffect(() => {
    if (bootstrappedRef.current) return;
    if (!configState.isLoaded || homeDir === null) return;

    bootstrappedRef.current = true;
    const lastSessionPath = getLastSessionPath(loadPersistedTabs());
    const { mode, customPath } = configState.startup;
    const st = store.getState();

    const bootstrapOpts = {
      homeDir,
      startupMode: mode,
      customStartupPath: customPath,
      lastSessionPath,
    };

    const left = resolveBootstrapPath(selectActiveTabPath(st, 0), bootstrapOpts);
    const right = resolveBootstrapPath(selectActiveTabPath(st, 1), bootstrapOpts);

    dispatch(fetchDirectoryForTab({ paneIndex: 0, path: left }));
    dispatch(fetchDirectoryForTab({ paneIndex: 1, path: right }));

    void takePendingCliPaths()
      .then((paths) => {
        if (paths.length === 0) return;
        const pane = store.getState().tabs.focusedPaneIndex as 0 | 1;
        dispatchCliOpenPaths(paths, dispatch, pane);
      })
      .catch(() => {});
  }, [configState.isLoaded, configState.startup, homeDir, dispatch]);

  const updaterCheckedRef = useRef(false);

  // RFC-033：配置加载后可选启动检查更新
  useEffect(() => {
    if (updaterCheckedRef.current) return;
    if (!configState.isLoaded) return;

    const { checkOnStartup, lastCheckTimestamp } = configState.updater;
    if (!shouldCheckOnStartup(checkOnStartup, lastCheckTimestamp)) {
      return;
    }

    updaterCheckedRef.current = true;
    dispatch(setUpdaterLastCheckTimestamp(Date.now()));

    void checkForAppUpdates({ silent: true });
  }, [configState.isLoaded, configState.updater, dispatch]);

  // 监听搜索进度事件
  useEffect(() => {
    const unlistenPromise = onSearchProgress((progress) => {
      if (progress.results.length > 0) {
        dispatch(
          appendResults({
            searchId: progress.searchId,
            results: progress.results,
            scannedCount: progress.scannedCount,
          })
        );
      }
      if (progress.finished) {
        dispatch(finishSearch({ searchId: progress.searchId }));
      }
    });
    return () => {
      unlistenPromise.then((fn) => fn());
    };
  }, [dispatch]);

  // Alt+F7 搜索 / Ctrl+D 添加书签 / Ctrl+B 管理书签
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.altKey && e.key === "F7") {
        e.preventDefault();
        dispatch(setSearchDialogOpen(true));
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
        e.preventDefault();
        dispatch(setBookmarkDialogOpen(true));
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        dispatch(setBookmarkDialogOpen(true));
      }
      // Ctrl+, 打开设置对话框
      if ((e.ctrlKey || e.metaKey) && e.key === ",") {
        e.preventDefault();
        dispatch(setSettingsOpen(true));
      }
      // Ctrl+Shift+N 连接远程服务器
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        dispatch(setConnectDialogOpen(true));
      }
      // Ctrl+Shift+C 目录同步与对比
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "c") {
        e.preventDefault();
        dispatch(
          openSyncDialog({
            leftDir: pane0FallbackPath,
            rightDir: pane1FallbackPath,
          })
        );
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [dispatch, pane0FallbackPath, pane1FallbackPath]);

  /** 发起搜索 */
  const handleSearch = useCallback(
    async (root: string, pattern: string, options: SearchDialogOptions) => {
      try {
        const searchId = await searchFiles(root, pattern, options);
        currentSearchIdRef.current = searchId;
        dispatch(
          startSearch({ searchId, root, pattern, options })
        );
      } catch (err) {
        dispatch(setSearchError(String(err)));
      }
    },
    [dispatch]
  );

  /** 取消搜索 */
  const handleCancelSearch = useCallback(async () => {
    if (currentSearchIdRef.current) {
      try {
        await cancelSearch(currentSearchIdRef.current);
      } catch {
        /* 搜索可能已完成 */
      }
    }
  }, []);

  /** 搜索结果跳转：切换左面板活动标签到目标目录 */
  const handleSearchNavigate = useCallback(
    (dirPath: string) => {
      dispatch(fetchDirectoryForTab({ paneIndex: 0, path: dirPath }));
      dispatch(setSearchDialogOpen(false));
    },
    [dispatch]
  );

  /** 书签变更后自动持久化到磁盘 */
  const persistAfterChange = useCallback(() => {
    setTimeout(() => {
      const state = store.getState() as any;
      const data = bookmarkStateToData(state.bookmarks);
      saveBookmarks(data).catch(() => {});
    }, 0);
  }, []);

  /** 书签导航：切换焦点面板活动标签到目标目录 */
  const handleBookmarkNavigate = useCallback(
    (dirPath: string) => {
      dispatch(fetchDirectoryForTab({ paneIndex: focusedPaneIndex, path: dirPath }));
    },
    [dispatch, focusedPaneIndex]
  );

  /** 文件查看器：切换模式 */
  const handleViewerSwitchMode = useCallback(
    (mode: ViewerMode) => {
      if (viewerState.filePath) {
        dispatch(switchMode({ path: viewerState.filePath, mode }));
      }
    },
    [dispatch, viewerState.filePath]
  );

  /** 文件查看器：加载更多文本 */
  const handleViewerLoadMoreText = useCallback(() => {
    if (viewerState.filePath && !viewerState.textIsEof) {
      dispatch(
        loadTextChunk({
          path: viewerState.filePath,
          offset: viewerState.textOffset,
        })
      );
    }
  }, [dispatch, viewerState.filePath, viewerState.textOffset, viewerState.textIsEof]);

  /** 文件查看器：加载更多十六进制 */
  const handleViewerLoadMoreHex = useCallback(() => {
    if (viewerState.filePath && !viewerState.hexIsEof) {
      dispatch(
        loadHexChunk({
          path: viewerState.filePath,
          offset: viewerState.hexOffset,
        })
      );
    }
  }, [dispatch, viewerState.filePath, viewerState.hexOffset, viewerState.hexIsEof]);

  /** 文件查看器：外部打开 */
  const handleViewerOpenExternal = useCallback(() => {
    if (viewerState.filePath) {
      openWithDefault(viewerState.filePath);
    }
  }, [viewerState.filePath]);

  /** 批量重命名：预览 */
  const handlePreviewRename = useCallback(
    (files: string[], pattern: Parameters<typeof previewRename>[1]) =>
      previewRename(files, pattern),
    []
  );

  /** 批量重命名：执行 */
  const handleExecuteRename = useCallback(
    async (renames: Parameters<typeof executeRename>[0]) => {
      const results = await executeRename(renames);
      dispatch(setHasUndoLog(true));
      refreshBothPanes();
      return results;
    },
    [dispatch, refreshBothPanes]
  );

  /** 批量重命名：撤销 */
  const handleUndoRename = useCallback(async () => {
    const results = await undoLastRename();
    dispatch(setHasUndoLog(false));
    refreshBothPanes();
    return results;
  }, [dispatch, refreshBothPanes]);

  /** Ctrl+Z / Cmd+Z：批量重命名撤销优先；否则撤销最近一次成功完成的移动（RFC-013） */
  useEffect(() => {
    const isEditableKeyboardTarget = (target: EventTarget | null) => {
      const el = target instanceof HTMLElement ? target : null;
      if (!el) return false;
      const tag = el.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
      return el.isContentEditable;
    };

    const handler = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z" || e.shiftKey) {
        return;
      }
      if (isEditableKeyboardTarget(e.target)) return;
      e.preventDefault();
      const hasRenameUndo = store.getState().rename.hasUndoLog;
      if (hasRenameUndo) {
        void handleUndoRename();
      } else {
        void performFileOpUndo();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleUndoRename, performFileOpUndo]);

  /** 目录对比：发起对比 */
  const handleDirCompare = useCallback(
    async (left: string, right: string, options: DirCompareOptions) => {
      dispatch(startCompare());
      try {
        const result = await compareDirectories(left, right, options);
        dispatch(setCompareResult(result));
      } catch (err) {
        dispatch(setCompareError(String(err)));
      }
    },
    [dispatch],
  );

  /** 目录对比：执行同步 */
  const handleDirSync = useCallback(async () => {
    const state = store.getState() as any;
    const { actions, leftDir, rightDir } = state.sync;
    const entries: SyncActionEntry[] = Object.entries(actions).map(
      ([relativePath, action]) => ({ relativePath, action: action as string } as SyncActionEntry),
    );
    if (entries.length === 0) return;
    dispatch(startSync());
    try {
      const result = await syncDirectories(entries, leftDir, rightDir);
      dispatch(setSyncResult(result));
      refreshBothPanes();
    } catch (err) {
      dispatch(setSyncError(String(err)));
    }
  }, [dispatch, refreshBothPanes]);

  /** 目录对比：打开文件 diff */
  const handleOpenFileDiff = useCallback(
    async (relativePath: string) => {
      const state = store.getState() as any;
      const { leftDir, rightDir } = state.sync;
      const leftPath = `${leftDir}/${relativePath}`;
      const rightPath = `${rightDir}/${relativePath}`;
      dispatch(openFileDiff({ leftPath, rightPath }));
      try {
        const result = await compareFilesApi(leftPath, rightPath);
        dispatch(setDiffResult(result));
      } catch {
        dispatch(setDiffResult([]));
      }
    },
    [dispatch],
  );

  /** 远程连接：提交连接配置后发起 IPC 连接，成功后导航到远程根目录 */
  const handleRemoteConnect = useCallback(
    async (config: ConnectDialogConfig) => {
      dispatch(setConnecting(true));
      try {
        const sessionId = await connectRemote(config);
        dispatch(
          addSession({
            id: sessionId,
            protocol: config.protocol,
            host: config.host,
            port: config.port,
            username: config.username,
            connected: true,
            currentPath: "/",
          }),
        );
        dispatch(setConnectDialogOpen(false));
        // 连接成功后，将焦点面板导航到远程根目录
        const remotePath = `remote://${sessionId}/`;
        dispatch(fetchDirectoryForTab({ paneIndex: focusedPaneIndex, path: remotePath }));
      } catch (err) {
        dispatch(setRemoteError(String(err)));
      }
    },
    [dispatch, focusedPaneIndex],
  );

  // 操作完成后自动刷新两个窗格
  const completedCount = Object.keys(activeOps).length;
  useEffect(() => {
    if (completedCount === 0) {
      refreshBothPanes();
    }
  }, [completedCount, refreshBothPanes]);

  const firstActiveOp = Object.values(activeOps)[0];

  const transferActiveLabel =
    firstActiveOp &&
    (firstActiveOp.status === "running" || firstActiveOp.status === "paused")
      ? `${ACTIVE_OP_TYPE_LABEL[firstActiveOp.type] ?? firstActiveOp.type} ${firstActiveOp.progress.filesDone}/${firstActiveOp.progress.filesTotal}`
      : null;

  return (
    <ThemeSwitcher
      activeThemeId={configState.theme.activeThemeId}
      themeColors={activeTheme.colors}
      fontFamily={configState.appearance.fontFamily}
      fontSize={configState.appearance.fontSize}
    >
      <AppShell
        titleBar={{
          isDark: configState.theme.activeThemeId === "dark",
          onThemeToggle: () => {
            const nextId =
              configState.theme.activeThemeId === "dark" ? "light" : "dark";
            dispatch(setActiveTheme(nextId));
          },
          onOpenSettings: () => dispatch(setSettingsOpen(true)),
        }}
      >
        {configState.layout.showToolbar && (
          <BookmarkBar
            visible={bookmarkState.showBar}
            categories={bookmarkState.categories}
            onNavigate={handleBookmarkNavigate}
            onOpenManager={() => dispatch(setBookmarkDialogOpen(true))}
            onToggleBar={() => {
              dispatch(toggleBookmarkBar());
              persistAfterChange();
            }}
          />
        )}

        <div className="relative flex-1 min-h-0 w-full overflow-hidden">
          <SplitterLayout primaryIndex={0} percentage>
              <FilePane paneIndex={0} />
              <FilePane paneIndex={1} />
            </SplitterLayout>
        </div>

        {/* 用户命令条（RFC-023；与交互式 CommandBar 独立） */}
        <UserCommandsPanel
          commands={userCmds.commands}
          isRunning={userCmds.isRunning}
          onRun={userCmds.runSavedCommand}
          onSaveCommands={userCmds.persistCommands}
        />

        {/* 命令行栏（可通过布局配置隐藏） */}
        {configState.layout.showCommandBar && (
          <CommandBar
            cwd={cmdBar.cwd}
            visible={cmdBar.visible}
            inputValue={cmdBar.inputValue}
            onInputChange={cmdBar.setInputValue}
            onExecute={cmdBar.doExecute}
            onKill={cmdBar.doKill}
            onOpenTerminal={cmdBar.doOpenTerminal}
            isRunning={cmdBar.isRunning}
            outputLines={cmdBar.outputLines}
            outputExpanded={cmdBar.outputExpanded}
            onToggleOutput={cmdBar.toggleOutput}
            onClearOutput={cmdBar.doClearOutput}
            onKeyDown={cmdBar.handleKeyDown}
            inputRef={cmdBar.inputRef}
          />
        )}

        {/* 底部状态栏（可通过布局配置隐藏） */}
        {configState.layout.showStatusBar && Object.keys(activeOps).length > 0 && (
          <div
            className="surface-statusbar flex h-6 items-center px-3 text-xs"
            style={{ color: "var(--color-accent)" }}
          >
            正在执行 {Object.keys(activeOps).length} 个操作...
          </div>
        )}
      </AppShell>

      {/* 进度对话框 */}
      {firstActiveOp && firstActiveOp.status === "running" && (
        <ProgressDialog
          type={firstActiveOp.type}
          currentFile={firstActiveOp.progress.currentFile}
          bytesDone={firstActiveOp.progress.bytesDone}
          bytesTotal={firstActiveOp.progress.bytesTotal}
          filesDone={firstActiveOp.progress.filesDone}
          filesTotal={firstActiveOp.progress.filesTotal}
          speedBps={firstActiveOp.progress.speedBps}
          etaSeconds={firstActiveOp.progress.etaSeconds}
          onCancel={() => doCancel(firstActiveOp.id)}
        />
      )}

      {/* 冲突对话框 */}
      <TransferQueuePanel
        pending={pendingQueue}
        activeLabel={transferActiveLabel}
        conflictPaused={!!conflict}
        onRemovePending={cancelPendingQueued}
      />

      {conflict && (
        <ConflictDialog
          sourcePath={conflict.sourcePath}
          destPath={conflict.destPath}
          sourceSize={conflict.sourceSize}
          destSize={conflict.destSize}
          sourceMtime={conflict.sourceMtime}
          destMtime={conflict.destMtime}
          onOverwrite={() => doResolveConflict(conflict.opId, "overwrite")}
          onSkip={() => doResolveConflict(conflict.opId, "skip")}
          onAutoRename={() => doResolveConflict(conflict.opId, "autorename")}
          onOverwriteAll={() => doResolveConflict(conflict.opId, "overwrite_all")}
          onSkipAll={() => doResolveConflict(conflict.opId, "skip_all")}
          onAutoRenameAll={() =>
            doResolveConflict(conflict.opId, "autorename_all")
          }
        />
      )}

      {/* Alt+F7 搜索对话框 */}
      {searchState.dialogOpen && (
        <SearchDialog
          initialDir={pane0FallbackPath}
          isSearching={searchState.isSearching}
          results={searchState.results}
          scannedCount={searchState.scannedCount}
          error={searchState.error}
          onSearch={handleSearch}
          onCancel={handleCancelSearch}
          onClose={() => {
            handleCancelSearch();
            dispatch(setSearchDialogOpen(false));
            dispatch(clearResults());
          }}
          onNavigate={handleSearchNavigate}
        />
      )}

      {/* Ctrl+D / Ctrl+B 书签管理对话框 */}
      <BookmarkDialog
        open={bookmarkState.dialogOpen}
        categories={bookmarkState.categories}
        currentPath={pane0FallbackPath}
        onClose={() => dispatch(setBookmarkDialogOpen(false))}
        onNavigate={handleBookmarkNavigate}
        onAddBookmark={(categoryId, bookmark) => {
          dispatch(addBookmark({ categoryId, bookmark }));
          persistAfterChange();
        }}
        onUpdateBookmark={(categoryId, bookmarkId, name, path) => {
          dispatch(updateBookmark({ categoryId, bookmarkId, name, path }));
          persistAfterChange();
        }}
        onRemoveBookmark={(categoryId, bookmarkId) => {
          dispatch(removeBookmark({ categoryId, bookmarkId }));
          persistAfterChange();
        }}
        onAddCategory={(id, name) => {
          dispatch(addCategory({ id, name }));
          persistAfterChange();
        }}
        onRemoveCategory={(categoryId) => {
          dispatch(removeCategory(categoryId));
          persistAfterChange();
        }}
        onReorderBookmark={(categoryId, fromIndex, toIndex) => {
          dispatch(reorderBookmarks({ categoryId, fromIndex, toIndex }));
          persistAfterChange();
        }}
      />
      {/* Ctrl+M 批量重命名对话框 */}
      {renameState.isDialogOpen && (
        <MultiRenameDialog
          files={renameState.files}
          onPreview={handlePreviewRename}
          onExecute={handleExecuteRename}
          onUndo={handleUndoRename}
          hasUndoLog={renameState.hasUndoLog}
          onClose={() => dispatch(closeRenameDialog())}
        />
      )}

      {/* F3 文件查看器 */}
      <FileViewer
        isOpen={viewerState.isOpen}
        mode={viewerState.mode}
        filePath={viewerState.filePath}
        fileInfo={viewerState.fileInfo}
        textContent={viewerState.textContent}
        textIsEof={viewerState.textIsEof}
        hexLines={viewerState.hexLines}
        hexIsEof={viewerState.hexIsEof}
        loading={viewerState.loading}
        error={viewerState.error}
        onClose={() => dispatch(closeViewer())}
        onSwitchMode={handleViewerSwitchMode}
        onLoadMoreText={handleViewerLoadMoreText}
        onLoadMoreHex={handleViewerLoadMoreHex}
        onOpenExternal={handleViewerOpenExternal}
      />

      {/* Ctrl+Shift+C 目录同步与对比 */}
      {syncState.dialogOpen && (
        <DirCompareView
          leftDir={syncState.leftDir}
          rightDir={syncState.rightDir}
          isComparing={syncState.isComparing}
          entries={syncState.entries}
          actions={syncState.actions}
          statusFilter={syncState.statusFilter}
          isSyncing={syncState.isSyncing}
          syncResult={syncState.syncResult}
          error={syncState.error}
          onCompare={handleDirCompare}
          onSetAction={(relativePath, action) =>
            dispatch(setEntryAction({ relativePath, syncAction: action }))
          }
          onSetFilter={(filter) => dispatch(setStatusFilter(filter))}
          onSync={handleDirSync}
          onOpenDiff={handleOpenFileDiff}
          onClose={() => dispatch(closeSyncDialog())}
        />
      )}

      {/* 文件 diff 对比视图 */}
      {syncState.diffOpen && (
        <FileCompareView
          leftPath={syncState.diffLeftPath}
          rightPath={syncState.diffRightPath}
          lines={syncState.diffLines}
          loading={syncState.diffLoading}
          onClose={() => dispatch(closeFileDiff())}
        />
      )}

      {/* Ctrl+, 设置对话框 */}
      <SettingsDialog
        open={configState.isSettingsOpen}
        onClose={() => dispatch(setSettingsOpen(false))}
        startupMode={configState.startup.mode}
        customStartupPath={configState.startup.customPath}
        onStartupModeChange={(mode) => dispatch(setStartupMode(mode))}
        onCustomStartupPathChange={(path) => dispatch(setCustomStartupPath(path))}
        onBrowseCustomStartupPath={() => void handleBrowseCustomStartupPath()}
        fileOpsAuditLogEnabled={configState.fileOps.auditLogEnabled}
        onFileOpsAuditLogEnabledChange={(enabled) =>
          dispatch(setFileOpsAuditLogEnabled(enabled))
        }
        appVersion={APP_VERSION}
        onCheckForUpdates={() => {
          void checkForAppUpdates().then(() => {
            dispatch(setUpdaterLastCheckTimestamp(Date.now()));
          });
        }}
        updaterCheckOnStartup={configState.updater.checkOnStartup}
        onUpdaterCheckOnStartupChange={(enabled) =>
          dispatch(setUpdaterCheckOnStartup(enabled))
        }
        activeThemeId={configState.theme.activeThemeId}
        themes={allThemes as SettingsTheme[]}
        onThemeChange={(id) => dispatch(setActiveTheme(id))}
        onAddTheme={(t) => dispatch(addCustomTheme(t as any))}
        onRemoveTheme={(id) => dispatch(removeCustomTheme(id))}
        activePresetId={configState.columns.activePresetId}
        presets={allPresets as any}
        onPresetChange={(id) => dispatch(setActivePreset(id))}
        onToggleColumn={(colId) => dispatch(toggleColumnVisibility(colId))}
        onReorderColumns={(presetId, from, to) =>
          dispatch(reorderColumns({ presetId, fromIndex: from, toIndex: to }))
        }
        colorRules={configState.colorRules as SettingsColorRule[]}
        onAddColorRule={(r) => dispatch(addColorRule(r as any))}
        onUpdateColorRule={(r) => dispatch(updateColorRule(r as any))}
        onRemoveColorRule={(id) => dispatch(removeColorRule(id))}
        fontFamily={configState.appearance.fontFamily}
        fontSize={configState.appearance.fontSize}
        onFontFamilyChange={(f) => dispatch(setFontFamily(f))}
        onFontSizeChange={(s) => dispatch(setFontSize(s))}
        rowHeight={configState.appearance.rowHeight}
        onRowHeightChange={(h) => dispatch(setRowHeight(h))}
        showToolbar={configState.layout.showToolbar}
        showCommandBar={configState.layout.showCommandBar}
        showStatusBar={configState.layout.showStatusBar}
        showDriveButtons={configState.layout.showDriveButtons}
        showTabs={configState.layout.showTabs}
        onToggleToolbar={() => dispatch(toggleToolbar())}
        onToggleCommandBar={() => dispatch(toggleCmdBarAction())}
        onToggleStatusBar={() => dispatch(toggleStatusBar())}
        onToggleDriveButtons={() => dispatch(toggleDriveButtons())}
        onToggleTabs={() => dispatch(toggleTabsBar())}
        onResetAll={() => dispatch(resetAppConfig())}
      />

      {/* Ctrl+Shift+N 远程连接对话框 */}
      <ConnectDialog
        open={remoteState.connectDialogOpen}
        connecting={remoteState.connecting}
        error={remoteState.error}
        onConnect={handleRemoteConnect}
        onClose={() => dispatch(setConnectDialogOpen(false))}
      />
    </ThemeSwitcher>
  );
};

export default App;
