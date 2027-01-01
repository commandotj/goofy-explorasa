# RFC-030: Plugin & Lister Ecosystem

**Status:** Pending — deferred

| 字段         | 值                                      |
| ------------ | --------------------------------------- |
| **编号**     | RFC-030                                 |
| **标题**     | Plugin & Lister Ecosystem               |
| **阶段**     | Phase 8 — Ecosystem                     |
| **作者**     | Explorasa Core Team                     |
| **创建日期** | 2026-07-24                              |
| **最后更新** | 2026-07-24（路线图：Deferred）        |
| **依赖**     | RFC-013、RFC-018、RFC-019               |

---

## Summary

长期对标 TC **插件生态**：**WCX 打包**、**VFS 虚拟文件系统**、**Lister 插件** 的 **Explorasa 原生扩展协议**；**同窗格多根路径标签**（RFC-013 P2）。

---

## Goals

### P0（调研）

1. 扩展点设计文档：进程内 WASM vs 子进程 vs 动态库（各平台风险表）。
2. **插件 manifest** 格式（id、版本、权限、入口）。

### P1

3. **Lister 扩展**：注册自定义预览器（MIME/扩展名 → handler）。
4. **VFS 插件**：只读虚拟根（原型：单一插件 demo）。

### P2

5. WCX 兼容层（不承诺 100% TC 插件二进制兼容）。
6. **多根标签**：单标签内 `path[]` 多根切换（TC 高级用法）。

---

## Risks

| 风险 | 缓解 |
| ---- | ---- |
| 安全（任意代码） | 权限声明 + 沙箱；默认仅官方插件 |
| macOS 公证 | 动态库加载限制；优先 WASM |

---

## Implementation Details（检查清单）

- ⬜ ADR / 本文 Alternatives 定稿
- ⬜ `plugin_host` crate 骨架
- ⬜ 示例 lister 插件
- ⬜ 不在本 RFC 完成前将 ROADMAP 标 ✅

---

## Dependencies

- RFC-013、RFC-018、RFC-019
