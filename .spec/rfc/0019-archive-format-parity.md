# RFC-019: Archive Format Parity

**Status:** Approved — P1 delivered; P2 unscheduled

| 字段         | 值                                      |
| ------------ | --------------------------------------- |
| **编号**     | RFC-019                                 |
| **标题**     | Archive Format Parity                   |
| **最后更新** | 2026-07-31（S4：`rars` 只读 backend + E2E） |
| **阶段**     | Phase 6 — TC Parity Closure             |
| **作者**     | Explorasa Core Team                     |
| **创建日期** | 2026-07-24                              |
| **依赖**     | RFC-006、RFC-015、RFC-001（文件操作队列） |

---

## Review Round 5–6 — 批准门禁（Linus / Kent / Martin）

**Round 5**：E2E、VFS、V0–V3、G1–G14。  
**Round 6**：G15 Remote 分层（crate 零 Tauri）；G14 样例表；doc nits。  
**2026-07-26**：维护者批准；状态 **Approved · V0**；实现按 §Delivery Phases 顺序推进。

### 批准门禁（G1–G15，唯一清单）

| # | 项 | 来源 | 说明 |
|---|-----|------|------|
| G1 | **Zip slip 拒绝** | Linus | **V0** `explorasa-archive` extract；≥1 Rust 单测 |
| G2 | **TAR/ZIP symlink 拒绝** | Linus | **V0** backend + 单测 |
| G3 | **表驱动 detect + round-trip** | Kent | **V0**：扩展名 × magic × 真文件；tar.bz2/xz；**plain `.tar` 无 magic**（见 §格式检测） |
| G4 | **无反依赖** | Martin | 类型仅在 `explorasa-archive`；**`explorasa-vfs` 零 Tauri 依赖**（G15） |
| G5 | **Checklist 诚实** | Kent | 未 Approved 不得勾 ✅ |
| G6 | **Test Plan** | Kent | crate 命令 + Jest + **J0 CI**（§Test Plan） |
| G7 | **E2E 旅程** | Architect | §User Journeys J1–J8 |
| G8 | **VFS + Router** | Martin | §VFS Layer + §Operation Router |
| G9 | **UI 契约** | Architect | §UI Contract；`archive_inner` 供 `plan_operation` |
| G10 | **crate-first** | Architect | §Delivery Phases；V0–V1 禁止改 FilePane |
| G11 | **Router 编排 SSOT** | Linus | `plan_operation` 唯一编排；**V2** command 强制；**V3** UI 不得 bypass |
| G12 | **F6 Archive→Local** | Linus | = **ExtractArchive**（不删除源归档文件） |
| G13 | **Crate 测试 + J0** | Kent | `cargo test -p explorasa-archive` / `-p explorasa-vfs` |
| G14 | **Router 表驱动** | Kent | `router.rs` 用例表见 §Test Plan · G14 |
| G15 | **Remote 列表分层** | Martin | **`explorasa-vfs::list` 仅 Local + Archive**；`VfsPath::Remote` 的 list 由 **V2 `list_vfs` command** 分支 → 现有 `list_remote` |

### 批准流程

1. ~~维护者确认 **G1–G15** 写入正文。~~ ✅ **2026-07-26**
2. 状态 → **Approved · 🔨 进行中（V0）**。
3. **当前**：**V0** — `explorasa-archive` + G1–G3 单测。
4. 顺序：**V0 → V1 → V2 → V3 → S3 → S4**（§Delivery Phases）。

### Review Round 3–4（历史，已 supersede）

<details>
<summary>三轮 S1 原型评阅 + 四轮 E2E 补全（已并入 Round 5，点击展开）</summary>

- 工作区 **S1 monolith 原型已废弃**；现行以 crate-first V0 为准。
- 原 G1–G10、原型表、Round 4 缺口 — 不再双份维护。

</details>

---

## Summary

将归档能力扩展到 TC 常见格式，并经 **`explorasa-vfs` 统一虚拟路径浏览**。**crate-first**：先测 crate，再 IPC，最后 UI。

### Delivery Phases（唯一阶段表 — 废弃并行 S1/S2 命名）

| 阶段 | 交付 | UI | 测试门禁 |
|------|------|-----|----------|
| **V0** | `explorasa-archive`：detect + zip + tar/tgz/**bz2/xz** backend；G1 G2 G3 | **无** | **J0** `cargo test -p explorasa-archive` |
| **V1** | `explorasa-vfs`：parse/list/caps/`plan_operation`（纯函数） | **无** | `cargo test -p explorasa-vfs` + **G14** |
| **V2** | `list_vfs` IPC；monolith 委托；`archive_commands` **<400 行**业务逻辑 | **无** | rust-test + Jest 契约；`compress_files` IPC 测 |
| **V3** | UI Operation Router；J4 对侧 F5/F6；删 `prompt` 解压 | **是** | E2E J1–J3、J6；RC 前 J4/J7 |
| **S3** | 7z 只读 backend | V3 后 | sevenz spike + fixture |
| **S4** | rar 只读 backend | V3 后 | license + CI |

**Workspace**：V1 在根 `Cargo.toml` 增加 `crates/explorasa-vfs`。

> 原「S1 monolith bz2/xz」「独立 S2 迁 crate」**合并进上表**；工作区 S1 原型 **废弃**。

**P1**：归档互拷（临时目录中转）、向已有 ZIP/TAR 追加。  
**P2**：嵌套归档路径栈、加密 ZIP、分卷包。

> **与 RFC-028 关系**：RFC-028（目录↔ZIP 同步）**仅依赖本 RFC 的 P1**（归档内复制 + 队列语义），**不阻塞于** S3/S4 或 P2。

---

## 现状与问题（评审共识）

> **2026-07-31**：V0–V3 已交付；下列为 **剩余** 或 **已知技术债**（非阻塞 V3）。

| 问题 | 说明 |
|------|------|
| 扩展名 SSOT | Rust 含 `.7z`/`.rar`（S3/S4）；TS `ARCHIVE_EXTENSIONS` 为 P0 子集；Jest 对齐测已加，**无** `build.rs` 生成 |
| 路径 SSOT | TS `parseVirtualPath` 与 Rust `parse_path` 仍双份 |
| 性能 | 大归档列表无上限策略 |
| **E2E** | J1–J7、J6 已在 Playwright mock 壳；**J5**、**J8**、Tauri WebView 真壳 extract **未**自动化 |
| **选中路径** | `Tab.selectedItems` 未迁 logical path；`FilePane` 用行 index + `childPath` 解析 |
| **遗留 slice** | `fileManagerSlice` 仍在 store，主路径为 `tabsSlice` |

<details>
<summary>已解决（V0–V3，点击展开）</summary>

- Monolith `archive_commands` ~800+ 行 → 薄封装 + crate
- 空 crate → `explorasa-archive` / `explorasa-vfs` 完整
- `prompt` 解压 → F5/F6 `plan_operation`
- `useFileOps` 归档旁路 → `planVfsOperation` + `extract_archive`
- `dragDropEnabled = !isInArchive` → `getVfsCapsSync`

</details>

---

## E2E System View（端到端）

从用户手势到磁盘的完整链路。**UI 不区分「真目录」与「虚拟目录」外观**，差异在 **capabilities + 路由**。

```
┌─────────────────────────────────────────────────────────────────────────┐
│ User (keyboard / mouse / menu)                                           │
└───────────────────────────────┬─────────────────────────────────────────┘
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ FilePane / useKeyboardNav / useFilePaneDragDrop / CompressDialog         │
│   Tab.path: string (display path, TC-style)                              │
│   Tab.entries: FileEntry[] (uniform list row)                            │
│   selection: row index → resolve to logical path via join + VFS rules    │
└───────────────────────────────┬─────────────────────────────────────────┘
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ tabsSlice.loadEntries(path)  ──目标──▶  list_vfs(path)  [V3]            │
│   现状: remote | archive | list_dir 三分支 [待废弃]                       │
└───────────────────────────────┬─────────────────────────────────────────┘
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Tauri IPC (thin)                                                         │
│   list_vfs | extract_archive | compress_files | copy_files (RFC-001)       │
└───────────────────────────────┬─────────────────────────────────────────┘
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ explorasa-vfs                                                            │
│   parse_path → VfsPath                                                   │
│   capabilities → VfsCaps                                                   │
│   list / plan_operation                                                  │
└───────┬─────────────────┬─────────────────────────────────────────────┘
        ▼                 ▼
┌───────────────┐  ┌──────────────────┐  ┌────────────────────────────┐
│ local (std)   │  │ explorasa-archive │  │ Remote list：见 G15 ↓      │
└───────────────┘  └──────────────────┘  └────────────────────────────┘
```

**G15 — Remote 列表（crate 边界）**

| 层 | 职责 |
|----|------|
| **`explorasa-vfs`** | `parse_path` 识别 `VfsPath::Remote`；`capabilities`；**`list()` 仅 `Local` + `Archive`**（纯 Rust，**零 Tauri**） |
| **`vfs_commands::list_vfs`（V2）** | `parse_path` 后若 `Remote` → 调用既有 **`list_remote`**；否则 `explorasa_vfs::list` |

不迁入 `explorasa-remote` crate（RFC-030）；P0 不统一 remote 变异操作路由。

**设计原则**

| # | 原则 |
|---|------|
| 1 | **显示路径**仍是单字符串（面包屑、标签标题、历史）— 与 RFC-006 / TC 一致 |
| 2 | **解析与能力**在 Rust `explorasa-vfs` SSOT；TS 可 mirror + 一致性测试 |
| 3 | **列表**统一 `VfsEntry` → 映射为 UI `FileEntry` |
| 4 | **变异操作**（copy/move/delete/compress/extract）走 **Operation Router**，禁止 `FilePane` 内 `prompt` 长期存在 |
| 5 | **crate-first**：V0–V1 无 UI 依赖；E2E 在 V3 后接 Playwright/Tauri |

---

## VFS Layer（`explorasa-vfs` + `explorasa-archive`）

### Crate 职责

| Crate | 职责 | 测试 |
|-------|------|------|
| **`explorasa-archive`** | 格式检测、magic、`ArchiveBackend`、`list`/`extract`/`create`/`append`(P1) | `cargo test -p explorasa-archive` |
| **`explorasa-vfs`** | `parse_path`、`VfsCaps`、**`list(Local\|Archive)`**、**`plan_operation`**；**无 Tauri** | `cargo test -p explorasa-vfs` |
| **`vfs_commands.rs`（V2）** | `list_vfs`：Remote 分支 + 委托 vfs；serde DTO | rust-test |
| **前端 `vfs-bridge.ts`** | `listVfs(path)`、`getCapabilities(path)` | Jest + E2E |

### `VfsPath`（Rust SSOT）

```rust
pub enum VfsPath {
    /// 本机真实目录或文件父路径
    Local(PathBuf),
    /// remote://{session_id}/absolute/remote/path
    Remote { session_id: String, remote_path: String },
    /// P0：单层归档 — display: /path/to/archive.zip/inner/dir
    Archive { archive_file: PathBuf, inner: String },
    // P2: ArchiveStack { ... }
}
```

### `VfsEntry`（列表行）

```rust
pub struct VfsEntry {
    pub name: String,
    pub is_directory: bool,
    pub size: Option<u64>,
    pub mtime: Option<i64>,
    /// 用于导航：list_vfs(child_path) 等价于进入子目录
    pub child_path: String,
    /// 归档内逻辑路径（extract 用）；Local 为 None
    pub archive_inner: Option<String>,
}
```

**导航**：`child_path` 由 Rust 生成；`fetchDirectoryForTab` 用 `entry.child_path`（V3），避免 TS 拼归档边界。

**选中路径（V3）**：`plan_operation` 的 Archive 源使用 `VfsEntry.archive_inner`（或等价 logical path），**非** display path 再 parse。

### `VfsCaps`（能力位）

| Cap | Local | Archive (inner) | Archive (file) | Remote |
|-----|-------|-----------------|----------------|--------|
| LIST | ✓ | ✓ | — (用 list 打开) | ✓ |
| READ / VIEW | ✓ | extract→temp | — | ✓ |
| WRITE / CREATE | ✓ | P1 append | compress 新建 | 协议相关 |
| DELETE | ✓ | **✗ P0** | ✓ 删实体文件 | 协议相关 |
| MKDIR | ✓ | **✗ P0** | — | 协议相关 |
| DRAG_SOURCE | ✓ | **✗ P0**（现禁用） | ✓ | 见 **RFC-022**；归档内 caps=false |
| DRAG_TARGET | ✓ | **✗ P0** | — | **RFC-022**；`filePaneDropAction` 须拒 Archive dest |
| EXTRACT_TO_LOCAL | — | ✓ | ✓ 全量 | — |

P0 归档内 **不可** F8 删除、F7 新建、拖放；须在 UI 灰掉或隐藏（capabilities 驱动，非硬编码 `isInArchive` 散落）。

### 扩展名 SSOT

权威：`crates/explorasa-archive/src/extensions.rs` → `explorasa-vfs` re-export → 可选 `build.rs` 生成 `archive-extensions.json` 供 TS。

---

## User Journeys（E2E 规格）

每条旅程：**前置 → 步骤 → 期望 → IPC/刷新**。E2E spec 须一一对应。

### J1 — 浏览归档根（双击进入）

| | |
|---|---|
| **前置** | 左窗格 `/tmp/demo.tar.bz2` 存在且合法 |
| **步骤** | 1. 列出 `/tmp` 2. 双击 `demo.tar.bz2` |
| **期望** | 路径变为 `/tmp/demo.tar.bz2`；表格显示根层条目；面包屑含归档名 |
| **IPC** | `list_vfs("/tmp/demo.tar.bz2")` 或过渡期 `list_archive("/tmp/demo.tar.bz2", "")` |
| **E2E** | `archive-virtual-path.spec.ts` → `test J1 browse archive root` |

### J2 — 浏览归档子目录

| | |
|---|---|
| **前置** | J1；归档内含 `docs/readme.txt` |
| **步骤** | 双击目录 `docs` |
| **期望** | 路径 `/tmp/demo.tar.bz2/docs`；仅显示 `docs` 下直接子项 |
| **IPC** | `list_vfs` inner=`docs` |
| **E2E** | `test J2 navigate inner dir` |

### J3 — 面包屑 / 父目录返回

| | |
|---|---|
| **步骤** | 在 J2 点击面包屑 `demo.tar.bz2` 或 Backspace 父目录 |
| **期望** | 回到 J1 列表；选中清空 |
| **E2E** | `test J3 breadcrumb parent` |

### J4 — 提取到对侧窗格（TC F5，P0 目标行为）

| | |
|---|---|
| **前置** | 左归档内选中 `readme.txt`；右窗格 `/tmp/out` 存在 |
| **步骤** | F5 或工具栏「复制到对侧」 |
| **期望** | `/tmp/out/readme.txt` 存在且内容正确；**右窗格刷新**；无 `prompt` |
| **IPC** | `plan_operation` → `ExtractArchive`（或 V2 `extract_archive` 内部同路径） |
| **E2E** | `test J4 extract to opposite pane`（Playwright mock + Rust `extract_via_plan_operation`） |

### J5 — 本地 → 打包新归档

| | |
|---|---|
| **前置** | `/tmp/src/a.txt` 选中 |
| **步骤** | 打包 → 选 `tar.xz` → 保存 `/tmp/out.pkg.tar.xz` |
| **期望** | 文件存在；J1 可打开并看到 `a.txt` |
| **IPC** | `compress_files([...], path, "tar.xz")` |
| **E2E** | `test J5 compress tar.xz round-trip UI` |

### J6 — 损坏 / 伪装文件

| | |
|---|---|
| **前置** | `fake.tar.bz2` 内容为 ZIP magic |
| **步骤** | 双击打开 |
| **期望** | 错误 toast/对话框；**不**白屏；列表保持上一级 |
| **IPC** | `list_vfs` → `FormatMismatch` |
| **E2E** | `test J6 magic mismatch error` |

### J7 — 选择性提取（部分文件）

| | |
|---|---|
| **步骤** | 多选 2 个文件 → 提取到对侧 |
| **期望** | 仅选中项落盘 |
| **IPC** | `plan_operation` → `ExtractArchive`（选择性 `inner_entries`） |

### J8 — 归档内 F5 到本地子路径（同窗格内逻辑路径）

| | |
|---|---|
| **说明** | P0 若支持「提取到当前窗格父真实路径」须单独定义；**默认 P0 仅 J4 对侧提取** |

### P1 旅程（本 RFC 记录、不阻塞 P0 批准）

| ID | 旅程 |
|----|------|
| J9 | 归档 A → 归档 B（temp + append） |
| J10 | 本地文件追加到已有 zip |
| J11 | RFC-028 目录 ↔ zip 同步根 |

---

## Operation Router（变异操作路由 — G11 SSOT）

**唯一编排入口**：`explorasa-vfs::plan_operation(sources, dest, op) -> OperationPlan`（**G11**）。

| 层 | 规则 |
|----|------|
| **V2 command** | `extract_archive` / `compress_files` / `copy_files` **必须先** `plan_operation` 再 dispatch |
| **V3 UI** | F5/F6/`useFileOps` 走 `plan_operation`（或调已包装的 command）；**禁止**直调 extract 绕过 |

**归属**：`plan_operation` 在 **`explorasa-vfs`**（`router.rs`）；`explorasa-core-ops` 仅复用 `FileOpType`。

```rust
pub enum OperationPlan {
    FileOps { op: FileOpType, sources: Vec<PathBuf>, dest: PathBuf },
    ExtractArchive { archive: PathBuf, inner_entries: Vec<String>, dest: PathBuf },
    Compress { sources: Vec<PathBuf>, dest_archive: PathBuf, format: ArchiveFormat },
    AppendArchive { /* P1 */ },
    Unsupported { reason: String },
}
```

### 路由矩阵（P0）

| 源 | 目标 | op | P0 行为 |
|----|------|-----|---------|
| Local | Local | Copy/Move | `FileOps` |
| Archive | Local | Copy (**F5**) | `ExtractArchive` |
| Archive | Local | Move (**F6**, **G12**) | `ExtractArchive`（**不**删源 `.zip` 实体） |
| Local | Archive (新建) | — | `Compress` |
| Local | Archive (已有) | — | **P1** `AppendArchive` |
| Archive | Archive | — | **P1** temp 中转 |
| Remote | * | — | 现有 remote IPC；**list** 见 **G15**；变异路由 **不在 P0 统一** |
| * | Archive inner | — | `Unsupported` |

**F5/F6 对侧**：`dest = oppositePane.activeTab.path`；Local + 源含 Archive → `ExtractArchive`。

### 撤销（RFC-013）

| 操作 | P0 撤销 |
|------|---------|
| ExtractArchive | **不**进 undo 栈（等同外部解压） |
| Compress | 不撤销 |
| P1 经 RFC-001 队列 | 跟随队列 undo 规则 |

### 进度与取消（E2E 一致）

| 操作 | P0 | P1+ |
|------|-----|-----|
| list_vfs | 同步 IPC | 同左 |
| extract / compress 小文件 | 同步 IPC + UI spinner | 可选异步 |
| 归档互拷、大提取 | — | RFC-001 队列 + 进度事件 |

---

## UI Contract（前端不变量）

### 状态

| 字段 | 类型 | 说明 |
|------|------|------|
| `Tab.path` | `string` | 显示路径；归档内包含 `.zip/inner` |
| `Tab.entries` | `FileEntry[]` | 来自 `list_vfs` 映射 |
| `Tab.selectedItems` | `string[]` | **目标**：存 **logical path** 或 `archive_inner`；**现状** 行 index — V3 迁移 |

### 导航

- 进入归档文件：`joinPath(currentPath, name)` 当 `isArchiveFile(name)` 或 capabilities 标示「可进入容器」
- 进入子目录：优先 `entry.child_path`（VfsEntry 提供）
- 父目录：对 `Archive` 剥离最后一级 inner；对 `Local` 常规 `dirname`

### 操作后刷新

| 操作 | 刷新 |
|------|------|
| Extract → 对侧 Local | **dest 窗格** `fetchDirectoryForTab(destPane)` |
| Compress | 目标目录窗格（若可见）或打开新归档路径 |
| list 失败 | **不** 改 `Tab.path`；显示错误 |

### 须移除的临时代码（V3 DoD）

- `FilePane` 归档「解压」`prompt` / `alert`
- `dragDropEnabled = !isInArchive` 硬编码 → `capabilities.drag_source` / `drag_target`
- `tabsSlice.loadEntries` 三分支 → 单 `listVfs`

---

## Error Model（用户可见）

| `ArchiveError` / `VfsError` | 用户文案方向 | UI |
|-----------------------------|--------------|-----|
| `FormatMismatch` | 扩展名与内容不符 | toast + 停留当前目录 |
| `UnsupportedFormat` | 不支持 .rar（Windows S4 降级） | toast |
| `CorruptArchive` | 归档损坏 | toast |
| `PasswordRequired` | 需要密码（P2） | 对话框 |
| `PathTraversal` | 非法路径条目 | toast + 中止提取 |
| `SymlinkRejected` | 跳过符号链接 | toast 汇总 N 条 |
| `Io(...)` | 读写失败 | toast + 详情可展开 |

错误 **必须** serde 到前端稳定 `code` 字段，E2E 断言 `data-testid="vfs-error"` + code。

---

## Goals

P0/P1/P2 范围见 **§Summary · Delivery Phases**（唯一阶段表）。本节约束：

- **P0**：V0–V3 + S3/S4 只读格式
- **P1**：归档互拷、追加（RFC-028 依赖）
- **P2**：嵌套栈、加密、分卷

---

## Non-Goals（本 RFC 不做）

- 调用系统 `7z` / `unrar` CLI 作为主要实现（优先纯 Rust crate；CLI 仅作应急文档，非 P0）。
- RAR **创建**、7Z **创建**（TC 亦多为只读浏览）。
- P0 内实现嵌套归档、加密、分卷。

---

## Architecture（实现分层）

### Crate 布局（目标）

```
crates/explorasa-archive/       # V0：格式域
  lib.rs, detect.rs, error.rs, list.rs
  backends/zip.rs | tar.rs | sevenz.rs | rar.rs

crates/explorasa-vfs/           # V1：虚拟路径 + 列表 + 路由（新 workspace member）
  lib.rs, path.rs, caps.rs, list.rs, router.rs
  local.rs                      # std::fs list
  archive.rs                    # 委托 explorasa-archive

apps/desktop/src-tauri/src/commands/
  vfs_commands.rs               # list_vfs [V2]：G15 Remote 分支
  archive_commands.rs           # V2：extract/compress 薄封装；业务 <400 行
```

**迁移规则**：

- **V0–V1**：仅 crate + `cargo test`；**禁止**改 `FilePane` / `tabsSlice`（G10）
- **V2**：`list_vfs`；`plan_operation` 接入 command；旧 list IPC 内部委托
- **V3**：前端单 IPC + router；删 `prompt` 解压
- **新格式**（含 bz2/xz、7z、rar）**只加** `explorasa-archive` backend
- V2 完成前不删旧 IPC 签名

### 类型与边界（V0 硬门禁）

| 项 | 规则 |
|----|------|
| **`ArchiveEntry`** | **唯一** serde 类型定义在 `explorasa-archive`；删除 crate 内占位 `VirtualArchiveEntry`；Tauri command 仅 re-export 或映射 |
| **Reader / Writer** | **V0** 采用 **`enum ArchiveBackend`**（不用 `Box<dyn>`）；只读变体无 `create` |
| **Backend 生命周期** | `open_backend(path)` 仅在 **单次 command 调用** 内存在；跨 IPC 调用 **不缓存** 句柄（简单正确优先） |

### 核心 API（V0 定稿）

```rust
/// 只读：list + extract
pub trait ArchiveReader {
    fn list(&self, inner_dir: &str) -> Result<Vec<ArchiveEntry>, ArchiveError>;
    fn extract(&self, dest: &Path, entries: Option<&[String]>) -> Result<(), ArchiveError>;
}

/// 可写：create（及 P1 append）
pub trait ArchiveWriter {
    fn create(&self, sources: &[PathBuf], dest: &Path) -> Result<(), ArchiveError>;
}

pub enum ArchiveBackend {
    Zip(/* ... */),
    TarGz(/* ... */),
    // SevenZReadOnly / RarReadOnly：仅实现 ArchiveReader
}
```

`detect_format(path)` + `open_backend(path) -> ArchiveBackend`。

### 扩展名 SSOT

| 层级 | 规则 |
|------|------|
| **权威列表** | `crates/explorasa-archive/src/extensions.rs` 导出 `SUPPORTED_ARCHIVE_EXTENSIONS` |
| **前端** | `archive-bridge.ts` hand-sync 或生成；**V2** 两端列表一致单测 |
| **可选后续** | `build.rs` 生成 `archive-extensions.json` 供 TS import |

### 格式检测（扩展名 + magic）

1. **先扩展名**（长后缀优先：`.tar.gz` > `.tar.bz2` > `.tar.xz` > `.tar` > `.zip` > `.7z` > `.rar`）。
2. **再读文件头 magic**（打开失败则报错，不误判）：

| 格式 | Magic / 规则 |
|------|----------------|
| ZIP | `PK\x03\x04` 或 `PK\x05\x06`（空 zip） |
| GZIP 包裹 TAR | `\x1f\x8b`（`.tar.gz` / `.tgz`） |
| BZIP2 包裹 TAR | `BZh`（`.tar.bz2`） |
| XZ 包裹 TAR | `\xfd7zXZ\x00`（`.tar.xz`） |
| **plain TAR** | **无可靠 magic**；`.tar` 仅扩展名 + 打开后 `tar` 解析；表驱动测须覆盖 |
| 7Z | `7z\xbc\xaf\x27\x1c` |
| RAR | `Rar!\x1a\x07` 或 `Rar!\x1a\x07\x01\x00` |

3. **扩展名与 magic 不一致** → 返回明确错误（`ArchiveError::FormatMismatch`），不静默降级。

### 虚拟路径

**P0（单层归档）** — 保持现有约定：路径中 **第一个** 支持的归档扩展名之后为 inner 路径。

```
/home/u/docs/archive.zip/folder/file.txt
  → archivePath=/home/u/docs/archive.zip, innerDir=folder/file.txt
```

**P2（嵌套）** — 引入 **路径栈**，不再用单次 `indexOf`：

```
/home/u/a.zip/b.zip/c.txt
  → stack=[{path:a.zip, inner:b.zip}, {path:嵌套句柄, inner:c.txt}]
```

P0 RFC **不实现** 嵌套；`parseVirtualPath` 文档注明 P2 行为，避免误用 `indexOf` 补丁。

### 归档内文件操作（P0 vs P1）

| 操作 | 阶段 | 行为 |
|------|------|------|
| 选中 → 提取到**普通目录**（对侧窗格） | **P0** | `extract_archive` + 现有刷新（等同解压到目标路径） |
| 选中 → **F5/F6 到另一归档** | **P1** | temp 中转 + `copy_files` 队列 + 追加/重打包 |
| 归档内 **F5/F6 到同窗格普通路径** | **P0** | 已有 `extract` + `doCopy`/`doMove` 路径（若已通则回归即可） |

### UI 触点

| 功能 | 入口 |
|------|------|
| 打包格式选择 | `CompressDialog` → `compress_files`；**V0** backend 含 bz2/xz；**V3** E2E J5 |
| 虚拟目录进入 | 双击归档文件 / 键盘 Enter（`isArchiveFile`） |
| 提取 | 对侧窗格 F5 或归档内选中 + 复制到普通路径 |

### 安全

| 风险 | 策略 | 批准门禁 |
|------|------|----------|
| Zip slip (`../`) | 解压前规范化路径，拒绝逃出 `dest` | **G1 · V0** + 单测 |
| 绝对路径条目 | 拒绝 | 与 G1 同测 |
| 符号链接 | P0 拒绝 symlink 条目 | **G2 · V0** + 单测 |
| 恶意超大包 | 列表可配置上限（默认无硬限 P0；文档化「>N GB 可能卡顿」）；解压前必须 `create_dir_all` 父目录 | 文档即可 |

### 性能

| 场景 | P0 策略 |
|------|---------|
| ZIP 创建 | **V2** 流式 `io::copy`（V0 可先保留 read_to_end 但须文档化） |
| 大归档列表 | 后端允许全表扫描；UI 层已有分页可后续接；不在 P0 做索引缓存 |
| 7Z / RAR | 只读列表；选型时评估全量目录加载内存 |

### 进度与取消

| 阶段 | 策略 |
|------|------|
| **P0（S1–S4）** | `list_archive` / `extract_archive` / `compress_files` **同步阻塞** IPC；与 RFC-006 一致。**不**新增进度事件 |
| **P1 起** | 归档互拷走 RFC-001 `copy_files` 队列 → 自动获得进度条与取消 |
| **P2 可选** | 大包解压专用 progress channel（单独 RFC 或 RFC-019 修订） |

---

## 后端选型

| 格式 | Crate（首选） | 备注 |
|------|---------------|------|
| TAR.BZ2 | `bzip2` + `tar` | 与 `flate2` 对称 |
| TAR.XZ | `xz2` + `tar` | |
| 7Z | **S3 开工前 spike**（≤2 天）：在 `sevenz-rust` vs `sevenz-rust2` 中选 **一个**；结论记入 `TASK_TRACKING` § RFC-019 | 只读；选型 PR 须附最小 fixture 单测 |
| RAR | **`rars`**（纯 Rust；S4 选用） | **独立 S4**；MIT OR Apache-2.0；PR 须含 **LICENSE 小节** |

**RAR 许可证（S4 门禁）**：

- 维护者在 TASK_TRACKING 记录选用 crate 及其 license（BSD / LGPL / 不可再分发等）。
- 若 Windows CI 无法链接，允许 **S4 标为「Linux/macOS only」** 并在 UI 对 Windows 显示「格式不支持」，**不阻塞 V0–V3 / S3**。

---

## 交付切片与验收（DoD）

> 阶段总表见 **§Delivery Phases**。下列为各阶段检查项。

### V0 — `explorasa-archive`

- ✅ `ArchiveError`、**唯一** `ArchiveEntry`、`enum ArchiveBackend`、`ArchiveReader`/`ArchiveWriter`
- ✅ 删除占位 `VirtualArchiveEntry`
- ✅ zip + tar/tgz + **tar.bz2 + tar.xz** backend
- ✅ **G1 G2 G3** 单测（表驱动 detect、round-trip、zip slip、symlink）
- ✅ **J0**：`cargo test -p explorasa-archive`（18 passed，2026-07-26）

### V1 — `explorasa-vfs`

- ✅ `parse_path`（含 `Remote` 识别）、`capabilities`
- ✅ **`list()` 仅 `Local` + `Archive`**（G15；纯 Rust）
- ✅ **`plan_operation` + G14** 表驱动 router 测（11 passed，2026-07-26）
- ✅ `cargo test -p explorasa-vfs`

### V2 — IPC

- ✅ **`list_vfs`**：`Remote` → `list_remote`；否则 `explorasa_vfs::list`（**G15**）
- ✅ `extract`/`compress` **经 `plan_operation` 再 dispatch**（G11）
- ✅ `list_dir` / `list_archive` 内部委托 `list_vfs`
- ✅ `plan_vfs_operation` IPC；`vfs-bridge.ts` + Jest
- ✅ `archive_commands` 薄封装（139 行）；zip 写入改 `io::copy`（2026-07-31）

### V3 — UI

- ✅ `tabsSlice` 单 `listVfs`；`useFileOps` / F5/F6 走 router
- ✅ 删 `FilePane` `prompt`/`alert` 解压
- ✅ E2E J1–J3、J6（Playwright mock）
- ✅ E2E J4/J7（Playwright mock + invoke 断言；2026-07-31）
- ✅ Rust `extract_selective_via_plan_operation`（J7 等价）
- ⬜ J5 打包 tar.xz UI E2E（可选）
- ⬜ Tauri WebView 真壳 extract（RFC-023 P1 开放项）

### S3 — 7Z 只读

**前置**

- ✅ `TASK_TRACKING` § RFC-019 **sevenz spike**：选用 **`sevenz-rust2` v0.19.4**（Apache-2.0；纯 Rust；`util` feature）

- ✅ `SevenZReadOnly` backend：`list_7z` + `extract_7z`（选择性）
- ✅ 虚拟路径浏览联调（`parse_path` + `.7z` + E2E mock）
- ✅ 测试内 `compress_to_path` 造 fixture（无提交二进制）
- ✅ `PasswordRequired` 错误类型（加密包 P2 文案）

**DoD**：`.7z` 当虚拟文件夹打开；选中文件提取到对侧窗格（经既有 `plan_operation` / F5）。**只读**：不可创建、不可追加到已有 `.7z`（P1 append 仅 zip/tar 可写格式）。

---

### S4 — RAR 只读（独立线）

- ✅ License 评审记录于 TASK_TRACKING（**`rars` 0.4.7 · MIT OR Apache-2.0**）
- ✅ `RarBackend`：`list_rar` + `extract_rar`（选择性）
- ✅ 虚拟路径浏览联调（`parse_path` + `.rar` + E2E mock）
- ✅ 移除 `test_detect_format_unsupported(.rar)`，改为 `test_detect_format_rar`
- ✅ 只读：不可创建、不可追加到已有 `.rar`

**DoD**：与 S3 相同。**纯 Rust**；测试内 `write_stored_archive` 造 fixture（无提交二进制）。

---

### P1 — 互拷与追加

- ⬜ 归档内选中 → 复制到另一归档：**解压到 temp → `copy_files` → 追加/重打包**
- ⬜ `append_to_zip` / `append_to_tar` API
- ⬜ 集成测试：追加后 `list_archive` 条目数增加

**追加冲突策略（与 RFC-001 对齐）**

- 目标归档内 **已存在同名条目** → **autorename**（`name (2).ext` 递增），与 F5 复制冲突行为一致；**不**静默覆盖。
- 集成测试覆盖：追加 `foo.txt` 两次 → 列表含 `foo.txt` 与 `foo (2).txt`（或等价 autorename 结果）。

**DoD**：RFC-028 可开工。

---

## Tauri 命令

| 命令 | 阶段 | 说明 |
|------|------|------|
| `list_vfs(path)` | **V2** | **G15**：`Remote` → `list_remote`；否则 `explorasa_vfs::list` → `VfsEntryDto[]` |
| `list_archive(archive_path, inner_dir)` | 过渡 | V2 内部 `list_vfs`；V3 后 deprecate |
| `list_dir(path)` | 过渡 | V2 内部 `list_vfs`；V3 后 deprecate |
| `extract_archive(...)` | V2 | 内部 **`plan_operation` → ExtractArchive**（G11） |
| `compress_files(...)` | V2 | 内部 **`plan_operation` → Compress** |
| `plan_operation(sources, dest, op)` | **V2** | 返回 `OperationPlan` JSON；V3 前端亦可直调 |

---

## 测试策略（Kent）

1. **表驱动** `detect_format`（**V0**）。
2. **Round-trip** create → list → extract（**V0**）。
3. **Fixture 优先**：CI 禁止系统 CLI。
4. **安全回归**：zip slip、symlink（**V0 · G1 G2**）。
5. **Router 表驱动**（**V1 · G14**）。
6. **每阶段独立 PR**；顺序 V0→V1→V2→V3→S3→S4。

---

## Test Plan（单元 / 集成 / E2E）

### J0 — Crate CI（无 UI）

| | |
|---|---|
| **命令** | `cargo test -p explorasa-archive`；`cargo test -p explorasa-vfs` |
| **CI** | 根 workflow / desktop rust job **须**包含上述 crate 测试（V0/V1 merge 门禁） |

### G14 — `plan_operation` 表驱动用例（V1）

| # | 源 | 目标 | op | 期望 `OperationPlan` |
|---|-----|------|-----|----------------------|
| 1 | Local | Local | Copy | `FileOps` |
| 2 | Local | Local | Move | `FileOps` |
| 3 | Archive | Local | Copy | `ExtractArchive` |
| 4 | Archive | Local | Move | `ExtractArchive`（G12） |
| 5 | Local | Archive(新建) | — | `Compress` |
| 6 | Local | Archive(已有) | Copy | `Unsupported` 或 P1 `AppendArchive` |
| 7 | Archive | Archive | Copy | `Unsupported`（P1） |
| 8 | Archive | Archive inner | Copy | `Unsupported` |
| 9 | * | Archive inner | * | `Unsupported` |
| 10 | Remote | Local | Copy | `Unsupported`（P0）或现有 remote（不经过 router） |

### 单元测试

| 层 | 路径 | 命令 | 覆盖 |
|----|------|------|------|
| **Rust V0** | `crates/explorasa-archive/` | `cargo test -p explorasa-archive` | detect、backends、G1–G3 |
| **Rust V1** | `crates/explorasa-vfs/src/router.rs` 等 | `cargo test -p explorasa-vfs` | parse、list、caps、**G14** |
| **Rust V2** | `src/commands/vfs_commands.rs` | `pnpm --filter @explorasa/desktop run agent:debug rust-test` | IPC、`plan_operation` 链 |
| **Jest** | `src/app/__tests__/archive-bridge.test.ts` | `pnpm --filter @explorasa/desktop test --testPathPattern=archive` | 扩展名、路径（V2 后与 Rust 一致测） |
| **Jest** | `src/app/__tests__/vfs-bridge.test.ts` | 同上（**V2 新建**） | `listVfs` mock 契约 |

**资产**：**V0** `tempfile` + 纯 Rust 造包；S3+ 可选 `test-fixtures/*.7z`。

### 集成测试

| 场景 | 状态 | 说明 |
|------|------|------|
| `list_vfs` + `tabsSlice` | V2 | 真 Redux 或 E2E |
| **J-R1** `remote://` 经 `list_vfs` | V2 | 不回归现有 remote 列表 |
| 压缩对话框 → `compress_files` | V2/V3 | E2E J5 |

### E2E（`apps/desktop/e2e/archive-virtual-path.spec.ts`）

| ID | 场景 | 断言要点 | 壳 |
|----|------|----------|-----|
| J1 | 双击 `.tar.bz2` 进根 | URL/path 含归档名；表格有行 | Playwright fixture / Tauri |
| J2 | 进子目录 | inner 列表正确 | 同左 |
| J3 | 面包屑返回 | path 回退；selection 空 | 同左 |
| J4 | F5 提取到对侧 | 对侧文件存在；无 dialog | **Tauri 真壳** |
| J5 | 打包 tar.xz | 可 J1 打开 | 同左 |
| J6 | magic 不符 | `vfs-error` + 不崩溃 | 同左 |
| J7 | 多选提取 | 仅选中项 | Tauri |

**门禁**：V3 merge 须 **J1–J3 + J6** 绿；J4/J7 可标 `e2e:tauri` 慢测但须在 RC 前绿。

P0 **批准**不阻塞 E2E 文件存在；**V3 merge 阻塞** J1–J3。

### 运行全集（RFC-019 相关）

```bash
# J0 / V0
cargo test -p explorasa-archive

# V1
cargo test -p explorasa-vfs

# V2+ IPC
pnpm --filter @explorasa/desktop run agent:debug rust-test

# Jest
pnpm --filter @explorasa/desktop test --testPathPattern=archive
```

**Approved · V0 起**：工作区 S1 monolith 原型仅作参考，**不得**作为 V0 merge 依据；以 crate-first 为准。

---

## 风险

| 风险 | 缓解 |
|------|------|
| Monolith 膨胀 | V0–V1 不进 monolith；**V2** 业务逻辑 <400 行 |
| 实现抢跑 | G10 + 未 Approved 禁止 merge |
| Router 绕过 | G11 command 层强制 `plan_operation` |
| RAR 许可证 / CI | S4 独立；可平台降级 |
| sevenz 算法不全 | fixture 覆盖常见 LZMA2；不支持的算法明确报错 |
| 双端扩展名漂移 | V2 SSOT + 一致性测试 |
| 大文件 OOM | V2 流式 ZIP；文档化限制 |

---

## Implementation Checklist（总览）

> **Approved · V0** — 下列为交付检查项；工作区 S1 原型 **≠** 已交付。

- ✅ **批准** G1–**G15**（§Review Round 5–6；**2026-07-26**）
- ✅ **V0** `explorasa-archive` ← **完成 2026-07-26**
- ✅ **V1** `explorasa-vfs` ← **完成 2026-07-26**
- ✅ **V2** IPC + G11 ← **完成 2026-07-27**
- ✅ **V3** UI + E2E ← **交付完成 2026-07-31**
- ✅ **S3** 7Z 只读 ← **完成 2026-07-31**
- ✅ **S4** RAR 只读 ← **完成 2026-07-31**
- ⬜ **P1** 互拷 + 追加
- ⬜ **P2** 嵌套 / 加密 / 分卷

---

## Dependencies

- RFC-006（现有 ZIP/TAR 行为基准）
- RFC-015（workspace；**V1 新增 `explorasa-vfs`**）
- RFC-001（P1 队列与进度）
- RFC-013（撤销：Extract 不进 undo 栈）
- RFC-022（拖放 caps 与 Archive 边界）
- RFC-028（依赖 **P1**）

---

## References

- 结案基线：`.spec/rfc/completed/006-archive-handling.md`（原始格式矩阵与 crate 草案）
- 实现：`apps/desktop/src-tauri/src/commands/archive_commands.rs`
- 前端：`apps/desktop/src/api/archive-bridge.ts`
