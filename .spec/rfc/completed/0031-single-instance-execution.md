# RFC-031: Single Instance Execution & Argument Forwarding

**Status:** Implemented

| 字段         | 值                                                |
| ------------ | ------------------------------------------------- |
| **编号**     | RFC-031                                           |
| **标题**     | Single Instance Execution & Argument Forwarding   |
| **阶段**     | Phase 8 — Desktop Parity & System Integration     |
| **作者**     | Explorasa Core Team                               |
| **创建日期** | 2026-07-25                                        |
| **最后更新** | 2026-07-25（补全 CLI 参数转发）                    |
| **依赖**     | RFC-002 (Multi-Tab), Tauri Single Instance Plugin |

---

## Summary

Total Commander 级单实例：重复启动时唤醒已有窗口，并把命令行路径转发给主实例打开。

---

## Goals (P0)

1. **单实例锁** — `tauri-plugin-single-instance`
2. **窗口置顶焦点** — `unminimize` / `show` / `set_focus`
3. **参数转发** — CLI 路径 → 主实例窗格

---

## Implementation

| 层 | 文件 | 行为 |
|----|------|------|
| Rust | `cli_args.rs` | 解析 argv；`cli-open-paths` 事件；`take_pending_cli_paths` 命令 |
| Rust | `lib.rs` | 二次启动 `handle_second_instance`；冷启动路径入 `PendingCliPaths` |
| 前端 | `cliOpenPaths.ts` | 1 路径→焦点窗格；2 路径→左右窗格；更多→前两窗格+新标签 |
| 前端 | `cli-bridge.ts` | `onCliOpenPaths` / `takePendingCliPaths` |
| 前端 | `App.tsx` | 监听事件 + bootstrap 后拉取冷启动路径 |

### 路径解析规则

- 跳过 `argv[0]` 与 `-` 开关
- 支持 `~` 展开
- 相对路径相对 `cwd` 解析
- **目录** → 直接打开；**文件** → 打开父目录

### 事件

- 事件名：`cli-open-paths`
- Payload：`string[]`（规范绝对路径）

---

## 验收

- [x] 单实例插件注册且为首个 plugin
- [x] 二次启动聚焦主窗口
- [x] 二次启动 `Explorasa /path` 在活动实例打开路径
- [x] 冷启动带路径参数可打开（`take_pending_cli_paths`）
- [x] Rust / TS 单元测试

---

## 手测（Tauri 壳）

```bash
pnpm desktop
# 另开终端
open -na Explorasa.app --args /tmp
# 或二次启动二进制并传路径
```

预期：不新开进程；已有窗口前置；路径出现在焦点窗格（双路径则左右窗格）。
