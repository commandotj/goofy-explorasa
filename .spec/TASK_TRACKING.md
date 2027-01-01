# Task Tracking

冲刺与验收跟踪。**须与根目录 [`ROADMAP.md`](./ROADMAP.md) 保持一致**：同一 RFC 的 **状态符号（✅ / 🔨 / ⏳）** 与 **阶段/备注语义** 两边同步更新，避免只改其一。

---

## 与 ROADMAP 对照

| RFC | `ROADMAP.md` 状态 | 本文件 |
|-----|-------------------|--------|
| RFC-001～012 | ✅ | 归档于 `.spec/rfc/completed/` |
| RFC-013 | ✅ P0 已交付 | 见 **§ RFC-013**；P1 已由 **RFC-023** 收束 |
| RFC-014 | ✅ P0 已交付 | 见 **§ RFC-014**；P1 余量 → **RFC-024** |
| RFC-015 | ✅ 完成 | 见 **§ RFC-015** |
| RFC-031 | ✅ 完成 | 见 **§ RFC-031**；归档于 `.spec/rfc/completed/` |
| RFC-032 | ✅ 完成 | 见 **§ RFC-032**；归档于 `.spec/rfc/completed/` |
| RFC-033 | 🔨 进行中 | 见 **§ RFC-033** |
| RFC-034 | ✅ 完成 | 见 **§ RFC-034**；归档于 `.spec/rfc/completed/` |
| RFC-035 | ✅ 完成 | 见 **§ RFC-035**；归档于 `.spec/rfc/completed/` |
| RFC-036 | ✅ 完成 | 见 **§ RFC-036**；归档于 `.spec/rfc/completed/` |
| RFC-037 | ✅ 完成 | `.spec/rfc/completed/0037-specify-format-migration.md` |
| RFC-038 | ✅ 完成 | `.spec/rfc/completed/0038-goofy-brand-refresh.md` |
| RFC-019 | ✅ P1 | P2 未排期 |

---

## RFC-035: Brand Identity: 双域 · Explorasa

**状态**: ✅ 完成（2026-08-08；与 `ROADMAP.md` 一致）
**规格**: `.spec/rfc/completed/035-shuangyu-brand-identity.md`

### 检查清单

- [x] 复核 `双域 · Explorasa` 用户可见文本范围；`productName`、bundle ID、CLI 路径保持 `Explorasa`
- [x] 将已批准双域 SVG 置为唯一图标母版
- [x] 用官方 `tauri icon` 生成 Tauri 平台资源，并同步 Web favicon
- [x] 更新窗口、标题栏、macOS 应用菜单、更新提示和 E2E 标题断言
- [x] 检查 32px / 256px 资源可读性，运行桌面 Jest 与构建配置验证

> `tauri:build` 已编译并生成 `.app`、`.dmg`、updater `.app.tar.gz`；最终 updater 签名因本地缺 `TAURI_SIGNING_PRIVATE_KEY` 退出，归 RFC-033 发布门禁，不阻塞 RFC-035。

---

## RFC-036: Current Directory External Refresh

**状态**: ✅ 完成（2026-11-21；与 `ROADMAP.md` 一致）  
**规格**: `.spec/rfc/completed/0036-current-directory-external-refresh.md`

### 检查清单

- [x] Rust `notify` + `dir_watch_commands.rs`（路径切换 drop 旧 watcher）
- [x] `sync_current_dir_watches` / `current-dir-changed` 事件
- [x] 前端 `useCurrentDirectoryWatch` + `resolveWatchableDirPath`
- [x] `App.tsx` 接入；`fileOpsBusy` 门控
- [x] Jest `watchableDirPath.test.ts` + `useCurrentDirectoryWatch.test.tsx` + Rust `dir_watch_commands` 单测
- [x] 归档至 `.spec/rfc/completed/` 并在 ROADMAP 标 Implemented

---

## RFC-034: Drag-and-Drop Shift-to-Move Modifier Parity

**状态**: ✅ 完成（2026-11-21；与 `ROADMAP.md` 一致）  
**规格**: `.spec/rfc/completed/0034-drag-and-drop-shift-to-move-modifier-parity.md`

### 检查清单

- [x] `ResizableTable.tsx` onSelectStart/onMouseDown 阻断 Shift 拖拽限制
- [x] `filePaneDropAction.ts` 重构 moveOnDrop 修饰键判定
- [x] `filePaneDropModifiers.test.ts` 补全测试覆盖
- [x] Jest 测试 `pnpm --filter @goofy/desktop test` 全绿

---

## RFC-033: Auto-Updater & GitHub Release Pipeline

**状态**: 🔨 进行中（与 `ROADMAP.md` 一致）  
**规格**: `.spec/rfc/033-auto-updater-and-release-pipeline.md`  
**发版说明**: `apps/desktop/docs/RELEASE.md`

### 检查清单

- [x] Ed25519 公钥入 `tauri.conf.json`；私钥文档化（`docs/RELEASE.md`）
- [x] `tauri.conf.json`：`createUpdaterArtifacts` + `plugins.updater`
- [x] `.github/workflows/release.yml`（tag `v*` → macOS aarch64/x64 + Linux）
- [ ] macOS 代码签名 + 公证（需 GitHub Secrets 手测）
- [ ] Linux AppImage CI 构建 + 上传（需首版 tag 手测）
- [ ] GitHub Release + `latest.json`（`tauri-action` `includeUpdaterJson`）
- [x] `tauri-plugin-updater` / `process` + 设置页「检查更新」
- [x] Jest：`updater.test.ts`
- [ ] macOS / Linux 端到端更新验收

---

## RFC-032: Custom Title Bar & App Shell Layout（已完成）

**状态**: ✅ 完成（2026-07-25；与 `ROADMAP.md` 一致）  
**规格**: `.spec/rfc/completed/032-top-header-and-device-bar-layout-refactoring.md`  
**技能**: `.cursor/skills/explorasa-layout-management/SKILL.md`

### 检查清单

- [x] Tauri Overlay 标题栏（`tauri.conf.json` + `macos_window.rs`）
- [x] `AppShell` + `CustomTitleBar`（文档流首行，`data-tauri-drag-region`）
- [x] `TitleBarActions`（主题/设置在标题栏右侧）
- [x] 每窗格 `DeviceBar` / 状态栏保留；`showStatusBar` + `shrink-0`
- [x] `theme-surfaces.css` + Solarized Dark 壳层统一
- [x] 撤销 `AppTopChrome` / `ThemeSwitcher` fixed 浮层
- [x] `pnpm --filter @goofy/desktop test` 全绿

---

## RFC-031: Single Instance Execution & Argument Forwarding（已完成）

**状态**: ✅ 完成（2026-07-25；与 `ROADMAP.md` 一致）  
**规格**: `.spec/rfc/completed/031-single-instance-execution.md`

### 检查清单

- [x] 添加 `tauri-plugin-single-instance` 依赖
- [x] 在 `src-tauri/src/lib.rs` 中初始化 single instance 插件
- [x] 在窗口被重复唤醒时取消最小化 (`unminimize`)、显示 (`show`) 并获得焦点 (`set_focus`)
- [x] `cli_args.rs`：解析 CLI 路径并 emit `cli-open-paths`
- [x] 冷启动 `take_pending_cli_paths` + 前端 `dispatchCliOpenPaths`
- [x] Rust / Jest 单元测试
- [x] `pnpm clippy` / `cargo check` 通过

---

## RFC-015: Rust Backend Cargo Workspace Refactoring（已完成）

**状态**: ✅ 完成（与 `ROADMAP.md` 一致）  
**规格**: `.spec/rfc/completed/015-rust-backend-cargo-workspace-refactoring.md`

### 检查清单

- [x] 根目录 `Cargo.toml` 配置 Cargo Workspace
- [x] 创建各领域 crate (`crates/goofy-core-ops`, `crates/goofy-archive`, `crates/goofy-search`, `crates/goofy-sync`, `crates/goofy-remote`, `crates/goofy-rename`)
- [x] 拆分与迁移 Rust 代码，`apps/desktop/src-tauri` 依赖 workspace crates
- [x] 校验 `cargo check` 编译通过

---

## TC Parity Backlog（RFC-016～030 · 2026-07-24 立项）

**状态**: ⏳ 全部待开始（与 `ROADMAP.md` 一致）  
**规格目录**: `.spec/rfc/016-*.md` … `030-*.md`

| RFC | 标题 | 阶段 |
|-----|------|------|
| RFC-016 | Core File Operations Parity | Phase 6 | ✅ P0 已交付 |
| RFC-017 | Search & Duplicate Finder | Phase 6 |
| RFC-018 | Quick View & Viewer Parity | Phase 6 |
| RFC-019 | Archive Format Parity | Phase 6 |
| RFC-020 | Command Line Parity | Phase 6 |
| RFC-022 | Customization & Tab Parity | Phase 6 | 🔨 P2 窗格拖放 |
| RFC-023 | Extended Parity P1 Closure | Phase 6 | ✅ P0 已交付 |
| RFC-024 | Native Dialogs & Startup Preferences | Phase 6 | ✅ P0+P1 已交付 |
| RFC-021 | FTP/SFTP Advanced | Phase 7 |
| RFC-025 | Directory Tree & Branch View | Phase 7 |
| RFC-026 | Selection Mask & Keyboard Help | Phase 7 |
| RFC-027 | File Utilities Toolbox | Phase 7 |
| RFC-028 | Sync & Compare Advanced | Phase 7 |
| RFC-029 | TC Button Bar & User Macros | Phase 7 |
| RFC-030 | Plugin & Lister Ecosystem | Phase 8 | ⏸️ Deferred |

**说明**: 开工某一 RFC 时，在本文件新建对应 `## RFC-NNN` 小节并从该 RFC 复制检查清单；完工后 `ROADMAP.md` 标 ✅ 并 `git mv` 至 `.spec/rfc/completed/`。

---

## File Ops Priority（文件操作优先 · 2026-07-24）

**策略**: 见 `ROADMAP.md` **Priority 1 — File Operations**。在下列项收束前，**不**开工 RFC-018/025 等非文件操作 RFC。

| 序 | RFC | P0/P1 | 状态 |
|----|-----|-------|------|
| **1** | RFC-016 | P1 审计日志 + 撤销/autorename 路径对齐 | ✅ **(DONE)** |
| 2 | RFC-019 | 归档 V0→V3 + S3/S4 + P1 | ✅ **P1**（P2 / RFC-028 可开工） |
| 3 | RFC-027 | P0 属性 + 目录大小 | ⏳ |
| 4 | RFC-017 | P0 重复文件查找 | ⏳ |
| 5 | RFC-022 | P2 拖放复制/移动 | 🔨 **窗格间已落地** |
| 6 | RFC-028 | 目录↔ZIP 同步（依赖 RFC-019 P1） | ⏳ |

**无 RFC 编号缺口**: 文件列表右键菜单（复制/剪切/删除/重命名）— 建议在 RFC-016 P1 后、RFC-019 前或并入 RFC-022 前的小冲刺。

### RFC-016 P1 检查清单（下一冲刺）

- [x] `audit_log` JSONL 模块 + 设置开关
- [x] 撤销栈路径与冲突 `autorename` 实际落盘路径对齐（`FileOpResult.transfers`）
- [x] Rust 单测 + Jest 撤销路径对齐测试
- [ ] 可选：文件列表右键菜单（若本冲刺纳入）

---

## RFC-019: Archive Format Parity

**状态**: ✅ **P1 完成**（2026-07-31）；下一项 **P2**（嵌套/加密/分卷，未排期）  
**当前冲刺**: P2 或 RFC-028（目录↔ZIP 同步，依赖 P1）

### 切片检查清单（crate-first）

- [x] **V2** `list_vfs` + G11 + `vfs-bridge.ts` + zip `io::copy`
- [x] **V3** UI + E2E J1–J7（mock 壳）、J6 ← **完成 2026-07-31**
- [x] **S3** 7Z 只读（`sevenz-rust2`）← **完成 2026-07-31**
- [x] **S4** RAR 只读（`rars`）← **完成 2026-07-31**
- [x] **P1** 互拷 + 追加（autorename）← **完成 2026-07-31**
- [ ] **P2** 嵌套 / 加密 / 分卷（未排期）

### Spike / 门禁台账

| 项 | 时机 | 记录位置 |
|----|------|----------|
| `goofy-vfs` crate 骨架 | V1 开工前 | 根 `Cargo.toml` workspace |
| sevenz crate 选型 | S3 开工前 ≤2 天 | **选用 `sevenz-rust2` 0.19.4 · Apache-2.0 · 2026-07-31** |
| RAR license | S4 开工前 | **选用 `rars` 0.4.7 · MIT OR Apache-2.0 · 纯 Rust · 2026-07-31** |

---

## RFC-022: Customization & Tab Parity（P2 进行中）

**状态**: 🔨 **P2 窗格间拖放已落地**（2026-07-25）；P0/P1 ⏳  
**规格**: `.spec/rfc/022-customization-and-tab-parity.md`（含 **§ P2 窗格间拖放**、不变量、回归测试）

### P2 窗格间拖放检查清单

- [x] HTML5 `draggable` 文件行（`ResizableTable`）
- [x] `filePaneDragDrop`：MIME + 内存 `activeDragPayload`（WebView `getData` 回退）
- [x] `commitFilePaneDrop` → `applyFilePaneDropCommit` → `doCopy`/`doMove`（默认复制，Shift=移动）
- [x] 窗格 `onDrop` + 全局 capture 双路径提交
- [x] WebKit `dragend` 先于 `drop`：延迟 session 清理 + `dropHandled` 生命周期
- [x] 对侧悬停 ring（`goofy:file-pane-drag-hover`）
- [x] Jest：`filePaneDropRegression` + `filePaneDropBridge` + `useFilePaneDragDrop` + `filePanePointerDrag.integration`
- [x] `dragDropEnabled: false`（`tauri.conf.json`）
- [x] 手测：重复拖放触发冲突框（与 F5 一致）
- [ ] 标签间拖放（`TabBar` drop target）
- [ ] Tauri 真壳拖放 E2E（自动化）

### 任务进度

* 2026-07-24 — P2 窗格间拖放前端首版；WebKit session / `stopPropagation` 修复。
* 2026-07-25 — **根因修复**：`tauri.conf.json` `dragDropEnabled: false`；`applyFilePaneDropCommit` 统一 App/测试契约；RFC 合并 P2 单节 + 不变量；`filePaneDropRegression` 回归套件。

---

## RFC-023: Extended Parity P1 Closure（已结案）

**状态**: ✅ **P0 已交付**（2026-07-24 结案）  
**规格**: `.spec/rfc/completed/023-extended-parity-p1-closure.md`

### 检查清单

- [x] `pnpm e2e:tauri`：`scripts/e2e-tauri.mjs`
- [x] `UserCommandsPanel` + `user-commands.json`
- [x] 删除撤销：`restore_from_trash` + vault + Ctrl+Z
- [x] CI：`.github/workflows/e2e-rfc023.yml`
- [x] README / AGENTS 更新

### 开放项（不阻塞结案）

- [ ] 真壳 WebDriver F5/F7 / 切窗格 UI E2E

### 任务进度

* 2026-07-24 — P0 交付合并；RFC 正文结案；下一项 **RFC-024**。

---

## RFC-024: Native Dialogs & Startup Preferences（已结案）

**状态**: ✅ **P0+P1 已交付**（2026-07-24 结案）  
**规格**: `.spec/rfc/completed/024-native-dialogs-and-startup-preferences.md`

### 检查清单

- [x] `tauri-plugin-dialog` + `dialog:default` capability
- [x] `openDirectoryDialog` / `saveFileDialog`（`defaultPath = effectiveDir`）
- [x] 菜单 File → Open / Save 接线
- [x] `SettingsDialog` 常规 Tab：home / last / custom 启动目录
- [x] `resolveBootstrapPath` + Jest
- [x] RFC / ROADMAP 同步

### 任务进度

* 2026-07-24 — P0+P1 交付结案。

---

## RFC-014: Home Directory & Startup Path Defaults（已交付 P0）

**状态**: ✅ P0 已交付（与 `ROADMAP.md` 一致）  
**规格**: `.spec/rfc/completed/014-home-directory-and-startup-defaults.md`

### 检查清单（与 RFC-014 Implementation 对齐）

#### 启动与 Redux

- [x] `App`：`restoreTabs` 之后按活动标签路径 `fetchDirectoryForTab`；空路径 → `getHomeDir()` → 失败则 `/`
- [x] `getHomeDir` 失败时 `catch` 仍能 bootstrap，不阻塞书签/配置加载
- [x] `homeDir` 存于 React state；`useState` 已从 `react` 导入

#### 对话框与快捷键 UI

- [x] 搜索 `initialDir`、书签 `currentPath`、同步 `leftDir`/`rightDir` 使用 `pane0FallbackPath` / `pane1FallbackPath`（`pane || home || /`）
- [x] 抽离可复用的 `effectiveDir()` 并在 `App.tsx` 中复用
- [x] Jest：`effectiveDir` 单元测试通过

#### P1

- [ ] Tauri 原生选目录：`defaultPath` = 焦点窗格路径 `||` home
- [ ] 相关菜单/IPC 与前端对齐

#### 测试

- [ ] Jest：`effectiveDir` / fallback 纯函数（空串、空格、有路径、home 为 null）
- [ ] 手测：无 `localStorage` 首次启动；有 `goofy-tabs-v1` 恢复后路径不被错误覆盖

#### 交付同步

- [x] `ROADMAP.md` 含 RFC-014 行且状态已随实现改为 🔨
- [ ] RFC-014 正文检查清单与 **最后更新** 与代码一致；P0 全满后 **ROADMAP → ✅**

### 任务进度

* 2026-03-28 — `App.tsx`：`bootstrapPanes` + `homeDir` + `pane*FallbackPath`；与 RFC-014「现状说明」一致。

---

## RFC-013: Extended TC Parity & Quality

**状态**: ✅ **P0 已交付**（与 `ROADMAP.md`「✅ P0 已交付」一致）  
**说明**: **不**声称 RFC-013 全文结案。`.spec/rfc/completed/013-*.md` 内仍有 `[ ]`（如可选 CI、Rust 侧删除撤销「若做」、P1 E2E/命令条等）。路线图上的 ✅ 只表示 **当时承诺的 P0 范围** 已合并。

### 仍未关闭（RFC 正文与 Goals 已写明，非「偷偷欠账」）

- [ ] P1：Tauri WebView E2E（tauri-driver 等）接线
- [ ] P1：用户命令条（轻量）
- [ ] （可选）CI：`workflow_dispatch` / nightly 跑 Playwright 或 tauri-driver

### 任务进度（摘要）

* 2026-03-28 — P0：传输队列、`performFileOpUndo`、复制/移动撤销栈、Jest/文档；路线图标注为 P0 交付，**不**等同于 P1 已完成。

---

## RFC-001: Core File Operations（历史）

**状态**: ✅ 完成（与 `ROADMAP.md` 一致）

**说明**: 核心文件操作、进度/冲突对话框与快捷键已由后续 RFC（含 013 测试覆盖）继承；全链路 Playwright 仍以 RFC-013 备注为准。

## Active

- [ ] Implement RFC 0027: File Utilities Toolbox (RFC 0027)
- [ ] Implement RFC 0017: Search & Duplicate Finder (RFC 0017)
- [ ] Implement RFC 0022: Customization & Tab Parity (RFC 0022)
- [ ] Implement RFC 0028: Sync & Compare Advanced (RFC 0028)
- [ ] Implement RFC 0018: Quick View & Viewer Parity (RFC 0018)
- [ ] Implement RFC 0020: Command Line Parity (RFC 0020)
- [ ] Implement RFC 0025: Directory Tree & Branch View (RFC 0025)
- [ ] Implement RFC 0026: Selection Mask & Keyboard Help (RFC 0026)
- [ ] Implement RFC 0021: FTP/SFTP Advanced (RFC 0021)
- [ ] Implement RFC 0029: TC Button Bar & User Macros (RFC 0029)
- [ ] Implement RFC 0019: Archive Format Parity P2 (RFC 0019)
- [ ] Implement RFC 0033: Auto-Updater & GitHub Release Pipeline (RFC 0033)
- [ ] Implement RFC 0030: Plugin & Lister Ecosystem — Deferred (RFC 0030)

## Done

- [x] Implement RFC 0001: Core File Operations (RFC 0001)
- [x] Implement RFC 0002: Multi-Tab Support (RFC 0002)
- [x] Implement RFC 0003: Keyboard Navigation (RFC 0003)
- [x] Implement RFC 0004: Search & Filter (RFC 0004)
- [x] Implement RFC 0005: File Viewer (RFC 0005)
- [x] Implement RFC 0006: Archive Handling (RFC 0006)
- [x] Implement RFC 0007: Command Line Bar (RFC 0007)
- [x] Implement RFC 0008: Bookmarks & Favorites (RFC 0008)
- [x] Implement RFC 0009: Multi-Rename Tool (RFC 0009)
- [x] Implement RFC 0010: Directory Sync & Comparison (RFC 0010)
- [x] Implement RFC 0011: FTP/SFTP Client (RFC 0011)
- [x] Implement RFC 0012: Customization, Columns & Theming (RFC 0012)
- [x] Implement RFC 0013: Extended TC Parity & Quality P0 (RFC 0013)
- [x] Implement RFC 0014: Home Directory & Startup Defaults P0 (RFC 0014)
- [x] Implement RFC 0015: Rust Backend Cargo Workspace Refactoring (RFC 0015)
- [x] Implement RFC 0016: Core File Operations Parity P0+P1 (RFC 0016)
- [x] Implement RFC 0023: Extended Parity P1 Closure (RFC 0023)
- [x] Implement RFC 0024: Native Dialogs & Startup Preferences (RFC 0024)
- [x] Implement RFC 0031: Single Instance Execution (RFC 0031)
- [x] Implement RFC 0032: Custom Title Bar & App Shell Layout (RFC 0032)
- [x] Implement RFC 0034: Drag-and-Drop Shift-to-Move Modifier Parity (RFC 0034)
- [x] Implement RFC 0035: Brand Identity: 双域 · Explorasa (RFC 0035)
- [x] Implement RFC 0036: Current Directory External Refresh (RFC 0036)
- [x] Implement RFC 0037: Migrate .spec to specify 4-digit format (RFC 0037)
- [x] Implement RFC 0038: Goofy Brand Refresh (RFC 0038)
