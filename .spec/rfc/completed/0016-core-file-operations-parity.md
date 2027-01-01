# RFC-016: Core File Operations Parity

**Status:** Implemented

| 字段         | 值                                      |
| ------------ | --------------------------------------- |
| **编号**     | RFC-016                                 |
| **标题**     | Core File Operations Parity             |
| **阶段**     | Phase 6 — TC Parity Closure             |
| **作者**     | Explorasa Core Team                     |
| **创建日期** | 2026-07-24                              |
| **最后更新** | 2026-07-24                              |
| **依赖**     | RFC-001、RFC-013                        |

---

## Summary

补齐 **RFC-001** 结案对照中仍未实现的 Total Commander 级文件操作细节：冲突 **全部自动重命名**、**符号链接递归防环**、**结构化操作审计日志**。

---

## Goals

### P0

1. 冲突对话框增加 **「全部自动重命名」**（与单次 auto-rename 语义一致）。
2. 复制/移动/删除遍历目录时检测 **符号链接环**（inode/路径 visited 集合），失败时明确报错。

### P1

3. **操作审计日志**：追加写入应用数据目录 JSONL（操作类型、源/目标、时间戳、结果）；设置中可开关。
4. 撤销路径推算与 **实际冲突落盘路径** 对齐（与 RFC-013 已知限制联动修复）。

---

## Implementation Details（检查清单）

- [x] `ConflictDialog`：全部自动重命名 + `resolve_conflict` `autorename_all`
- [x] `OpStrategyRegistry`：`overwrite_all` / `skip_all` / `autorename_all` 对后续冲突生效
- [x] `SymlinkCycleGuard`：目录 (dev,ino) 防环；复制时不跟随 symlink
- [x] `audit_log` 模块（P1）
- [x] Jest `ConflictDialog`；Rust `explorasa-core-ops` + `file_ops` 单测

---

## Dependencies

- RFC-001、RFC-013、`crates/explorasa-core-ops`
