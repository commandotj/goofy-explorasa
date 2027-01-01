# RFC-023: Extended Parity P1 Closure

**Status:** Implemented

| 字段         | 值                                      |
| ------------ | --------------------------------------- |
| **编号**     | RFC-023                                 |
| **标题**     | Extended Parity P1 Closure              |
| **阶段**     | Phase 6 — TC Parity Closure             |
| **作者**     | Explorasa Core Team                     |
| **创建日期** | 2026-07-24                              |
| **最后更新** | 2026-07-24                              |
| **依赖**     | RFC-013、RFC-001                        |

---

## Summary

关闭 **RFC-013** 剩余 P1 中可在本迭代交付的部分：**等价 Tauri 文件操作回归**、**用户命令条**、**删除撤销**（含保险库副本方案）、**CI E2E 工作流**。

---

## 结案与实现对照（2026-07-24）

| RFC 陈述 | 结论 | 证据 |
|----------|------|------|
| P0：`pnpm e2e:tauri` 文档 + 脚本 | ✅ | `apps/desktop/scripts/e2e-tauri.mjs`；`README.md` / `AGENTS.md` |
| P0：F5/F7 fixture 目录 | ⚠️ | Rust `e2e_fixture_copy_and_create_dir`（后端等价，非 UI 点按） |
| P0：用户命令条 | ✅ | `UserCommandsPanel`；`user_commands.rs` → `user-commands.json` |
| P1：删除撤销（方案 B） | ✅ | `delete-undo-vault` + `restore_from_trash`；`fileOpUndoStack` `delete` + Ctrl+Z |
| P1：CI E2E | ✅ | `.github/workflows/e2e-rfc023.yml` |
| P1：真壳 WebDriver / tauri-driver | ❌ | 开放；见 **未关闭项** |

### 删除撤销实现说明

RFC 原文「回收站级方案 B」。macOS 无法可靠从 `~/.Trash` 直接 `rename`/`copy`，实现为：

1. 删除进回收站前：副本写入 `~/.config/explorasa/delete-undo-vault/` + manifest
2. Ctrl+Z：`restore_from_trash` 优先从 vault 恢复；无记录时回退 Freedesktop / macOS 启发式

### E2E 等价说明

`e2e:tauri` = `cargo test`（`file_ops` / `trash_restore`）+ Playwright `smoke.spec.ts`（Web 壳 `#root` attached）。**不含** Tauri WebView 内切窗格 / F5 键 UI 自动化。

---

## Goals（原文）

### P0

1. `pnpm e2e:tauri`（或等价）— **已交付**（见上）
2. **用户命令条** — **已交付**

### P1

3. **删除撤销** — **已交付**（vault 增强）
4. **CI job** — **已交付**（Playwright + Rust，非 tauri-driver）

---

## Implementation Details（检查清单）

- [x] `scripts/e2e-tauri.mjs`（Rust 回归 + Playwright smoke）
- [x] `UserCommandsPanel` + `user-commands.json` 持久化
- [x] 删除撤销：`trash_restore.rs` + `restore_from_trash` + Redux 撤销栈
- [x] CI：`.github/workflows/e2e-rfc023.yml`
- [x] README / AGENTS 更新

### 未关闭（不阻塞 P0 结案）

- [ ] 真壳 WebDriver：`@wdio/tauri-service` 或 `tauri-driver` 驱动 F5/F7 / 切窗格（可并入后续质量冲刺）

---

## 核心代码索引

`apps/desktop/scripts/e2e-tauri.mjs` · `packages/ui/src/UserCommandsPanel.tsx` · `apps/desktop/src-tauri/src/commands/user_commands.rs` · `commands/trash_restore.rs` · `hooks/useUserCommands.ts` · `app/fileOpsSlice.ts` · `hooks/useFileOps.ts`

---

## Dependencies

RFC-013、RFC-001、RFC-007
