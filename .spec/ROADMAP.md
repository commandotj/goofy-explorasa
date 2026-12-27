# Explorasa Roadmap

> 简体中文 | [English](README.en.md)

**冲刺台账**：详细勾选与日期见 [`TASK_TRACKING.md`](./TASK_TRACKING.md)。  
**RFC 规格（进行中）**：`.spec/rfc/NNN-*.md`（当前 RFC-017～022、025～030、033）  
**RFC 规格（已结案）**：`.spec/rfc/completed/NNN-*.md`（RFC-001～016、023、024、031、032）

更新任一文件时，请 **同步 RFC 状态（✅ / 🔨 / ⏳）**，避免与下表漂移。

## 进度总览

| 阶段 | RFC | 标题 | 状态 | 备注 |
|------|-----|------|------|------|
| Phase 1 | RFC-001 | Core File Operations | ✅ 完成 | 复制/移动/删除/重命名/新建文件夹 |
| Phase 1 | RFC-002 | Multi-Tab Support | ✅ 完成 | 每个窗格多标签页 + 持久化 |
| Phase 1 | RFC-003 | Keyboard Navigation | ✅ 完成 | 完整键盘导航、光标、快速搜索 |
| Phase 2 | RFC-004 | Search & Filter | ✅ 完成 | 文件搜索 + Ctrl+F 快速过滤 |
| Phase 2 | RFC-005 | File Viewer | ✅ 完成 | F3 文本/十六进制/图片预览 |
| Phase 2 | RFC-006 | Archive Handling | ✅ 完成 | ZIP/TAR/TAR.GZ 浏览与解压缩 |
| Phase 3 | RFC-007 | Command Line Bar | ✅ 完成 | 底部命令行 + 输出面板 |
| Phase 3 | RFC-008 | Bookmarks | ✅ 完成 | 目录书签 + 分类管理 |
| Phase 3 | RFC-009 | Multi-Rename | ✅ 完成 | 批量重命名 + 实时预览 + 撤销 |
| Phase 4 | RFC-010 | Directory Sync & Compare | ✅ 完成 | 目录对比 + 文件 diff + 同步 |
| Phase 4 | RFC-011 | FTP / SFTP | ✅ 完成 | 远程连接 + 上传下载（高级见 RFC-021） |
| Phase 4 | RFC-012 | Customization | ✅ 完成 | 自定义列/颜色/字体/主题/布局 |
| Phase 5 | RFC-013 | Extended TC Parity & Quality | ✅ P0 已交付 | P1 已由 **RFC-023** 收束（WebDriver 开放） |
| Phase 5 | RFC-014 | Home Directory & Startup Path Defaults | ✅ P0 已交付 | P1/P2 已由 **RFC-024** 收束 |
| Phase 6 | RFC-015 | Rust Backend Cargo Workspace Refactoring | ✅ 完成 | `crates/*` workspace |
| Phase 6 | RFC-016 | Core File Operations Parity | ✅ P0+P1 已交付 | P1 审计日志 + 撤销路径对齐；右键菜单见缺口表 |
| Phase 6 | RFC-017 | Search & Duplicate Finder | ⏳ 待开始 | 重复文件、搜索模板、归档内搜索 |
| Phase 6 | RFC-018 | Quick View & Viewer Parity | ⏳ 待开始 | Ctrl+Q、增强预览、MD/PDF/媒体 |
| Phase 6 | RFC-019 | Archive Format Parity | ✅ **P1** | P2 / RFC-028 |
| Phase 6 | RFC-020 | Command Line Parity | ⏳ 待开始 | Tab 补全、外开终端、历史持久化 |
| Phase 6 | RFC-022 | Customization & Tab Parity | 🔨 进行中 | **P2 窗格间拖放已落地**；P0/P1 缩略图/Git/标签排序待开始 |
| Phase 6 | RFC-023 | Extended Parity P1 Closure | ✅ P0 已交付 | Tauri E2E 脚本、用户命令条、删除撤销 |
| Phase 6 | RFC-024 | Native Dialogs & Startup Preferences | ✅ P0+P1 已交付 | 原生选目录、可配置启动目录 |
| Phase 7 | RFC-021 | FTP/SFTP Advanced | ⏳ 待开始 | FTPS、FXP、断点续传、代理、连接管理 |
| Phase 7 | RFC-025 | Directory Tree & Branch View | ⏳ 待开始 | 目录树、分支/扁平视图、隐藏文件 |
| Phase 7 | RFC-026 | Selection Mask & Keyboard Help | ⏳ 待开始 | NUM+/−、恢复选择、F1 帮助、Vim 模式 |
| Phase 7 | RFC-027 | File Utilities Toolbox | ⏳ 待开始 | 分割合并、属性、编码、目录大小 |
| Phase 7 | RFC-028 | Sync & Compare Advanced | ⏳ 待开始 | 目录↔ZIP 同步、可编辑 diff |
| Phase 7 | RFC-029 | TC Button Bar & User Macros | ⏳ 待开始 | 用户按钮栏、宏变量 |
| Phase 8 | RFC-030 | Plugin & Lister Ecosystem | ⏸️ Deferred | 插件生态；无时间表，TC parity 不依赖 |
| Phase 6 | RFC-032 | Custom Title Bar & App Shell Layout | ✅ 完成 | `AppShell`/`CustomTitleBar`；见 layout skill |
| Phase 8 | RFC-033 | Auto-Updater & GitHub Release Pipeline | 🔨 进行中 | macOS/Linux 优先；CI 签名 + GitHub Releases |
| Phase 6 | RFC-034 | Drag-and-Drop Shift-to-Move Modifier Parity | 🔨 进行中 | Shift 起拖与放下逻辑已覆盖，待 Tauri 真壳验收 |
| Phase 8 | RFC-035 | Brand Identity: 双域 · Explorasa | ✅ 完成 | 图标与用户可见名称已交付；内部身份保持 Explorasa；签名门禁属 RFC-033 |


## TC Parity 缺口映射（RFC-016～030）

| 来源 | 新 RFC |
|------|--------|
| RFC-001 结案 ⚠️/❌ | RFC-016 |
| RFC-004 P1/P2 | RFC-017 |
| RFC-005 P1/P2 | RFC-018 |
| RFC-006 P1/P2 | RFC-019 |
| RFC-007 P1/P2 | RFC-020 |
| RFC-011 P1+ | RFC-021 |
| RFC-002 P1/P2 + RFC-012 缺口 | RFC-022 |
| RFC-013 P1 余量 | RFC-023 |
| RFC-014 P1/P2 | RFC-024 |
| TC 目录树/分支视图（无旧 RFC） | RFC-025 |
| RFC-003 P2 + TC 掩码选择 | RFC-026 |
| TC 工具箱（无旧 RFC） | RFC-027 |
| RFC-010 扩展 | RFC-028 |
| RFC-013 P1 用户命令 + TC 按钮栏 | RFC-029 |
| RFC-013 P2 插件/Lister | RFC-030 |

## 已完成的基础设施

| 模块 | 状态 | 说明 |
|------|------|------|
| 双窗格文件浏览器 | ✅ 完成 | SplitterLayout + 左右 FilePane |
| 面包屑导航 | ✅ 完成 | PathBreadcrumb 组件 |
| 设备/驱动器栏 | ✅ 完成 | DeviceBar + Rust list_drives |
| 目录列表 | ✅ 完成 | Rust list_dir + 前端渲染 |
| 原生菜单 + i18n | ✅ 完成 | Tauri 原生菜单 + i18next |
| 暗色模式 | ✅ 完成 | Tailwind + Radix Themes |
| 可调列宽表格 | ✅ 完成 | ResizableTable + TanStack Table |
| Monorepo | ✅ 完成 | pnpm + Turborepo |
| App 图标 | ✅ 完成 | 全平台图标生成 |
| Rust workspace | ✅ 完成 | RFC-015 `crates/*` |

## 状态说明

- ✅ 完成 — **该 RFC 在路线图层面承诺的范围** 已实现并合并（若备注写明 **P0**，则 **不含** 未关闭的 P1 / 可选项）。
- ✅ P0 已交付 — **明确**仅 P0 收束；P1 仍以 RFC 正文与备注为准。
- 🔨 进行中 — 当前正在开发
- ⏳ 待开始 — 尚未开始
- ⏸️ Deferred — 有意保留规格，**当前不排期**（可随时重新立项）
- ❌ 已取消 — 不再计划实现

## 建议实现顺序（Phase 6 起）

> **策略（2026-07-24）**：**文件操作全部收束前**，不优先做查看器/定制/导航抛光（RFC-018、022、025 等）。归档、工具箱、重复文件、拖放均属文件操作范畴。

### Priority 1 — File Operations（当前）

| 序 | RFC | 范围 | 状态 |
|----|-----|------|------|
| 1 | **RFC-016 P1** | 操作审计 JSONL、撤销路径与 `autorename` 落盘对齐 | ✅ 已交付 |
| 2 | **RFC-019** | 归档 + vfs；V0→V3；7z/rar | ✅ **S4**（P1 下一项） |
| 3 | **RFC-027 P0** | 文件属性、递归目录大小（从 Phase 7 提前） | ⏳ |
| 4 | **RFC-017 P0** | 重复文件查找 → 批量删除工作流 | ⏳ |
| 5 | **RFC-022 P2** | 窗格/标签间拖放复制·移动 | 🔨 **窗格间已落地**；标签间 ⏳ |
| 6 | **RFC-034** | Shift 拖放修饰键与起拖判定修复 | 🔨 进行中 |
| 7 | **RFC-028** | 目录↔ZIP 同步、空目录同步（依赖 RFC-019 **P1**） | ⏳ |

**已知缺口（无独立 RFC，并入上表或 RFC-022）**

| 缺口 | 说明 | 建议归属 |
|------|------|----------|
| 文件列表右键菜单 | F5/F6/F8/重命名等待实现于 UI；RFC-004/011 假定已有 | RFC-022 或 **RFC-016 P1 后** 小冲刺 |
| 窗格间拖放 | RFC-022 P2 窗格路径已落地；标签间仍 ⏳ | RFC-022 P2 |

**Foundation（已完成）**

1. ~~**RFC-016**~~ ✅ P0 — 冲突全部自动重命名、symlink 防环
2. ~~**RFC-023**~~ ✅ — 删除撤销、用户命令条、E2E 脚本
3. ~~**RFC-024**~~ ✅ — 原生对话框、启动目录设置

### Priority 2 — 查看器 / 命令行 / 定制（文件操作收束后）

1. **RFC-018** → Quick View / 增强预览（原路线图下一项，**延后**）
2. **RFC-020** → 命令行 Tab 补全、历史持久化
3. **RFC-022 P0/P1** → 缩略图网格、标签拖拽、Git 列
4. **RFC-027 P1** → 分割/合并、符号链接、UUE/MIME

### Priority 3 — 导航 / 远程 / 高级

1. **RFC-025**～**026** — 目录树、选择掩码、F1 帮助
2. **RFC-021** — FTP/SFTP 高级
3. **RFC-029** — TC 按钮栏与宏
4. ~~**RFC-030**~~ — 插件（**Deferred**）
