# RFC-014: Home Directory & Startup Path Defaults

**Status:** Implemented

| 字段         | 值                                      |
| ------------ | --------------------------------------- |
| **编号**     | RFC-014                                 |
| **标题**     | Home Directory & Startup Path Defaults  |
| **阶段**     | Phase 5 — Parity / UX                   |
| **作者**     | Explorasa Core Team                     |
| **创建日期** | 2026-03-28                              |
| **最后更新** | 2026-03-28                              |
| **依赖**     | RFC-002（多标签与持久化）、RFC-004（搜索） |

---

## Summary

统一 **「没有有效目录时默认打开哪里」** 的产品与技术约定：**优先用户主目录（`get_home_dir` / `~/` 解析结果）**，而不是文件系统根 `/`、当前工作目录 `.` 或空路径。范围包括：**冷启动与标签恢复后的首次列表加载**、**搜索/书签/目录同步等对话框的默认根路径**，以及（P1）未来 **原生文件夹选择器** 的 `defaultPath`。

---

## Context / Problem

- 双窗格初始标签可为 **空路径**（`createDefaultTab("")`）；仅依赖持久化恢复时，若用户清空数据或路径无效，列表长期为空，体验像「没有默认打开的文件夹」。
- 对话框曾用 `pane0Path || "/"` 作为默认，**Unix 根 `/`** 对桌面用户不直观；应与 **家目录** 对齐。
- **启动顺序**：若在 `restoreTabs` 之后无条件把两窗都 `fetchDirectoryForTab(home)`，会 **覆盖** 上次会话恢复的路径，与 RFC-002 目标冲突。
- **非 Tauri 环境**（纯 Vite）：`get_home_dir` 可能不可用，需明确回退链。

---

## Goals

### P0（必须）

1. **启动 bootstrap（与持久化共存）**：在标签从 localStorage 恢复 **之后**，对每个窗格的 **活动标签**：若 `path.trim()` 非空则对该路径 `fetchDirectoryForTab`；否则使用 **`get_home_dir()`**；若主目录不可用则回退 **`/`**（或平台等价根路径）。
2. **对话框默认路径**：搜索根目录、书签管理中的「当前路径」、目录同步对话框左右初值等，采用 **`活动路径 || home || /`** 的统一 fallbacks（由前端持有 `homeDir` 状态或等价来源）。

### P1（建议）

3. **原生「打开文件夹 / 选择目录」**（若菜单或工具栏新增）：Tauri `dialog` 的 **`defaultPath`** = 焦点窗格当前路径 **`||`** home **`||`** 系统合理默认。
4. **文档**：在 `README` / `AGENTS` 或本文 **Implementation** 中写明上述顺序，便于后续功能（新标签、命令栏 `cd`）复用同一 helper。

### P2（另开或后续）

5. **用户可配置「首选启动目录」**（覆盖 home）；与 RFC-012 设置项整合。

---

## Proposed Solution

### 路径解析顺序（规范名建议）

定义纯函数或 selector（概念上）：

```text
effectiveDir(activeTabPath: string, homeDir: string | null): string
  = trim(activeTabPath) || homeDir || "/"
```

启动时 **不得** 在无检查的情况下用 `home` 覆盖 **非空** 的已恢复路径。

### 启动时序

1. `useTabPersistence`（或等价）`restoreTabs`。
2. `getHomeDir()` 异步完成后读取 Redux：**左/右活动路径** → 按上式决定 `fetchDirectoryForTab` 的 path。

### 与 RFC-002 的关系

持久化仍是路径的 **权威来源**；home 仅填补 **空** 与 **对话框无 pane 路径** 时的缺省。

---

## Implementation Details（检查清单）

### 启动与 Redux

- [x] `App`（或专用 hook）中 bootstrap：**restore 后**再按活动标签路径加载；空 → home → `/`。（`apps/desktop/src/App.tsx`：`bootstrapPanes`）
- [x] `getHomeDir` **reject** 时仍能加载列表（回退 `/`），且不阻塞书签/配置加载。（`getHomeDir().catch(() => '/')`）
- [x] `homeDir` 存入 React state，供对话框 fallbacks 使用；**`useState` 须从 `react` 正确导入**。

### 对话框与快捷键打开的 UI

- [x] 搜索 `initialDir`、书签 `currentPath`、同步 `leftDir`/`rightDir` 使用 **`pane*FallbackPath`**（或等价 `effectiveDir`）。（`pane0FallbackPath` / `pane1FallbackPath`）
- [x] 抽离可复用的 `effectiveDir()` 并在新增「需初始目录」的 UI 中使用。
- [x] Jest：对 `effectiveDir` 的单元测试（空串、仅空格、有路径、home 为 null）。
- [ ] 手动：无 localStorage 首次启动 → 两窗均为家目录；有持久化 → 恢复路径不被覆盖。

### 交付同步

- [x] 根目录 `ROADMAP.md`：RFC-014 行存在且状态与实现进度一致。
- [x] 本文 **最后更新** 与 **状态** 已与当前实现同步（P1/P2 仍以 `[ ]` 为准）。

---

## Alternatives

| 方案 | 说明 |
| ---- | ---- |
| 始终用 `/` 作缺省 | 实现简单，桌面体验差 |
| 始终用 cwd（`.`） | 在 Tauri 打包后 cwd 不稳定，不推荐 |
| 仅对话框用 home、启动仍强制双窗 home | 破坏会话恢复，已否决 |

---

## Risks

| 风险 | 缓解 |
| ---- | ---- |
| 远程路径 `remote://` 与 home 混用 | `effectiveDir` 对 remote/archive 前缀短路，不替换为 home |
| Windows 路径与 `trim` | 保持与现有 `tabsSlice` 路径语义一致 |

---

## Testing Strategy

- 单元：路径 fallback 纯函数。
- 集成：Playwright / 手测首次启动与清除 localStorage 后行为。
- 回归：确认 `explorasa-tabs-v1` 恢复后路径仍为上次目录。

---

## Dependencies

- RFC-002、`get_home_dir`（Rust）、`@tauri-apps/api` invoke
- 可选：Tauri dialog plugin（P1）

---

## 现状说明（截至 2026-03-28）

以下已在实现中部分落地，本文将其 **上升为规格**，未完成项以检查清单为准：

- `App.tsx`：`bootstrapPanes` 在 `getHomeDir` 成功后按 **活动标签路径或 home** 加载两窗；`catch` 时回退 `/`。
- `pane0FallbackPath` / `pane1FallbackPath` 用于搜索、书签、同步快捷键打开的初值。
