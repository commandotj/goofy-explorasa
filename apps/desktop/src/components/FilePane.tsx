import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { ColumnDef } from "@tanstack/react-table";
import { ArchiveIcon } from "@radix-ui/react-icons";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import {
  fetchDirectoryForTab,
  selectActiveTab,
  setFocusedPane,
} from "../app/tabsSlice";
import {
  ResizableTable,
  PathBreadcrumb,
  DeviceBar,
  CreateDirDialog,
  DeleteConfirmDialog,
  DELETE_TO_TRASH,
  CompressDialog,
  RemoteIndicator,
  joinPath,
  formatSize,
} from "@goofy/ui";
import type { DeviceInfo } from "@goofy/ui";
import type { FileEntry } from "../api/tauri-bridge";
import { listDrives } from "../api/tauri-bridge";
import { isArchiveFile, parseVirtualPath, compressFiles } from "../api/archive-bridge";
import {
  getVfsCapsSync,
  parentDisplayPath,
} from "../api/vfs-bridge";
import { useFileOps } from "../hooks/useFileOps";
import { useFilePaneDragDrop } from "../hooks/useFilePaneDragDrop";
import { useFilePaneCommands } from "../hooks/useFilePaneCommands";
import { useKeyboardNav } from "../hooks/useKeyboardNav";
import type { QuickSearchState } from "../hooks/useKeyboardNav";
import { openViewer } from "../app/viewerSlice";
import { openWithDefault } from "../api/viewer-bridge";
import { openRenameDialog } from "../app/renameSlice";
import {
  getActivePreset,
  type ColumnConfig,
  type ColorRule,
} from "../app/configSlice";
import { resolveColorRuleForeground } from "../app/colorRuleTheme";
import { isRemotePath, parseRemotePath, disconnectRemote, buildRemotePath } from "../api/remote-bridge";
import { removeSession } from "../app/remoteSlice";

const fileDateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: "short",
  timeStyle: "short",
});

/* ------------------------------------------------------------------ */
/*  类型                                                               */
/* ------------------------------------------------------------------ */

interface FilePaneEntry extends FileEntry {
  name: string;
  isDirectory: boolean;
  size?: number;
  mtime?: number;
  childPath?: string;
  archiveInner?: string;
}

/* ------------------------------------------------------------------ */
/*  颜色规则匹配工具函数                                               */
/* ------------------------------------------------------------------ */

/** 将 glob 模式 "*.{exe,bat}" 转换为正则表达式 */
const globToRegex = (pattern: string): RegExp => {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/\?/g, ".");

  const expanded = escaped.replace(/\\\{([^}]+)\\\}/g, (_m, inner: string) => {
    return `(${inner.split(",").join("|")})`;
  });

  return new RegExp(`^${expanded}$`, "i");
};

/** 根据颜色规则匹配文件，返回最高优先级的匹配规则（无匹配返回 undefined） */
const matchColorRule = (
  entry: FilePaneEntry,
  rules: ColorRule[]
): ColorRule | undefined => {
  const matched = rules.filter((rule) => {
    if (rule.matchType === "attribute") {
      if (rule.attribute === "directory" && entry.isDirectory) return true;
      if (rule.attribute === "hidden" && entry.name.startsWith(".")) return true;
      return false;
    }
    try {
      return globToRegex(rule.pattern).test(entry.name);
    } catch {
      return false;
    }
  });
  if (matched.length === 0) return undefined;
  return matched.sort((a, b) => b.priority - a.priority)[0];
};

/* ------------------------------------------------------------------ */
/*  QuickSearchOverlay 子组件                                          */
/* ------------------------------------------------------------------ */

const QuickSearchOverlay: React.FC<QuickSearchState> = ({
  isActive,
  query,
  matchCount,
}) => {
  if (!isActive) return null;
  return (
    <div className="absolute bottom-1 left-2 right-2 z-20 bg-gray-800/90 dark:bg-gray-700/95 text-white text-sm px-3 py-1.5 rounded-md flex items-center gap-2 shadow-lg">
      <span className="text-teal-400 font-semibold select-none">搜索:</span>
      <span className="font-mono tracking-wide">{query}</span>
      <span className="ml-auto text-gray-400 text-xs">
        {matchCount} 个匹配
      </span>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/*  FilePane 主组件                                                    */
/* ------------------------------------------------------------------ */

const FilePane: React.FC<{ paneIndex: 0 | 1 }> = ({ paneIndex }) => {
  const dispatch = useAppDispatch();
  const activeTab = useAppSelector((state) => selectActiveTab(state, paneIndex));
  const currentPath = activeTab?.path ?? "";
  const entries = activeTab?.entries ?? [];
  const configState = useAppSelector((state) => state.config);
  const activePreset = useMemo(() => getActivePreset(configState), [configState]);
  const colorRules = configState.colorRules;
  const layoutConfig = configState.layout;
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const contentRef = useRef<HTMLDivElement>(null);
  const [tableHeight, setTableHeight] = useState<number>(400);
  const [devices, setDevices] = useState<DeviceInfo[]>([]);
  const [showCreateDir, setShowCreateDir] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<{
    paths: string[];
    preferPermanent: boolean;
  } | null>(null);
  const [showCompress, setShowCompress] = useState(false);
  const [renamingIndex, setRenamingIndex] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const { doCopy, doMove, doDelete, doRename, doCreateDir } = useFileOps();

  const currentVP = parseVirtualPath(currentPath);
  const vfsCaps = getVfsCapsSync(currentPath);

  /** 当前路径是否处于归档内部 */
  const isInArchive = currentVP.isArchive;

  /** 当前路径是否为远程路径 */
  const isRemote = isRemotePath(currentPath);
  const remoteParsed = isRemote ? parseRemotePath(currentPath) : null;
  const remoteSession = useAppSelector((state) =>
    remoteParsed ? state.remote.sessions[remoteParsed.sessionId] : null
  );

  /** 可见条目（过滤隐藏文件） */
  const visibleEntries = entries.filter(
    (entry: FilePaneEntry) => !entry.name.startsWith(".")
  );

  const navigateToPath = useCallback(
    (nextPath: string) => {
      if (!nextPath) return;
      dispatch(fetchDirectoryForTab({ paneIndex, path: nextPath }));
    },
    [dispatch, paneIndex]
  );

  /** 选中项按行号存储：目录切换或列表内容变化（删除/移动/外部修改）后行号失效，清空选择 */
  const entryNames = visibleEntries.map((e: FilePaneEntry) => e.name).join("/");
  useEffect(() => {
    setSelectedRowKeys([]);
  }, [currentPath, entryNames]);

  /** 获取选中文件的完整路径列表（优先用选中项，否则用光标所在项） */
  const getSelectedPaths = useCallback(
    (fallbackCursorIndex?: number): string[] => {
      const keys =
        selectedRowKeys.length > 0
          ? selectedRowKeys
          : fallbackCursorIndex != null
            ? [fallbackCursorIndex]
            : [];
      return keys
        .map((key) => {
          const entry = visibleEntries[key as number];
          if (!entry || !currentPath) return null;
          if (entry.childPath) return entry.childPath;
          return joinPath(currentPath, entry.name);
        })
        .filter(Boolean) as string[];
    },
    [selectedRowKeys, visibleEntries, currentPath]
  );

  const dragDropEnabled = vfsCaps.dragSource && vfsCaps.dragTarget;
  const {
    rowDraggable,
    isDragOver,
    handleRowDragStart,
    handleRowDragEnd,
    handleDragEnter,
    handleDragOver,
    handleDrop,
  } = useFilePaneDragDrop({
    paneIndex,
    dragDropEnabled,
    getSelectedPaths,
  });

  /* ---- 键盘导航 hook ---- */
  const { cursorIndex, setCursorIndex, isFocused, quickSearch } =
    useKeyboardNav({
      paneIndex,
      entries: visibleEntries,
      currentPath: currentPath,
      selectedRowKeys,
      onSelectionChange: setSelectedRowKeys,
      onNavigateToDir: (dirName, childPath) => {
        navigateToPath(childPath ?? joinPath(currentPath, dirName));
      },
      onNavigateToArchive: (fileName, childPath) => {
        navigateToPath(childPath ?? joinPath(currentPath, fileName));
      },
      onNavigateToParent: () => {
        if (isRemote && remoteParsed) {
          const remoteParts = remoteParsed.remotePath.split("/").filter(Boolean);
          if (remoteParts.length > 0) {
            const parentRemote = "/" + remoteParts.slice(0, -1).join("/");
            const parentPath = buildRemotePath(
              remoteParsed.sessionId,
              parentRemote || "/"
            );
            navigateToPath(parentPath);
          }
          return;
        }
        const parent = parentDisplayPath(currentPath);
        if (parent) navigateToPath(parent);
      },
      renamingIndex,
      onStartRename: (idx) => {
        const entry = visibleEntries[idx];
        if (entry) {
          setRenamingIndex(idx);
          setRenameValue(entry.name);
        }
      },
      onCopy: () => {
        doCopy(paneIndex, getSelectedPaths(cursorIndex));
      },
      onMove: () => {
        doMove(paneIndex, getSelectedPaths(cursorIndex));
      },
      onDelete: (useTrash) => {
        const paths = getSelectedPaths(cursorIndex);
        if (paths.length === 0) return;
        setDeleteConfirm({ paths, preferPermanent: !useTrash });
      },
      onCreateDir: () => {
        setShowCreateDir(true);
      },
      onViewFile: (filePath) => {
        dispatch(openViewer(filePath));
      },
      onOpenExternal: (filePath) => {
        openWithDefault(filePath);
      },
      onMultiRename: () => {
        const paths = getSelectedPaths(cursorIndex);
        if (paths.length > 0) {
          dispatch(openRenameDialog(paths));
        }
      },
      containerRef,
    });

  useFilePaneCommands({
    paneIndex,
    onCreateDir: () => setShowCreateDir(true),
    onDelete: (useTrash) => {
      const paths = getSelectedPaths(cursorIndex);
      if (paths.length === 0) return;
      setDeleteConfirm({ paths, preferPermanent: !useTrash });
    },
  });

  /* ---- 表格高度自适应 ---- */
  useEffect(() => {
    function updateHeight() {
      if (contentRef.current) {
        setTableHeight(contentRef.current.clientHeight);
      }
    }
    updateHeight();
    window.addEventListener("resize", updateHeight);
    return () => window.removeEventListener("resize", updateHeight);
  }, []);

  /* ---- 加载磁盘设备列表 ---- */
  useEffect(() => {
    listDrives().then((data) => {
      const filterLogicalDisks = (raw: DeviceInfo[]) =>
        raw
          .map((dev) => ({
            ...dev,
            mountpoints: dev.mountpoints.filter(
              (mp) =>
                (mp.path === "/" || mp.path.startsWith("/Volumes/")) &&
                !/^\/Volumes\/(Preboot|Recovery|VM)$/.test(mp.path) &&
                !mp.path.startsWith("/System/Volumes/")
            ),
          }))
          .filter((dev) => dev.mountpoints.length > 0);
      let logicalDisks = filterLogicalDisks(data);
      const seen = new Set<string>();
      logicalDisks = logicalDisks
        .map((dev) => ({
          ...dev,
          mountpoints: dev.mountpoints.filter((mp) => {
            if (seen.has(mp.path)) return false;
            seen.add(mp.path);
            return true;
          }),
        }))
        .filter((dev) => dev.mountpoints.length > 0);
      setDevices(logicalDisks);
    });
  }, []);

  /** 就地重命名提交 */
  const handleRenameSubmit = useCallback(() => {
    if (renamingIndex === null) return;
    const entry = visibleEntries[renamingIndex];
    if (!entry || !currentPath) return;
    const trimmed = renameValue.trim();
    if (trimmed && trimmed !== entry.name) {
      const oldPath = joinPath(currentPath, entry.name);
      doRename(oldPath, trimmed, paneIndex);
    }
    setRenamingIndex(null);
    setRenameValue("");
  }, [
    renamingIndex,
    renameValue,
    visibleEntries,
    currentPath,
    paneIndex,
    doRename,
  ]);

  /* ---- 列定义（根据 Redux configSlice 动态生成） ---- */

  /** 名称列的特殊渲染器（就地重命名 + 归档图标 + 颜色规则） */
  const renderNameCell = useCallback(
    (row: { original: FileEntry; index: number }) => {
      const record = row.original;
      const idx = row.index;

      if (renamingIndex === idx) {
        return (
          <input
            autoFocus
            className="w-full px-1 py-0 border border-teal-500 rounded text-sm bg-white dark:bg-gray-700 dark:text-gray-100 focus:outline-none"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.stopPropagation();
                handleRenameSubmit();
              } else if (e.key === "Escape") {
                setRenamingIndex(null);
                setRenameValue("");
              }
            }}
            onBlur={handleRenameSubmit}
          />
        );
      }

      const nameIsArchive = !record.isDirectory && isArchiveFile(record.name);
      const rule = matchColorRule(record, colorRules);

      const colorStyle: React.CSSProperties = rule
        ? {
            color: resolveColorRuleForeground(
              rule.id,
              rule.foreground,
              configState.theme.activeThemeId === "light" ? "light" : "dark",
            ),
            ...(rule.background ? { backgroundColor: rule.background } : {}),
          }
        : {};

      const colorClasses = [
        rule?.bold ? "font-bold" : "",
        rule?.italic ? "italic" : "",
      ]
        .filter(Boolean)
        .join(" ");

      const defaultColorCls = !rule
        ? nameIsArchive
          ? "text-amber-600 dark:text-amber-400"
          : "text-blue-700 dark:text-blue-400"
        : "";

      return (
        <a
          onClick={() => {
            if (!currentPath) return;
            if (record.isDirectory || nameIsArchive) {
              const nextPath =
                record.childPath ?? joinPath(currentPath, record.name);
              dispatch(fetchDirectoryForTab({ paneIndex, path: nextPath }));
            }
          }}
          className={`cursor-pointer hover:underline ${defaultColorCls} ${colorClasses}`}
          style={colorStyle}
        >
          {nameIsArchive && (
            <ArchiveIcon
              aria-hidden="true"
              className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]"
            />
          )}
          {record.name}
        </a>
      );
    },
    [renamingIndex, renameValue, handleRenameSubmit, colorRules, currentPath, dispatch, paneIndex]
  );

  /** 根据 ColumnConfig 生成 TanStack ColumnDef */
  const buildColumnDef = useCallback(
    (colCfg: ColumnConfig): ColumnDef<FileEntry, any> => {
      const base: Partial<ColumnDef<FileEntry, any>> = {
        id: colCfg.id,
        header: colCfg.label,
        size: colCfg.width,
      };

      switch (colCfg.id) {
        case "name":
          return {
            ...base,
            accessorKey: "name",
            cell: ({ row }) => renderNameCell(row),
          } as ColumnDef<FileEntry, any>;

        case "mtime":
          return {
            ...base,
            accessorKey: "mtime",
            cell: ({ row }) => {
              const mtime = row.original.mtime;
              return mtime ? fileDateTimeFormatter.format(mtime) : "";
            },
          } as ColumnDef<FileEntry, any>;

        case "size":
          return {
            ...base,
            accessorKey: "size",
            cell: ({ row }) =>
              row.original.isDirectory ? "" : formatSize(row.original.size),
            meta: { align: "right" },
          } as ColumnDef<FileEntry, any>;

        case "type":
          return {
            ...base,
            accessorKey: "isDirectory",
            cell: ({ getValue }) =>
              (getValue() as boolean) ? "Folder" : "File",
          } as ColumnDef<FileEntry, any>;

        case "ext":
          return {
            ...base,
            accessorFn: (row: FileEntry) => {
              const dotIdx = row.name.lastIndexOf(".");
              return dotIdx > 0 ? row.name.slice(dotIdx + 1) : "";
            },
          } as ColumnDef<FileEntry, any>;

        case "permissions":
          return {
            ...base,
            accessorKey: "permissions",
            cell: () => "-",
          } as ColumnDef<FileEntry, any>;

        case "owner":
          return {
            ...base,
            accessorKey: "owner",
            cell: () => "-",
          } as ColumnDef<FileEntry, any>;

        default:
          return {
            ...base,
            accessorKey: colCfg.accessor,
          } as ColumnDef<FileEntry, any>;
      }
    },
    [renderNameCell]
  );

  const columns: ColumnDef<FileEntry, any>[] = useMemo(
    () =>
      activePreset.columns
        .filter((c) => c.visible)
        .map(buildColumnDef),
    [activePreset, buildColumnDef]
  );

  /* ---- 面包屑导航 ---- */
  const handleBreadcrumbClick = (index: number) => {
    const parts = currentPath.split(/[\\/]/).filter(Boolean);
    let newPath = "";
    if (parts.length > 0) {
      newPath = "/" + parts.slice(0, index + 1).join("/");
      if (/^[A-Za-z]:$/.test(parts[0])) {
        newPath = parts.slice(0, index + 1).join("\\");
      }
    } else {
      newPath = "/";
    }
    dispatch(fetchDirectoryForTab({ paneIndex, path: newPath }));
  };

  const handleDeviceClick = (mountPath: string) => {
    dispatch(fetchDirectoryForTab({ paneIndex, path: mountPath }));
  };

  /* ---- 焦点指示器样式 ---- */
  const focusRingCls = isFocused
    ? "ring-2 ring-teal-500 dark:ring-teal-400"
    : "ring-1 ring-gray-300 dark:ring-gray-600";

  /* ---- 点击窗格任意位置时激活并获取键盘焦点 ---- */
  const handlePaneMouseDown = useCallback(
    (e: React.MouseEvent) => {
      const target = e.target as HTMLElement;
      if (
        target.closest(
          "input, textarea, button, [contenteditable='true'], [role='dialog']"
        )
      ) {
        return;
      }
      dispatch(setFocusedPane(paneIndex));
      containerRef.current?.focus({ preventScroll: true });
    },
    [dispatch, paneIndex]
  );

  const handleFocus = useCallback(() => {
    if (!isFocused) {
      dispatch(setFocusedPane(paneIndex));
    }
  }, [isFocused, dispatch, paneIndex]);

  return (
    <div
      ref={containerRef}
      className={`flex flex-col h-full outline-none rounded transition-shadow ${focusRingCls}`}
      tabIndex={0}
      data-testid={`file-pane-${paneIndex}`}
      onMouseDown={handlePaneMouseDown}
      onFocus={handleFocus}
    >
      {layoutConfig.showDriveButtons && (
        <DeviceBar
          devices={devices}
          currentPath={currentPath}
          onDeviceClick={handleDeviceClick}
        />
      )}
      <div className="surface-panel flex h-8 shrink-0 items-center gap-2 border-b px-4">
        {isRemote && remoteSession && (
          <RemoteIndicator
            connected={remoteSession.connected}
            protocol={remoteSession.protocol}
            host={remoteSession.host}
            onDisconnect={() => {
              if (remoteParsed) {
                disconnectRemote(remoteParsed.sessionId).catch(() => {});
                dispatch(removeSession(remoteParsed.sessionId));
              }
            }}
          />
        )}
        <PathBreadcrumb
          path={isRemote && remoteParsed ? remoteParsed.remotePath : currentPath}
          onClick={handleBreadcrumbClick}
        />
      </div>

      {/* 文件列表区域（含快速搜索浮层） */}
      <div
        className={`flex-1 min-h-0 relative transition-shadow ${
          isDragOver ? "ring-2 ring-teal-400 dark:ring-teal-500 ring-inset" : ""
        }`}
        ref={contentRef}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        <div className="overflow-y-auto h-full box-border">
          <ResizableTable
            key={currentPath}
            columns={columns}
            dataSource={visibleEntries.map(
              (entry: FileEntry, idx: number) => ({
                ...entry,
                key: idx,
              })
            )}
            selectedRowKeys={selectedRowKeys}
            onRowSelectionChange={setSelectedRowKeys}
            cursorIndex={cursorIndex}
            isFocused={isFocused}
            onRowClick={setCursorIndex}
            rowDraggable={rowDraggable}
            onRowDragStart={handleRowDragStart}
            onRowDragEnd={handleRowDragEnd}
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
          />
        </div>
        <QuickSearchOverlay {...quickSearch} />
      </div>

      {/* 底部状态栏（每窗格；受 layout.showStatusBar 控制） */}
      {layoutConfig.showStatusBar && (
        <div
          data-testid="file-pane-status-bar"
          className="flex h-7 shrink-0 items-center surface-statusbar px-4 py-1 text-xs leading-none"
        >
        <span>{entries.length} items, 已选中 {selectedRowKeys.length} 项</span>
        {activeTab?.vfsError && (
          <span
            data-testid="vfs-error"
            className="ml-2 text-red-500 dark:text-red-400"
            role="alert"
          >
            {activeTab.vfsError}
          </span>
        )}
        {isInArchive && (
          <span className="ml-2 text-amber-500 dark:text-amber-400">
            [归档浏览]
          </span>
        )}
        {isRemote && (
          <span className="ml-2 text-teal-500 dark:text-teal-400">
            [远程]
          </span>
        )}
        <span className="ml-auto flex gap-1">
          {!isInArchive && !isRemote && vfsCaps.mkdir && (
            <>
              <button
                type="button"
                className="px-2 py-0.5 rounded text-xs bg-teal-600 hover:bg-teal-700 text-white transition-colors"
                title="新建文件夹 (F7)"
                onClick={() => setShowCreateDir(true)}
              >
                新建文件夹
              </button>
              <button
                type="button"
                className="px-2 py-0.5 rounded text-xs bg-amber-500 hover:bg-amber-600 text-white transition-colors"
                title="删除 (F8)"
                onClick={() => {
                  const paths = getSelectedPaths(cursorIndex);
                  if (paths.length === 0) return;
                  setDeleteConfirm({ paths, preferPermanent: false });
                }}
              >
                删除
              </button>
            </>
          )}
          {!isInArchive && !isRemote && selectedRowKeys.length > 0 && (
            <button
              type="button"
              className="px-2 py-0.5 rounded text-xs bg-teal-500 hover:bg-teal-600 text-white transition-colors"
              onClick={() => setShowCompress(true)}
            >
              打包
            </button>
          )}
        </span>
      </div>
      )}

      {/* F7 新建文件夹 */}
      {showCreateDir && (
        <CreateDirDialog
          currentPath={currentPath}
          onCreate={(name) => {
            doCreateDir(currentPath, name, paneIndex);
            setShowCreateDir(false);
          }}
          onCancel={() => setShowCreateDir(false)}
        />
      )}

      {/* F8 / Del 删除确认 */}
      {deleteConfirm && (
        <DeleteConfirmDialog
          paths={deleteConfirm.paths}
          preferPermanent={deleteConfirm.preferPermanent}
          onConfirm={(choice) => {
            doDelete(
              deleteConfirm.paths,
              choice === DELETE_TO_TRASH
            );
            setDeleteConfirm(null);
          }}
          onCancel={() => setDeleteConfirm(null)}
        />
      )}

      {/* 打包对话框 */}
      {showCompress && (
        <CompressDialog
          files={getSelectedPaths(cursorIndex)}
          defaultDir={currentPath}
          onConfirm={({ archivePath, format }) => {
            const sources = getSelectedPaths(cursorIndex);
            compressFiles(sources, archivePath, format)
              .then(() => {
                setShowCompress(false);
                dispatch(fetchDirectoryForTab({ paneIndex, path: currentPath }));
              })
              .catch((err) => {
                window.alert(`打包失败: ${err}`);
              });
          }}
          onCancel={() => setShowCompress(false)}
        />
      )}
    </div>
  );
};

export default FilePane;
