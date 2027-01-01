# RFC-015: Rust Backend Cargo Workspace Refactoring

**Status:** Implemented

| 字段         | 值                                            |
| ------------ | --------------------------------------------- |
| **编号**     | RFC-015                                       |
| **标题**     | Rust Backend Cargo Workspace Refactoring      |
| **阶段**     | Phase 6 — Architecture & Modularization       |
| **作者**     | Explorasa Core Team                           |
| **创建日期** | 2026-07-24                                    |
| **最后更新** | 2026-07-24                                    |
| **依赖**     | RFC-001 (Core File Ops), RFC-006, RFC-011     |

---

## Summary

将 `apps/desktop/src-tauri` 中的单体 Rust 模块结构解耦并重构成 **Cargo Workspace 多 Crate 架构**。在 `crates/` 目录下为各功能领域抽取独立的 Rust Crate，使 Tauri IPC 保持为轻量级指令绑定层。

---

## Context / Problem

- 当前 `apps/desktop/src-tauri/src/commands/` 下集中了所有 Rust 功能模块。
- 业务逻辑与 Tauri `#[tauri::command]` 强绑定，难以独立进行纯 Rust 单元测试。

---

## Goals

### P0 (必须)

1. **根目录 Cargo Workspace 配置**: 在根目录建立 `[workspace]`。
2. **核心 Crate 抽取**:
   - `crates/explorasa-core-ops`: 文件复制/移动/删除/撤销/回收站。
   - `crates/explorasa-archive`: ZIP/TAR 虚拟文件系统与解压缩。
   - `crates/explorasa-remote`: FTP/SFTP 远程连接逻辑。
   - `crates/explorasa-search`: 文件检索与正则匹配引擎。
   - `crates/explorasa-sync`: 目录对比与 Diff 引擎。
   - `crates/explorasa-rename`: 批量重命名逻辑。
3. **Tauri 适配器瘦身**: `apps/desktop/src-tauri` 仅保留 `tauri::command` 函数与 IPC 事件分发。
4. **文档与 ROADMAP 同步**: 更新 `ROADMAP.md` 及 `TASK_TRACKING.md`。

---

## Implementation Details

- [x] 根目录添加 `Cargo.toml` (`[workspace]`).
- [x] 创建 `crates/` 目录结构及对应 `Cargo.toml` 配置文件 (`explorasa-core-ops`, `explorasa-archive`, `explorasa-search`, `explorasa-sync`, `explorasa-remote`, `explorasa-rename`).
- [x] 迁移 Rust 核心算法模型至对应 `crates/` 库。
- [x] 更新 `apps/desktop/src-tauri/Cargo.toml` 依赖。
- [x] 运行 `cargo check` 校验通过。
