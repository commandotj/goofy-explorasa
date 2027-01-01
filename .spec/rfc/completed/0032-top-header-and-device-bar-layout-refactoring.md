# RFC-032: Custom Title Bar & App Shell Layout

**Status:** Implemented

| 字段         | 值                                                |
| ------------ | ------------------------------------------------- |
| **编号**     | RFC-032                                           |
| **标题**     | Custom Title Bar & App Shell Layout               |
| **阶段**     | Phase 6 — TC Parity & Layout Closure              |
| **作者**     | Explorasa Core Team                               |
| **创建日期** | 2026-07-25                                        |
| **最后更新** | 2026-07-25（验收布局定稿 + explorasa-layout-management skill） |
| **依赖**     | RFC-012, RFC-022                                  |

---

## Summary

**目标**：Tauri 自定义系统标题栏 + **保留**双窗格、每窗格 DeviceBar、每窗格底栏状态行；主题/设置在标题栏右侧。

**已交付布局体验**（勿回归）：

```
CustomTitleBar [Explorasa + ☀️⚙️]     ← 文档流首行，可拖窗
BookmarkBar（可选）
├─ FilePane ─┬─ FilePane ─┤
│  DeviceBar │  DeviceBar  │           ← 每窗格，layout.showDriveButtons
│  面包屑    │  面包屑     │
│  文件表    │  文件表     │
│  状态栏    │  状态栏     │           ← layout.showStatusBar，shrink-0
UserCommandsPanel
CommandBar（可选）
传输中状态条（仅 activeOps 时）
```

**Agent 技能**：`.cursor/skills/explorasa-layout-management/SKILL.md`

---

## Tauri 配置

- `tauri.conf.json`：`titleBarStyle: Overlay`、`hiddenTitle: true`、`decorations: true`、`trafficLightPosition`
- `capabilities/default.json`：`core:window:allow-start-dragging`
- `macos_window.rs`：启动时 `TitleBarStyle::Overlay` + `set_title("")`

---

## React 组件

| 组件 | 职责 |
|------|------|
| `AppShell` | 文档流壳；首行 `CustomTitleBar`；防首屏 scroll 错位 |
| `CustomTitleBar` | `data-tauri-drag-region`；`surface-titlebar` |
| `TitleBarActions` | 主题/设置；非 drag 区 |
| `ThemeSwitcher` | Radix Theme + CSS 变量注入；**不含** fixed 工具钮 |
| `FilePane` | DeviceBar / 面包屑 / 表 / 状态栏 per pane |

---

## 主题表面（RFC-012 延伸）

壳层使用 `packages/ui/src/styles/theme-surfaces.css` 的 `surface-*` 类，绑定 `--color-toolbar-bg`、`--color-statusbar-bg` 等。

内置深色主题已改为 **Solarized Dark**（`id: dark`）。

---

## 已撤销（禁止再做）

- `AppTopChrome` 单顶栏合并 DeviceBar
- `ThemeSwitcher` 内 `fixed top-2 right-2` 主题钮
- 无 `shrink-0` 导致状态栏被 flex 挤没
- `fixed` 标题栏 + `paddingTop` 补偿（易滚出视口）

---

## 验收

- [x] macOS 真壳：交通灯 + 青色/主题色标题栏同一顶行
- [x] 拖标题栏移窗
- [x] 主题/设置在标题栏右侧
- [x] 双窗格 DeviceBar 独立
- [x] 每窗格底栏状态行（`showStatusBar`）
- [x] 顶栏/底栏/命令栏跟随主题 CSS 变量

---

## 参考

- [Tauri Window Customization](https://v2.tauri.app/learn/window-customization/)
- Skill: `explorasa-layout-management`
