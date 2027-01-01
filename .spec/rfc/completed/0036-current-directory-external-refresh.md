# RFC 0036: Current Directory External Refresh

**Status:** Implemented

| 字段 | 值 |
| --- | --- |
| **编号** | RFC-036 |
| **标题** | Current Directory External Refresh（当前目录外部变更自动刷新） |
| **阶段** | Phase 6 — TC Parity Closure |
| **作者** | Goofy Core Team |
| **创建日期** | 2026-08-08 |
| **最后更新** | 2026-11-21 |
| **依赖** | RFC-001（文件操作与列表刷新）、RFC-002（双窗格活动标签路径） |

---

## Summary

当用户在两窗格中浏览**本地当前目录**时，若外部进程（Finder、终端、其他应用）修改该目录**直接子项**，Explorasa 应自动刷新对应窗格文件列表，无需手动 F5 或重新进入目录。

本 RFC **不**监听整盘、不递归监听子目录内容、不覆盖远程或归档内路径。

---

## Context

RFC-001 仅在**应用内**文件操作完成后调用 `refreshBothPanes()`。用户在 Explorasa 打开目录的同时，用系统工具增删文件时，列表会停留在旧快照，与 Total Commander「外部变更后刷新当前列表」体验不符。

---

## Goals

### P0（必须）

1. **仅当前目录**：每个窗格只 watch 其**活动标签**的 `path`（`selectActiveTabPath`），最多 2 个本地目录。
2. **直接子项变更**：新建/删除/重命名当前目录下的文件或文件夹时触发刷新；子目录**内部**变更不触发（避免无意义 `list_dir`）。
3. **路径切换时清理**：导航到新目录、切到远程/归档、或路径变为空时，**先卸载**旧 watcher，再按需挂载新 watcher。
4. **与内部操作共存**：`activeOperations` 或冲突对话框进行中时，忽略外部 watch 事件（内部完成时已有 `refreshBothPanes`）。
5. **debounce**：300ms 内同一目录多次 fs 事件合并为一次刷新。

### P1（可选，本 RFC 不阻塞结案）

- 窗格重新获得焦点时兜底刷新（`tauri://focus`）
- 导航瞬间清空 `entries` 避免旧列表闪烁
- `last_emit` debounce map 在路径切换时 prune

---

## Non-Goals

- 不 watch 子目录树、不建立全盘索引（见 RFC-004 搜索索引方案，未实现）
- 不 watch `remote://`、归档内虚拟路径
- 不替代 RFC-001 内部操作完成后的 `refreshBothPanes`
- 不监听文件**内容**变更（仅目录列表级 create/delete/rename）

---

## Design

### 架构

```
pane0Path / pane1Path (Redux)
    ↓ resolveWatchableDirPath (skip remote/archive)
sync_current_dir_watches { pane0, pane1 }
    ↓ Rust DirWatchHandle background thread
notify::RecommendedWatcher per pane (max 2)
    ↓ direct-child filter + 300ms debounce
emit "current-dir-changed" { path }
    ↓ useCurrentDirectoryWatch
fetchDirectoryForTab(matching pane)
```

### 路径切换与清理（Cleanup）

`sync_current_dir_watches` 每次调用对**每个窗格**执行：

1. `watchers[pane] = None` — drop `RecommendedWatcher`，OS 订阅解除
2. `pane_paths[pane] = None`
3. 若新路径为可 watch 的本地目录 → 创建新 watcher；否则结束（远程/归档/null）

前端 `useEffect` 在 `watch0` / `watch1` 变化时自动 re-sync，无需单独 unmount API。

### 事件过滤

Rust `is_listing_change_for_dir(watched, event_path)`：

- `event_path == watched` → 刷新
- `event_path.parent() == Some(watched)` → 刷新（直接子项）
- 更深路径（孙子文件）→ **忽略**

notify 使用 `RecursiveMode::Recursive` 注册，由上述过滤器限制刷新语义。

### 前端可 watch 判定

`resolveWatchableDirPath(path)` 返回 `null` 当：

- 路径为空
- `remote://` 前缀
- `parseVirtualPath(path).isArchive`（归档内路径）

---

## Implementation Scope

| 位置 | 职责 |
| --- | --- |
| `apps/desktop/src-tauri/Cargo.toml` | `notify = "7"` |
| `apps/desktop/src-tauri/src/commands/dir_watch_commands.rs` | `DirWatchHandle`、`sync_current_dir_watches`、debounce、emit |
| `apps/desktop/src-tauri/src/lib.rs` | `manage(DirWatchHandle)`、注册 command |
| `apps/desktop/src/api/dir-watch-bridge.ts` | `syncCurrentDirWatches`、`onCurrentDirChanged` |
| `apps/desktop/src/utils/watchableDirPath.ts` | `resolveWatchableDirPath`、`normalizeWatchPath` |
| `apps/desktop/src/hooks/useCurrentDirectoryWatch.ts` | 路径 sync + 事件 → `fetchDirectoryForTab` |
| `apps/desktop/src/App.tsx` | 接入 hook；`fileOpsBusy` 门控 |
| `apps/desktop/src/e2e/tauriInvokeMock.ts` | E2E noop stub |

---

## Acceptance Criteria

- [x] 本地目录 A 打开时，终端 `touch A/new.txt` → 列表自动出现 `new.txt`（≤1s）
- [x] 导航到目录 B → 对 A 的后续外部改动**不再**刷新当前窗格
- [x] 切换到 `remote://` → watcher 卸载，无 Rust panic
- [x] 应用内 copy/move/delete 进行中，外部事件不触发重复刷新风暴
- [x] `pnpm --filter @goofy/desktop test` 全绿（含 `watchableDirPath.test.ts`、`useCurrentDirectoryWatch.test.tsx`）
- [x] `cargo test dir_watch_commands` 通过

---

## Implementation Checklist

- [x] Rust `dir_watch_commands.rs` + `notify` 依赖
- [x] `sync_current_dir_watches` IPC + `current-dir-changed` 事件
- [x] 路径切换时 drop 旧 watcher
- [x] 前端 `useCurrentDirectoryWatch` + `App.tsx` 接入
- [x] `resolveWatchableDirPath` 过滤 remote/archive
- [x] 单元测试（Rust `watcher_detects_direct_child_and_drops_old_dir_on_switch` + Jest `useCurrentDirectoryWatch.test.tsx`）
- [x] 更新 ROADMAP / TASK_TRACKING 为 Implemented 并归档至 `.spec/rfc/completed/`

---

## Risks

| 风险 | 缓解 |
| --- | --- |
| notify 在部分 FS 上事件过多 | 直接子项过滤 + 300ms debounce |
| 自有 file op 与 watch 双刷新 | `fileOpsBusy` 跳过外部 refresh |
| 路径切换后 channel 中陈旧 fs 事件 | 按当前 `pane_paths` 过滤，不匹配则丢弃 |
| Linux inotify watch 数量 | 仅 2 个目录，可忽略 |

---

## Related

- RFC-001 §「操作完成后自动刷新」— 内部操作路径
- RFC-004 §索引文件监听 — 不同域，未实现
- RFC-034 — 拖放修饰键（独立）
