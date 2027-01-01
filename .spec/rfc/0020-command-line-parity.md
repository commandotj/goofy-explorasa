# RFC-020: Command Line Parity

**Status:** Draft

| 字段         | 值                                      |
| ------------ | --------------------------------------- |
| **编号**     | RFC-020                                 |
| **标题**     | Command Line Parity                     |
| **阶段**     | Phase 6 — TC Parity Closure             |
| **作者**     | Explorasa Core Team                     |
| **创建日期** | 2026-07-24                              |
| **最后更新** | 2026-07-24                              |
| **依赖**     | RFC-007、RFC-014                        |

---

## Summary

补齐 **RFC-007** P1/P2：**Tab 补全**、**外开系统终端**、**命令历史持久化**；可选 **内嵌 xterm**、**别名与命令模板**。

---

## Goals

### P0

1. **路径/命令 Tab 补全**（当前目录 + PATH 可执行文件）。
2. **在当前目录打开系统终端**（macOS Terminal/iTerm、Windows Terminal、Linux 探测默认终端）。

### P1

3. 命令历史 **跨会话持久化**（应用数据 JSON）。
4. Ctrl+Enter / Ctrl+Shift+Enter 插入选中文件名/路径（RFC-007 正文 P1）。

### P2

5. 内嵌 **xterm.js** 终端；用户 **别名** 与 **模板变量**（`%f` 等）。

---

## Implementation Details（检查清单）

- ⬜ `useCommandBar` 补全弹出层
- ⬜ Rust `open_terminal` 或 `tauri-plugin-shell` 集成
- ⬜ 历史读写 API + `config_commands`
- ⬜ 跨平台 shell 差异文档化

---

## Dependencies

- RFC-007、RFC-014、`tauri-plugin-shell`
