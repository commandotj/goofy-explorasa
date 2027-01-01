# RFC-018: Quick View & Viewer Parity

**Status:** Draft

| 字段         | 值                                      |
| ------------ | --------------------------------------- |
| **编号**     | RFC-018                                 |
| **标题**     | Quick View & Viewer Parity              |
| **阶段**     | Phase 6 — TC Parity Closure             |
| **作者**     | Explorasa Core Team                     |
| **创建日期** | 2026-07-24                              |
| **最后更新** | 2026-07-24                              |
| **依赖**     | RFC-005、RFC-003                        |

---

## Summary

对标 TC **Lister / Quick View**：**Ctrl+Q** 对面板实时预览、增强二进制查看、可选 **Markdown / PDF / 音视频** 预览模式。

---

## Goals

### P0

1. **Quick View**：对面板切换为预览；当前面板选中变更时对面板更新内容；再按 Ctrl+Q 恢复列表。
2. **F4 外部编辑器**（RFC-005 已有）与 Quick View 快捷键在 RFC-003 文档中交叉引用。

### P1

3. 二进制模式：**magic bytes** 识别、原始字节视图（非仅 hex 分页）。
4. **Markdown 渲染**、**PDF**（pdf.js）、**音视频**（HTML5 media）只读预览。

---

## Implementation Details（检查清单）

- ⬜ `QuickViewPane` 或对面板 `FilePane` mode 切换
- ⬜ `useKeyboardNav`：Ctrl+Q 绑定
- ⬜ `read_file_*` 扩展或复用现有 viewer bridge
- ⬜ 大文件上限与性能策略（与 RFC-005 一致）

---

## Dependencies

- RFC-005、RFC-003、`packages/ui` FileViewer 组件族
