# RFC-022: Customization & Tab Parity

**Status:** Approved — P2 cross-pane drag-and-drop landed

| 字段         | 值                                      |
| ------------ | --------------------------------------- |
| **编号**     | RFC-022                                 |
| **标题**     | Customization & Tab Parity              |
| **阶段**     | Phase 6 — TC Parity Closure             |
| **作者**     | Explorasa Core Team                     |
| **创建日期** | 2026-07-24                              |
| **最后更新** | 2026-07-25                              |
| **依赖**     | RFC-002、RFC-012、RFC-003、RFC-016      |

---

## Summary

补齐 **RFC-012**（缩略图网格、Git 列、快捷键自定义 UI）与 **RFC-002** P1/P2（标签拖拽排序、标签颜色、标签/窗格间拖文件）。

**2026-07-25 增量**：P2 窗格间拖放可工作；RFC 合并为单节「P2 窗格间拖放」；不变量 + 回归测试 `filePaneDropRegression`；`applyFilePaneDropCommit` 统一 App/测试契约。

**2026-07-24 增量**：P2 前端首版（HTML5 `draggable`）；P0/P1 仍待开始。

---

## Goals

### P0

1. **缩略图/网格视图** 切换（图片/视频优先；列表 ↔ 网格）。
2. **标签拖拽排序**（`@dnd-kit/sortable` 用于 `TabBar`）。

### P1

3. 可选 **Git 状态列**（`git status --porcelain` 或 libgit2，性能可配置）。
4. **标签颜色标记**；右键菜单：关闭其他/关闭右侧（RFC-002 P1 剩余项核对）。
5. **设置 → 快捷键** 可编辑映射（与 RFC-003 联动）。

### P2

6. **窗格间拖放文件**（左 ↔ 右 `FilePane`；默认复制，**Shift+放下 = 移动**）。
7. **标签间拖放文件**（拖到另一标签路径；与 RFC-002 P2 对齐）— ⏳ 未开始。

### 伴随 UX（无独立编号）

- **禁用 Chromium 默认右键菜单**（`contextmenu` → `preventDefault`），为后续自定义文件列表右键菜单铺路。

---

## P2 窗格间拖放

### 行为

| 操作 | 语义 |
|------|------|
| 拖放到对侧窗格 | **复制**（等同 **F5**） |
| Shift + 拖放 | **移动**（等同 **F6**） |
| 同窗格内放下 | 拒绝 |
| 远程 / 归档路径 | 目标 `enabled: false`，拒绝 |
| 重复文件 | 与 F5 相同冲突对话框（`doCopy` → `useFileOps`） |

### 不变量（硬规则，改代码不得违反）

1. **`tauri.conf.json` → `"dragDropEnabled": false`**（验收：`filePaneDropRegression` 读配置断言）
2. **跨窗格复制/移动必须 `doCopy(sourcePaneIndex, paths)` / `doMove(...)`** — 禁止 `doCopyTo(destDir)`、禁止 `copyFiles()` 直连
3. **App 仅通过 `applyFilePaneDropCommit(detail, { doCopy, doMove })` 接线**（`filePaneDropBridge.ts`）
4. **`dropHandled` 不得阻断连续拖放**：每次 `dragstart` 清零；`dragend` 超时亦清零
5. **Shift+放下 = 移动**：**仅 drop 时**判定（`getModifierState` / `shiftKey` / `mouseup`）；**dragstart 不读 Shift、不拦拖放**
6. **真壳验证**：`pnpm desktop`；纯 Vite 无效；改 `tauri.conf` 须全进程重启

### 数据流

```
ResizableTable (draggable)
  → useFilePaneDragDrop.handleRowDragStart → writeFilePaneDragData
  → handleFilePaneDropEvent / 全局 capture / dragend 兜底
  → commitFilePaneDrop → requestFilePaneDropCommit
  → App: applyFilePaneDropCommit → doCopy | doMove
  → useFileOps（队列、进度、冲突对话框、刷新 — 与 F5 相同）
```

### 关键模块

| 文件 | 职责 |
|------|------|
| `apps/desktop/src-tauri/tauri.conf.json` | `dragDropEnabled: false` |
| `filePaneDragDrop.ts` | MIME + `activeDragPayload` 内存会话 |
| `filePaneDropAction.ts` | drop 解析、`dropHandled` 生命周期、全局 listener |
| `filePaneDropBridge.ts` | `requestFilePaneDropCommit`、`applyFilePaneDropCommit` |
| `App.tsx` | 订阅 `FILE_PANE_DROP_COMMIT_EVENT` |
| `useFilePaneDragDrop.ts` | 窗格 hook |
| `ResizableTable.tsx` | 行 `draggable` |

### 平台约束

| 层 | 约束 |
|----|------|
| **Tauri** | 默认 OS 拖放与 HTML5 DnD 互斥 → 必须 `dragDropEnabled: false`；副作用：Finder 拖入暂不支持 |
| **WebKit** | `getData()` 常空 → 内存 `activeDragPayload` |
| **WebKit** | 常 `dragend` 先于 `drop` → `pendingDropTargetPane` + `dragend` 提交兜底 |
| **DOM** | `dragover`/`dragenter` 必须 `preventDefault`；全局 `drop` 勿提前 `stopPropagation` |

### 故障排查（症状 → 查什么）

| 症状 | 首要检查 |
|------|----------|
| 能拖、放下无任何反应 | `dragDropEnabled` 是否为 `false`；是否 `pnpm desktop` |
| 第一次行、第二次不行 | `dropHandled` / 是否每轮有 `dragstart` |
| 无冲突对话框、F5 有 | 是否绕过 `doCopy`（查 `applyFilePaneDropCommit`） |
| 无进度条 | 是否直连 `copyFiles` 而非 `useFileOps` |

### 测试（改代码前先跑）

```bash
pnpm --filter @explorasa/desktop test
pnpm --filter @explorasa/desktop run test:regression   # 拖放 + F7/F8 契约，改 DnD/菜单必跑
pnpm --filter @explorasa/desktop run test:file-pane   # 全部 filePane 相关
pnpm --filter @explorasa/desktop run agent:debug e2e-file-ops
```

| 文件 | 覆盖 |
|------|------|
| `filePaneDropRegression.test.ts` | 配置、`dropHandled`、F5 契约、**Shift 移动**、重复 `doCopy`、远程禁用 |
| `appDropCommit.integration.test.ts` | **App 接线**：event → `applyFilePaneDropCommit` |
| `useTauriListen.test.ts` | **F7/F8**：异步 listen 竞态 |
| `filePaneDropBridge.test.ts` | `applyFilePaneDropCommit` |
| `filePaneDragDrop.test.ts` | payload / MIME / session |
| `useFilePaneDragDrop.test.ts` | hook dragstart/drop/dragover |
| `filePanePointerDrag.integration.test.ts` | `commitFilePaneDrop`、`handleFilePaneDropEvent` |
| `e2e/file-pane-drag-drop.spec.ts` | Playwright：copy/move、Shift@drop、同窗格拒绝 |
| ⏳ Tauri 真壳 E2E | 未接线 |

### 手测（Tauri 壳）

1. 左右不同本地目录
2. 拖放 → 复制进度
3. 同文件再拖一次 → **冲突对话框**
4. Shift+拖放 → 移动
5. 同窗格放下 → 无操作
6. 对侧悬停 teal ring

### 技术债（已知，勿再叠补丁）

| 项 | 说明 |
|----|------|
| 模块级 `dropHandled` 等状态 | 易回归；长期应收敛为单次 drag 会话对象 |
| 三处提交（窗格 drop / 全局 drop / dragend） | 为 WebKit 兜底；合并前须有 E2E |
| 自定义事件桥 | `FilePane` 已有 `useFileOps` 时可考虑内联，当前用 `applyFilePaneDropCommit` 防漂移 |

---

## Implementation Details（检查清单）

### P0

- ⬜ `FilePane` view mode + `ThumbnailGrid`
- ⬜ `TabBar` sortable 集成（`@dnd-kit/sortable`）

### P1

- ⬜ `configSlice` 扩展：git 列开关、快捷键 map
- ⬜ 标签颜色、标签右键「关闭其他/右侧」
- ⬜ 性能：大目录缩略图懒加载

### P2 — 窗格间拖放

- ⬜ **`tauri.conf.json`：`dragDropEnabled: false`**（启用 HTML5 窗格内拖放）
- ✅ `ResizableTable` 行 `draggable` + drag 事件钩子
- ✅ `filePaneDragDrop`：自定义 MIME + `text/plain` 前缀 + 内存 `activeDragPayload`
- ✅ `filePaneDropBridge` + `applyFilePaneDropCommit` → `doCopy`/`doMove`
- ✅ Jest 回归：`filePaneDropRegression` + `useFilePaneDragDrop`
- ⬜ 标签间拖放（拖到 `TabBar` 其他标签路径）
- ⬜ `filePaneDropAction`：修复 Shift+拖拽移动检测（目前在 Tauri Webview 下不生效，仍触发 Copy）
- ✅ `useFilePaneDragDrop`：还原窗格事件绑定
- ✅ 手测：重复拖放触发冲突框（与 F5 一致）
- ⬜ Tauri 真壳拖放 E2E（自动化）

### 伴随

- ✅ `useBlockNativeContextMenu` 于 `App.tsx` 全局启用

---

## Dependencies

- RFC-002、RFC-012、RFC-003、RFC-016（`copyFiles`/`moveFiles` IPC）
- `@dnd-kit/*`（P0 标签排序用；窗格拖放采用原生 HTML5 DnD，非 dnd-kit）

---

## 开放项 / 风险

| 项 | 说明 |
|----|------|
| 标签间拖放 | P2 子项；需 `TabBar` drop target 与路径解析 |
| 真壳 E2E | HTML5 DnD 在 headless 中不稳定，建议 tauri-driver 或手测清单 |
| 从 OS 拖文件进窗格 | `dragDropEnabled: false` 后需另接 Tauri `onDragDropEvent`；当前仅窗格间 HTML5 拖放 |
| 文件列表自定义右键 | 仍属 ROADMAP「已知缺口」；与 `useBlockNativeContextMenu` 配套后续实现 |
