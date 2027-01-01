# RFC-028: Sync & Compare Advanced

**Status:** Draft

| 字段         | 值                                      |
| ------------ | --------------------------------------- |
| **编号**     | RFC-028                                 |
| **标题**     | Sync & Compare Advanced                 |
| **阶段**     | Phase 7 — Advanced TC                   |
| **作者**     | Explorasa Core Team                     |
| **创建日期** | 2026-07-24                              |
| **最后更新** | 2026-07-24                              |
| **依赖**     | RFC-010、RFC-019                        |

---

## Summary

扩展 **RFC-010**：**目录 ↔ ZIP 同步**、**对比内置编辑**（diff 中改文件）、**同步空目录**、**忽略规则** 与 TC 对齐。

---

## Goals

### P0

1. **与 ZIP 文件同步**：一侧目录、一侧 `.zip` 虚拟根（依赖 RFC-019 虚拟路径）。
2. **同步空目录** 选项（创建/删除空文件夹）。

### P1

3. **Compare by content** 增强：上一差异/下一差异（RFC-010 部分已有，验收对齐 TC）。
4. **内置比较编辑器**：在 diff 视图中编辑并保存（文本文件）。

### P2

5. 同步配置文件导入/导出；与 FTP 远程路径对比（依赖 RFC-021）。

---

## Implementation Details（检查清单）

- ⬜ `sync_directories` 扩展 zip 侧
- ⬜ `FileDiffViewer` 可编辑模式 + 保存 IPC
- ⬜ `compare_directories` 选项结构扩展
- ⬜ `crates/explorasa-sync` 单测

---

## Dependencies

- RFC-010、RFC-019、`crates/explorasa-sync`
