# RFC-026: Selection Mask & Keyboard Help

**Status:** Draft

| 字段         | 值                                      |
| ------------ | --------------------------------------- |
| **编号**     | RFC-026                                 |
| **标题**     | Selection Mask & Keyboard Help          |
| **阶段**     | Phase 7 — Advanced TC                   |
| **作者**     | Explorasa Core Team                     |
| **创建日期** | 2026-07-24                              |
| **最后更新** | 2026-07-24                              |
| **依赖**     | RFC-003、RFC-022                        |

---

## Summary

对标 TC **NUM + / NUM −** 掩码选择、**NUM /** 恢复上次选择；补齐 **RFC-003** P2：**快捷键帮助（F1/?）**、可选 **Vim 模式**。

---

## Goals

### P0

1. **掩码选择**：输入通配符（如 `*.txt`）→ 选中/取消选中匹配项（NUM+ / NUM− 或等价 UI）。
2. **恢复选择**：文件操作前快照 selection，操作后可一键恢复（NUM /）。

### P1

3. **F1 / ?** 快捷键速查表对话框（可搜索）。
4. 与 RFC-022 自定义快捷键显示一致。

### P2

5. **Vim 模式**（j/k、/ 搜索）可选开关。

---

## Implementation Details（检查清单）

- ⬜ `fileManagerSlice`：selection snapshot LIFO
- ⬜ `matchGlob` 纯函数 + 单测
- ⬜ `useKeyboardNav` 数字键盘区绑定（平台差异文档）
- ⬜ `ShortcutHelpDialog.tsx`

---

## Dependencies

- RFC-003、RFC-022
