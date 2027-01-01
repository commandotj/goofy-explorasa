# RFC-027: File Utilities Toolbox

**Status:** Draft

| 字段         | 值                                      |
| ------------ | --------------------------------------- |
| **编号**     | RFC-027                                 |
| **标题**     | File Utilities Toolbox                  |
| **阶段**     | Phase 7 — Advanced TC                   |
| **作者**     | Explorasa Core Team                     |
| **创建日期** | 2026-07-24                              |
| **最后更新** | 2026-07-24                              |
| **依赖**     | RFC-001、RFC-013                        |

---

## Summary

TC **工具箱**能力：**UUE/XXE/MIME 编解码**、**大文件分割/合并**、**属性对话框**、**创建符号链接/快捷方式**、**计算目录占用**、**打印文件列表**。

---

## Goals

### P0

1. **文件属性**：查看/修改只读、隐藏等（平台 API 封装）。
2. **计算文件夹大小**（递归，可取消，进度条）。

### P1

3. **分割/合并文件**（固定块大小，TC 兼容命名 `*.001`）。
4. **创建符号链接**（Unix）/ **快捷方式**（Windows）。
5. **UUE / MIME encode-decode**（纯 Rust 或成熟 crate）。

### P2

6. **打印文件列表** / 导出 CSV（当前目录列表）。

---

## Implementation Details（检查清单）

- ⬜ `file_util_commands.rs` 或 `explorasa-core-ops` 子模块
- ⬜ `AttributesDialog.tsx`、`SplitFileDialog.tsx`
- ⬜ 跨平台权限与错误文案
- ⬜ Rust 单测 + 手测各 OS

---

## Dependencies

- RFC-001、RFC-013
