# RFC-029: TC Button Bar & User Macros

**Status:** Draft

| 字段         | 值                                      |
| ------------ | --------------------------------------- |
| **编号**     | RFC-029                                 |
| **标题**     | TC Button Bar & User Macros             |
| **阶段**     | Phase 7 — Advanced TC                   |
| **作者**     | Explorasa Core Team                     |
| **创建日期** | 2026-07-24                              |
| **最后更新** | 2026-07-24                              |
| **依赖**     | RFC-007、RFC-023、RFC-012               |

---

## Summary

对标 TC **用户按钮栏** / **开始菜单栏**：可配置按钮执行 **保存的命令**、**内部关联**、**常用路径**；与 RFC-023 用户命令条合并为统一 **宏系统**。

---

## Goals

### P0

1. 可配置 **按钮栏**（图标 + 标签 + 动作类型：shell 一行 / 打开路径 / 内置菜单项）。
2. 动作持久化 JSON；导入/导出。

### P1

3. **变量替换**：`%P` 当前路径、`%S` 选中文件、`%L`/`%R` 左右窗格路径（TC 兼容子集）。
4. 垂直/水平按钮栏布局（RFC-012 layout）。

### P2

5. 按钮栏 **子菜单**；按文件扩展名显示不同按钮集。

---

## Implementation Details（检查清单）

- ⬜ `ButtonBar.tsx` + `macroSlice`
- ⬜ 与 RFC-023 `UserCommands` 数据模型统一
- ⬜ 执行引擎：复用 RFC-007 shell 执行路径
- ⬜ 安全：危险命令确认对话框

---

## Dependencies

- RFC-007、RFC-023、RFC-012
