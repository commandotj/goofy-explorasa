# RFC-025: Directory Tree & Branch View

**Status:** Draft

| 字段         | 值                                      |
| ------------ | --------------------------------------- |
| **编号**     | RFC-025                                 |
| **标题**     | Directory Tree & Branch View            |
| **阶段**     | Phase 7 — Advanced TC                   |
| **作者**     | Explorasa Core Team                     |
| **创建日期** | 2026-07-24                              |
| **最后更新** | 2026-07-24                              |
| **依赖**     | RFC-002、RFC-012                        |

---

## Summary

对标 TC **独立目录树**、**分支视图（Ctrl+Shift+B）**、**扁平子目录视图**、**显示隐藏/系统文件** 全局开关。

---

## Goals

### P0

1. 可选 **左侧/右侧目录树** 面板（与双窗格联动：点击树节点 → 对面板路径）。
2. **显示隐藏文件** 切换（`list_dir` 过滤 dotfiles；与同步 `ignore_hidden` 选项区分）。

### P1

3. **分支视图**：当前目录 + 所有子目录文件扁平列表（深度可配置）。
4. **部分分支视图**（TC Ctrl+Shift+B 语义）：仅展开选中子树。

### P2

5. 双树 + 双列表经典 TC 四栏布局预设（RFC-012 layout）。

---

## Implementation Details（检查清单）

- ⬜ `DirectoryTree.tsx` + 懒加载子节点
- ⬜ `list_dir` 参数 `include_hidden`
- ⬜ `branch_view` Rust 或前端 walk 策略（大目录性能）
- ⬜ 布局开关写入 `configSlice`

---

## Dependencies

- RFC-002、RFC-012、`fs_commands`
