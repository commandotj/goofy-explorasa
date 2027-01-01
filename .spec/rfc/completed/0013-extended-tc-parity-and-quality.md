# RFC-013: Extended Total Commander Parity & Quality

**Status:** Implemented

| 字段         | 值                          |
| ------------ | --------------------------- |
| **编号**     | RFC-013                     |
| **标题**     | Extended TC Parity & Quality |
| **阶段**     | Phase 5 — Parity            |
| **作者**     | Explorasa Core Team         |
| **创建日期** | 2026-03-28                  |
| **最后更新** | 2026-03-28（撤销复制/移动 + 文档） |
| **依赖**     | RFC-001（文件操作）、RFC-003（快捷键） |

---

## Summary

在 RFC-001～012 已覆盖的双窗格、搜索、预览、归档、命令行、书签、批量重命名、目录对比、FTP/SFTP、外观定制等能力之上，继续向 **Total Commander 级「日常生产力」** 靠拢：补齐 **传输队列与后台任务可见性**、**文件操作撤销（Ctrl+Z）**、**可自动化回归的 E2E（Tauri）**，并为后续的 **用户命令 / 按钮栏** 预留扩展点。本 RFC 以 **质量与可预期行为** 为主，避免无限蔓延的「插件生态」一次做完。

---

## Context / Problem

- `ROADMAP.md` 中 Phase 1～4 的 RFC 已标为完成，但 **RFC-001** 原文中的 **P1 操作队列**、**P2 撤销** 等在代码中仍为薄弱环节或未形成统一 UX。
- **Playwright** 当前多针对 Web URL，**完整桌面壳 + 原生菜单 + IPC** 的路径需 **tauri-driver / 专用夹具** 才能稳定回归。
- Total Commander 用户习惯 **队列化复制**、**事后撤销**、**可重复批处理**；缺少这些会形成「功能齐全但仍不像 TC」的主观落差。

---

## Goals

### P0（本 RFC 必须）

1. **传输队列界面**：多组复制/移动可排队；展示等待中 / 进行中 / 已完成；可取消队列项（与后端 `cancel_op` 语义一致）。
2. **撤销最近文件操作**：P0 已落地 **复制 + 移动** 的统一 LIFO（Ctrl+Z / Cmd+Z，与批量重命名撤销共存）；复制撤销为 **删除推算目标路径并进回收站**；**删除** 本身的撤销仍可按方案 B 在后续迭代补齐。
3. **文档与 ROADMAP 同步**：Phase 5 在根目录 **`ROADMAP.md`** 与本 RFC 中可追踪（无单独总索引文件）。

### P1（建议）

4. **E2E**：在 CI 或本地文档中约定一套 **Tauri E2E** 命令（`tauri-driver` 或等价），至少覆盖：启动 App、切换窗格、触发一次 F5/F7（可在 fixture 目录上执行）。
5. **用户命令条（轻量）**：底部或菜单中执行 **预置脚本片段 / shell 一行**（与 RFC-007 命令行互补：RFC-007 偏交互终端，本条偏「保存命名命令」）。

### P2（延后 / 另开 RFC）

6. **文件分割/合并**、**Lister 插件协议**、**多根标签（同一窗格多根路径）** — 不纳入本 RFC 的完成条件。

---

## Proposed Solution

### 传输队列

- **前端**：在 `fileOpsSlice`（或独立 `transferQueueSlice`）中维护有序队列；`ProgressDialog` 展示「当前任务」，侧栏或抽屉展示队列其余项。
- **后端**：延续现有 `copy_files` / `move_files` 与 **单活跃操作 + cancel** 模型；若需真并发多任务，需在 Rust 侧明确 **串行 vs 有限并行** 与锁策略（推荐先 **串行队列** 降低复杂度）。

### 撤销

- **方案 A（推荐首期）**：仅对 **移动/重命名** 维护 LIFO 栈，执行逆操作；复制撤销 = 删除已生成副本（需确认用户意图与只读介质）。
- **方案 B**：依赖 **系统回收站** 做删除撤销，复制/移动仍用栈；与 RFC-001 `trash` 行为对齐文档。

### E2E

- 在 `apps/desktop` 增加 `e2e-tauri/` 或扩展现有 Playwright 配置 **第二 project**：使用官方推荐方式驱动 Tauri WebView；文档化 `pnpm e2e:tauri`（名称可调整）。

---

## Implementation Details（检查清单）

### 队列与 UI

- [x] 数据结构设计：`PendingQueuedOp`（`queueId`、`kind`、`sources`、`destDir`）+ `fileOpsSlice.pendingQueue`。
- [x] Redux 与 `ProgressDialog`（当前任务）+ `TransferQueuePanel`（排队列表）绑定；进度仍只来自 `file-op-*`。
- [x] 与 `useFileOps` 串行 drain 对齐；排队项可移除，当前任务仍走 `cancel_op`。

### 撤销

- [x] 快捷键：**Ctrl+Z**（macOS **Cmd+Z**）：`App.tsx` 全局监听；说明已写入 **RFC-003** 补充段。
- [x] `fileOpsSlice.fileOpUndoStack` + `pendingUndoByOpId`，深度上限 **50**（`MAX_FILE_OP_UNDO`）；移动逆操作用 `move_files` + `overwrite`，复制逆操作用 `delete_files` + 回收站；失败保留栈顶并 `console.error`。
- [ ] Rust：删除逆操作 / 回收站级撤销（若做）另行设计。

**已知限制**：撤销元数据按「目标目录 + 源 `basename`」推算目标路径；若冲突策略导致实际落盘路径与推算不一致，**移动撤销可能失败或误移**，**复制撤销可能误删或删失败**。

### E2E / 文档

- [x] `README.md` / `README.en.md` / `AGENTS.md`：**桌面 Jest** 与 **`pnpm --filter @explorasa/desktop e2e`（Playwright，Web 夹具）**；**完整 Tauri WebView E2E** 建议官方 **WebDriver / tauri-driver**，本仓库 **尚未** 接线 CI 脚本。
- [ ] CI：可选 job（允许 `workflow_dispatch` 或 nightly）避免阻塞主 PR。

### 交付同步

- [x] 根目录 `ROADMAP.md`：RFC-013 → **✅ P0 已交付**（备注标明 P1 未收；**不**写「整篇 RFC 完成」）。
- [x] `TASK_TRACKING.md`：与 ROADMAP 同步，**不**用「全文结案」表述。

---

## Alternatives

| 方案 | 说明 |
| ---- | ---- |
| 只做队列不做撤销 | 实现更快，但与 TC 心智仍有差距 |
| 先做完整插件系统 | 范围过大，易拖垮里程碑 |
| 全面并发传输 | 复杂度高；首期串行队列 + 单任务进度足够 |

---

## Risks

| 风险 | 缓解 |
| ---- | ---- |
| 撤销与跨卷移动/部分失败组合边界 | 单测 + 集成测试；失败则整条撤销标记为「部分成功」并提示 |
| Tauri E2E  flaky | 重试、fixture 小目录、避免依赖真实用户家目录 |
| 队列与现有 `cancel_op` 语义冲突 | 文档化「取消当前 vs 取消排队」 |

---

## Testing Strategy

- Jest：队列 reducer、撤销栈纯逻辑。
- Rust：`#[cfg(test)]` 对「逆操作」路径做临时目录测例（若新增命令）。
- E2E：至少一条「启动 + 基础文件操作」绿色路径；Web-only 测试保留为补充而非替代。

---

## Dependencies

- RFC-001、RFC-003
- `@tauri-apps/api` 事件与现有 `file_ops` 模块
- 可选：`tauri-driver` 或与 Tauri v2 文档一致的 E2E 栈
