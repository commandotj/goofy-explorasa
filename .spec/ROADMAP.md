# Goofy Roadmap

> 简体中文 | [English](README.en.md)

**冲刺台账**：详细勾选与日期见 [`TASK_TRACKING.md`](./TASK_TRACKING.md)。  
**RFC 规格（进行中）**：`.spec/rfc/NNNN-*.md`（当前 RFC-0017～0022、0025～0030、0033）  
**RFC 规格（已结案）**：`.spec/rfc/completed/NNNN-*.md`（RFC-0001～0016、0023、0024、0031、0032、0034～0038）

更新任一文件时，请使用 `specify` CLI 同步状态，避免与下表漂移。

## 进度总览

| 阶段 | RFC | 标题 | 状态 | 备注 |
|------|-----|------|------|------|
| Phase 1 | [RFC-0001](rfc/completed/0001-core-file-operations.md) | Core File Operations | Implemented · ✅ 完成 | 复制/移动/删除/重命名/新建文件夹 |
| Phase 1 | [RFC-0002](rfc/completed/0002-multi-tab-support.md) | Multi-Tab Support | Implemented · ✅ 完成 | 每个窗格多标签页 + 持久化 |
| Phase 1 | [RFC-0003](rfc/completed/0003-keyboard-navigation.md) | Keyboard Navigation | Implemented · ✅ 完成 | 完整键盘导航、光标、快速搜索 |
| Phase 2 | [RFC-0004](rfc/completed/0004-search-and-filter.md) | Search & Filter | Implemented · ✅ 完成 | 文件搜索 + Ctrl+F 快速过滤 |
| Phase 2 | [RFC-0005](rfc/completed/0005-file-viewer.md) | File Viewer | Implemented · ✅ 完成 | F3 文本/十六进制/图片预览 |
| Phase 2 | [RFC-0006](rfc/completed/0006-archive-handling.md) | Archive Handling | Implemented · ✅ 完成 | ZIP/TAR/TAR.GZ 浏览与解压缩 |
| Phase 3 | [RFC-0007](rfc/completed/0007-command-line-bar.md) | Command Line Bar | Implemented · ✅ 完成 | 底部命令行 + 输出面板 |
| Phase 3 | [RFC-0008](rfc/completed/0008-bookmarks-and-favorites.md) | Bookmarks | Implemented · ✅ 完成 | 目录书签 + 分类管理 |
| Phase 3 | [RFC-0009](rfc/completed/0009-multi-rename-tool.md) | Multi-Rename | Implemented · ✅ 完成 | 批量重命名 + 实时预览 + 撤销 |
| Phase 4 | [RFC-0010](rfc/completed/0010-directory-sync-and-comparison.md) | Directory Sync & Compare | Implemented · ✅ 完成 | 目录对比 + 文件 diff + 同步 |
| Phase 4 | [RFC-0011](rfc/completed/0011-ftp-sftp-client.md) | FTP / SFTP | Implemented · ✅ 完成 | 远程连接 + 上传下载（高级见 RFC-021） |
| Phase 4 | [RFC-0012](rfc/completed/0012-customization-columns-theming.md) | Customization | Implemented · ✅ 完成 | 自定义列/颜色/字体/主题/布局 |
| Phase 5 | [RFC-0013](rfc/completed/0013-extended-tc-parity-and-quality.md) | Extended TC Parity & Quality | Implemented · ✅ P0 已交付 | P1 已由 **RFC-023** 收束（WebDriver 开放） |
| Phase 5 | [RFC-0014](rfc/completed/0014-home-directory-and-startup-defaults.md) | Home Directory & Startup Path Defaults | Implemented · ✅ P0 已交付 | P1/P2 已由 **RFC-024** 收束 |
| Phase 6 | [RFC-0015](rfc/completed/0015-rust-backend-cargo-workspace-refactoring.md) | Rust Backend Cargo Workspace Refactoring | Implemented · ✅ 完成 | `crates/*` workspace |
| Phase 6 | [RFC-0016](rfc/completed/0016-core-file-operations-parity.md) | Core File Operations Parity | Implemented · ✅ P0+P1 已交付 | P1 审计日志 + 撤销路径对齐；右键菜单见缺口表 |
| Phase 6 | [RFC-0017](rfc/0017-search-and-duplicate-finder.md) | Search & Duplicate Finder | Draft · ⏳ 待开始 | 重复文件、搜索模板、归档内搜索 |
| Phase 6 | [RFC-0018](rfc/0018-quick-view-and-viewer-parity.md) | Quick View & Viewer Parity | Draft · ⏳ 待开始 | Ctrl+Q、增强预览、MD/PDF/媒体 |
| Phase 6 | [RFC-0019](rfc/0019-archive-format-parity.md) | Archive Format Parity | Approved · ✅ **P1** | P2 / RFC-028 |
| Phase 6 | [RFC-0020](rfc/0020-command-line-parity.md) | Command Line Parity | Draft · ⏳ 待开始 | Tab 补全、外开终端、历史持久化 |
| Phase 6 | [RFC-0022](rfc/0022-customization-and-tab-parity.md) | Customization & Tab Parity | Approved · 🔨 进行中 | **P2 窗格间拖放已落地**；P0/P1 缩略图/Git/标签排序待开始 |
| Phase 6 | [RFC-0023](rfc/completed/0023-extended-parity-p1-closure.md) | Extended Parity P1 Closure | Implemented · ✅ P0 已交付 | Tauri E2E 脚本、用户命令条、删除撤销 |
| Phase 6 | [RFC-0024](rfc/completed/0024-native-dialogs-and-startup-preferences.md) | Native Dialogs & Startup Preferences | Implemented · ✅ P0+P1 已交付 | 原生选目录、可配置启动目录 |
| Phase 7 | [RFC-0021](rfc/0021-ftp-sftp-advanced.md) | FTP/SFTP Advanced | Draft · ⏳ 待开始 | FTPS、FXP、断点续传、代理、连接管理 |
| Phase 7 | [RFC-0025](rfc/0025-directory-tree-and-branch-view.md) | Directory Tree & Branch View | Draft · ⏳ 待开始 | 目录树、分支/扁平视图、隐藏文件 |
| Phase 7 | [RFC-0026](rfc/0026-selection-mask-and-keyboard-help.md) | Selection Mask & Keyboard Help | Draft · ⏳ 待开始 | NUM+/−、恢复选择、F1 帮助、Vim 模式 |
| Phase 7 | [RFC-0027](rfc/0027-file-utilities-toolbox.md) | File Utilities Toolbox | Draft · ⏳ 待开始 | 分割合并、属性、编码、目录大小 |
| Phase 7 | [RFC-0028](rfc/0028-sync-and-compare-advanced.md) | Sync & Compare Advanced | Draft · ⏳ 待开始 | 目录↔ZIP 同步、可编辑 diff |
| Phase 7 | [RFC-0029](rfc/0029-tc-button-bar-and-user-macros.md) | TC Button Bar & User Macros | Draft · ⏳ 待开始 | 用户按钮栏、宏变量 |
| Phase 8 | [RFC-0030](rfc/0030-plugin-and-lister-ecosystem.md) | Plugin & Lister Ecosystem | Pending · ⏸️ Deferred | 插件生态；无时间表，TC parity 不依赖 |
| Phase 5 | [RFC-0031](rfc/completed/0031-single-instance-execution.md) | Single Instance Execution & Argument Forwarding | Implemented · ✅ 完成 | 单实例唤醒与 CLI 路径转发 |
| Phase 6 | [RFC-0032](rfc/completed/0032-top-header-and-device-bar-layout-refactoring.md) | Custom Title Bar & App Shell Layout | Implemented · ✅ 完成 | `AppShell`/`CustomTitleBar`；见 layout skill |
| Phase 8 | [RFC-0033](rfc/0033-auto-updater-and-release-pipeline.md) | Auto-Updater & GitHub Release Pipeline | Approved · 🔨 进行中 | macOS/Linux 优先；CI 签名 + GitHub Releases |
| Phase 6 | [RFC-0034](rfc/completed/0034-drag-and-drop-shift-to-move-modifier-parity.md) | Drag-and-Drop Shift-to-Move Modifier Parity | Implemented · ✅ 完成 | Shift 起拖阻断修复与 dragover/drop 修饰键识别；归档于 `.spec/rfc/completed/` |
| Phase 8 | [RFC-0035](rfc/completed/0035-shuangyu-brand-identity.md) | Brand Identity: 双域 · Explorasa | Implemented · ✅ 完成 | 图标与用户可见名称已交付；签名门禁属 RFC-033 |
| Phase 6 | [RFC-0036](rfc/completed/0036-current-directory-external-refresh.md) | Current Directory External Refresh | Implemented · ✅ 完成 | 两窗格当前本地目录外部变更自动刷新 + Rust/Jest 单元闭环 |
| Meta | [RFC-0037](rfc/completed/0037-specify-format-migration.md) | Migrate .spec to specify 4-digit format | Implemented · ✅ 完成 | 4 位 RFC ID、status 头、`specify` validate 与 sync-check 全绿 |
| Phase 8 | [RFC-0038](rfc/completed/0038-goofy-brand-refresh.md) | Goofy Brand Refresh | Implemented · ✅ 完成 | Goofy 视觉与内部 crate/包名重命名已交付 |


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
| 2 | **RFC-019** | 归档 + vfs；V0→V3；7z/rar | ✅ P1 已交付 |
| 3 | **RFC-034** | Shift 拖放修饰键与起拖判定修复 | ✅ 完成 |
| 4 | **RFC-036** | 当前目录外部 fs 变更自动刷新 | ✅ 完成 |
| 5 | **RFC-027 P0** | 文件属性、递归目录大小（从 Phase 7 提前） | ⏳ 待开始 |
| 6 | **RFC-017 P0** | 重复文件查找 → 批量删除工作流 | ⏳ 待开始 |
| 7 | **RFC-022 P2** | 窗格/标签间拖放复制·移动 | 🔨 窗格间已落地；标签间 ⏳ |
| 8 | **RFC-028** | 目录↔ZIP 同步、空目录同步（依赖 RFC-019 **P1**） | ⏳ 待开始 |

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
