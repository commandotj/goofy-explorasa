# RFC-010: Directory Synchronization & File Comparison

**Status:** Implemented

| 字段       | 值                                          |
| ---------- | ------------------------------------------- |
| **编号**   | RFC-010                                     |
| **标题**   | Directory Synchronization & File Comparison |
| **作者**   | Explorasa Core Team                          |
| **创建日期** | 2026-03-15                                |
| **最后更新** | 2026-03-15                                |

---

## 结案与归档（2026-03-28）

根目录 [`ROADMAP.md`](../../ROADMAP.md) Phase 4 本 RFC 为 ✅。

| 交付项 | 代码证据 |
|--------|----------|
| `compare_directories` / `sync_directories` / `compare_files` | `apps/desktop/src-tauri/src/lib.rs`；`apps/desktop/src-tauri/src/commands/sync_commands.rs` |
| 前端 | `apps/desktop/src/app/syncSlice.ts`；`App.tsx` 中目录对比/同步 UI |

---

## Summary

实现目录同步与文件内容对比工具。目录同步功能可对比左右面板目录的差异（新增、修改、缺失、相同），并支持选择性同步操作；文件对比功能提供逐行 diff 视图，高亮显示差异内容。这两个功能是 Total Commander 在高级文件管理领域的核心竞争力，尤其受到开发者、系统管理员和备份管理人员的青睐。

---

## Context / Problem

### 现状与痛点

目录同步和文件对比是 Total Commander 的 Phase 4 高级功能。在缺乏这些功能时，用户不得不依赖外部工具：

- **目录对比**：使用 `diff -r`（命令行不直观）、Beyond Compare（付费软件）、Meld（Linux 专属）
- **文件同步**：使用 `rsync`（命令行，学习曲线高）、FreeFileSync（独立软件）
- **文件对比**：使用 VS Code diff、vimdiff 等代码编辑器的 diff 功能

这些外部工具的共同问题是脱离了文件管理器的上下文——用户需要在不同应用间切换，且无法利用 Explorasa 已有的双窗格布局天然优势。

### 核心使用场景

1. **备份验证**：对比工作目录与备份目录，确认备份完整性
2. **项目部署**：对比本地构建产物与服务器目录，选择性上传变更文件
3. **版本对比**：对比两个版本的文件夹，查看哪些文件发生了变化
4. **合并目录**：从多个来源合并文件到统一目录，避免覆盖较新文件
5. **配置对比**：逐行对比两个配置文件的差异

### 为什么适合内置

Explorasa 的双窗格设计与目录同步功能有天然的架构亲和力——左右面板恰好对应同步的两端。无需额外的路径选择 UI，用户只需打开两个目录就能立即开始对比。

---

## Goals

### 目录对比与同步

1. **目录对比**：对比左右面板目录中的文件，按状态分类标记
   - 🟢 `equal` — 文件内容/元数据完全一致
   - 🔵 `newer_left` — 左侧文件较新
   - 🟠 `newer_right` — 右侧文件较新
   - ⬅️ `left_only` — 文件仅存在于左侧
   - ➡️ `right_only` — 文件仅存在于右侧
2. **递归对比**：支持深入子目录进行递归比较
3. **同步操作**：选择文件后执行同步——将较新文件复制到另一侧，或删除多余文件
4. **同步方向**：每个文件可独立设置同步方向（左→右、右→左、跳过、删除）
5. **对比依据**：支持按内容（字节级）、日期、大小、或内容+日期 组合对比
6. **忽略选项**：可忽略大小写、空白字符、行尾符差异
7. **筛选显示**：按状态筛选显示（仅显示不同的、仅显示左侧独有的等）
8. **同步配置文件**：保存常用同步设置为配置文件，重复使用

### 文件内容对比

9. **逐行对比**：并排显示两个文件内容，差异行高亮
10. **差异导航**：上一个/下一个差异块跳转
11. **支持大文件**：虚拟滚动处理大文件，避免一次性加载全部内容
12. **编码检测**：自动检测文件编码，正确显示非 UTF-8 内容

---

## Proposed Solution

### Rust 后端

#### 目录对比模块

```rust
// src-tauri/src/commands/sync_commands.rs

/// 对比两个目录，返回所有文件的对比结果
#[tauri::command]
async fn compare_directories(params: CompareParams) -> Result<CompareResult, String>;

/// 执行选定的同步操作
#[tauri::command]
async fn sync_files(operations: Vec<SyncOperation>) -> Result<SyncResult, String>;

/// 保存/加载同步配置文件
#[tauri::command]
async fn save_sync_profile(profile: SyncProfile) -> Result<(), String>;

#[tauri::command]
async fn load_sync_profiles() -> Result<Vec<SyncProfile>, String>;
```

#### 文件对比模块

```rust
// src-tauri/src/commands/diff_commands.rs

/// 对比两个文件内容，返回 diff hunks
#[tauri::command]
async fn compare_files(left: String, right: String, options: DiffOptions) -> Result<FileDiff, String>;
```

### 核心数据结构

```rust
struct CompareParams {
    left_dir: String,
    right_dir: String,
    recursive: bool,
    compare_by: CompareMethod,
    ignore_case: bool,
    ignore_whitespace: bool,
    ignore_line_endings: bool,
    file_filter: Option<String>,   // glob 过滤器，如 "*.rs"
}

enum CompareMethod {
    Content,         // 字节级内容比较
    DateOnly,        // 仅比较修改日期
    SizeOnly,        // 仅比较文件大小
    ContentAndDate,  // 内容 + 日期组合
}

struct CompareResult {
    entries: Vec<CompareEntry>,
    stats: CompareStats,
}

struct CompareEntry {
    relative_path: String,
    status: CompareStatus,
    left_meta: Option<FileMeta>,   // 左侧文件元数据（不存在时为 None）
    right_meta: Option<FileMeta>,  // 右侧文件元数据
}

enum CompareStatus {
    Equal,
    NewerLeft,
    NewerRight,
    LeftOnly,
    RightOnly,
    DifferentContent,  // 内容不同但日期相同
}

struct FileMeta {
    size: u64,
    modified: u64,     // Unix 时间戳
    permissions: u32,
}

struct CompareStats {
    total: usize,
    equal: usize,
    different: usize,
    left_only: usize,
    right_only: usize,
}

struct SyncOperation {
    relative_path: String,
    direction: SyncDirection,
}

enum SyncDirection {
    LeftToRight,
    RightToLeft,
    Skip,
    DeleteLeft,
    DeleteRight,
}

struct SyncProfile {
    id: String,
    name: String,
    compare_method: CompareMethod,
    ignore_case: bool,
    ignore_whitespace: bool,
    file_filter: Option<String>,
    auto_direction: AutoSyncRule, // 自动确定同步方向的规则
}

enum AutoSyncRule {
    NewerWins,          // 较新文件覆盖较旧文件
    LeftToRightMirror,  // 左侧为主，右侧镜像
    RightToLeftMirror,  // 右侧为主，左侧镜像
    Manual,             // 不自动决定，全部手动
}
```

### 文件对比数据结构

```rust
struct DiffOptions {
    ignore_case: bool,
    ignore_whitespace: bool,
    ignore_line_endings: bool,
    context_lines: usize,   // diff 上下文行数，默认 3
}

struct FileDiff {
    left_path: String,
    right_path: String,
    hunks: Vec<DiffHunk>,
    stats: DiffStats,
}

struct DiffHunk {
    left_start: usize,      // 左侧起始行号
    left_count: usize,      // 左侧行数
    right_start: usize,     // 右侧起始行号
    right_count: usize,     // 右侧行数
    changes: Vec<DiffChange>,
}

enum DiffChange {
    Equal(String),           // 两侧相同的行
    Added(String),           // 仅右侧有（新增）
    Removed(String),         // 仅左侧有（删除）
    Modified(String, String),// 两侧不同（修改）
}

struct DiffStats {
    additions: usize,
    deletions: usize,
    modifications: usize,
}
```

### 前端组件

| 组件                        | 职责                                                     | 位置              |
| --------------------------- | -------------------------------------------------------- | ----------------- |
| `DirectorySyncDialog.tsx`   | 目录同步主对话框，包含对比结果表格和操作按钮                | `packages/ui`     |
| `CompareResultTable.tsx`    | 对比结果表格，显示文件状态、大小、日期，支持排序和筛选      | `packages/ui`     |
| `SyncDirectionPicker.tsx`   | 每行的同步方向选择器（箭头按钮）                           | `packages/ui`     |
| `CompareFilterBar.tsx`      | 状态筛选工具栏（仅显示差异/相同/左侧独有/右侧独有）        | `packages/ui`     |
| `SyncProfileManager.tsx`    | 同步配置文件管理                                          | `packages/ui`     |
| `FileDiffViewer.tsx`        | 文件内容并排对比视图，差异高亮                             | `packages/ui`     |
| `DiffNavigationBar.tsx`     | diff 差异块导航栏（上一个/下一个差异）                     | `packages/ui`     |

### Redux State

```typescript
// packages/ui/src/store/syncSlice.ts

interface SyncState {
  isComparing: boolean;
  compareResult: CompareResult | null;
  selectedEntries: string[];       // 选中的文件路径列表
  syncDirections: Record<string, SyncDirection>;
  statusFilter: CompareStatus[];   // 当前筛选条件
  isSyncing: boolean;
  syncProgress: { done: number; total: number };
  profiles: SyncProfile[];
  activeProfileId: string | null;
}

// packages/ui/src/store/diffSlice.ts

interface DiffState {
  isOpen: boolean;
  leftPath: string;
  rightPath: string;
  diff: FileDiff | null;
  currentHunkIndex: number;
  isLoading: boolean;
}
```

---

## Implementation Details

### 阶段划分

**阶段 A — 目录对比（MVP）**

1. 实现 Rust 端 `compare_directories` 命令，支持非递归对比和按日期/大小对比
2. 创建 `DirectorySyncDialog.tsx` 基础 UI 和 `CompareResultTable.tsx`
3. 实现状态筛选功能
4. 对比结果颜色编码

**阶段 B — 同步执行**

5. 实现 `SyncDirectionPicker.tsx`，支持逐文件设置同步方向
6. 实现 Rust 端 `sync_files` 命令
7. 同步进度条和取消能力
8. 实现递归子目录对比

**阶段 C — 文件内容对比**

9. 实现 Rust 端 `compare_files` 命令，使用 Myers diff 算法
10. 创建 `FileDiffViewer.tsx` 并排视图
11. 差异导航和高亮
12. 虚拟滚动支持大文件

**阶段 D — 高级功能**

13. 字节级内容对比（`CompareMethod::Content`）
14. 忽略选项（大小写、空白、行尾符）
15. 同步配置文件保存与加载
16. 自动同步方向规则

### 文件结构

```
apps/desktop/src-tauri/src/
  ├── commands/
  │   ├── sync_commands.rs       # 目录同步 Tauri 命令
  │   └── diff_commands.rs       # 文件对比 Tauri 命令
  ├── sync/
  │   ├── mod.rs
  │   ├── comparator.rs          # 目录对比核心引擎
  │   ├── synchronizer.rs        # 同步执行引擎
  │   └── profile.rs             # 同步配置文件管理
  └── diff/
      ├── mod.rs
      ├── myers.rs               # Myers diff 算法实现
      └── line_processor.rs      # 行处理（忽略空白/大小写等）

packages/ui/src/
  ├── components/sync/
  │   ├── DirectorySyncDialog.tsx
  │   ├── CompareResultTable.tsx
  │   ├── SyncDirectionPicker.tsx
  │   ├── CompareFilterBar.tsx
  │   └── SyncProfileManager.tsx
  ├── components/diff/
  │   ├── FileDiffViewer.tsx
  │   └── DiffNavigationBar.tsx
  └── store/
      ├── syncSlice.ts
      └── diffSlice.ts
```

### 目录对比算法

对比引擎使用并行遍历策略以获得最佳性能：

```
1. 并行读取左右目录文件列表（Rust tokio::spawn）
2. 将两侧文件按相对路径排序
3. 双指针合并：
   - 两侧都有 → 按 CompareMethod 比较
   - 仅左侧有 → LeftOnly
   - 仅右侧有 → RightOnly
4. 如果 recursive=true，对子目录递归执行上述步骤
5. 汇总统计信息
```

对于内容比较，使用分块哈希（SHA-256）避免将整个文件读入内存：

```
1. 比较文件大小，不同则直接标记为 DifferentContent
2. 大小相同 → 分块读取（64KB/块），逐块计算 SHA-256
3. 任意块哈希不同 → DifferentContent
4. 所有块相同 → Equal
```

### 性能优化策略

- **并行 I/O**：使用 `rayon` 并行遍历和对比多个文件
- **短路比较**：先比大小，再比日期，最后比内容——尽早确定差异
- **增量报告**：通过 Tauri 事件流（`app.emit`）实时向前端报告对比进度
- **虚拟滚动**：`FileDiffViewer` 使用虚拟列表渲染，支持百万行级 diff

---

## Alternatives Considered

1. **集成已有 diff 库而非自研**：Rust 生态中有 `similar` 和 `diffy` 等 diff 库。`similar` crate 质量较高且提供 Myers 算法实现，可作为 `compare_files` 的底层引擎。对于目录对比的并行遍历逻辑仍需自研，因为没有完全适配 Tauri IPC 模式的现成方案。**决定**：文件 diff 使用 `similar` crate，目录对比自研。

2. **使用 Web Worker 在前端执行对比**：WASM 环境下的文件系统访问受限，且大文件对比的内存开销在浏览器进程中不可控。Rust 后端方案可充分利用系统级并行 I/O 和内存映射（mmap），性能优势显著。

3. **不实现文件内容对比，仅做目录级对比**：目录对比告诉用户"哪些文件不同"，但用户接下来的自然反应是"具体哪里不同"。缺少文件级 diff 会迫使用户切换到外部工具，破坏工作流连续性。

4. **使用 Monaco Editor 的 diff 功能替代自研 diff 视图**：Monaco Editor 体积庞大（约 4MB gzipped），引入它仅为了 diff 视图不经济。自研轻量 diff 视图可控制在 < 50KB，且更好地融入 Explorasa 的设计语言。

---

## Risks and Concerns

| 风险                              | 影响   | 缓解措施                                              |
| --------------------------------- | ------ | ----------------------------------------------------- |
| 大目录对比耗时长（数万文件）        | 高     | 并行 I/O + 增量报告 + 进度条 + 取消能力                |
| 内容比较消耗大量磁盘 I/O           | 高     | 分块哈希避免全量读入，优先使用大小/日期短路判断          |
| 同步操作的数据安全风险              | 极高   | 同步前强制预览确认，关键操作（删除）二次确认，支持操作日志 |
| 跨平台文件系统差异                 | 中     | macOS 默认不区分大小写、Windows 路径分隔符——Rust 端统一抽象 |
| 符号链接和硬链接的处理              | 中     | 默认跟随符号链接，提供"不跟随"选项；硬链接视为普通文件    |
| 二进制文件的 diff 展示              | 低     | 检测到二进制文件时显示"二进制文件不同"提示，不尝试行级 diff |
| 文件权限问题导致对比/同步失败       | 中     | 捕获权限错误，在结果表格中标记为"无法访问"并继续处理其他文件 |

---

## Testing Strategy

### 单元测试

- **目录对比引擎**：创建临时目录结构进行对比测试——相同文件、不同文件、单侧文件、嵌套子目录、空目录、符号链接
- **内容比较**：分块哈希的正确性，大文件（> 1GB 模拟）的内存占用不超过阈值
- **文件 diff**：Myers 算法正确性——添加行、删除行、修改行、空文件、单行文件、完全相同文件、完全不同文件
- **同步执行器**：文件复制正确性、删除操作、权限保留、时间戳保留
- **行处理器**：忽略大小写、忽略空白、忽略行尾符的正确性

### 组件测试

- `CompareResultTable`：验证颜色编码正确性、排序功能、筛选功能
- `SyncDirectionPicker`：方向切换交互、批量设置方向
- `FileDiffViewer`：diff hunk 渲染正确性、差异导航跳转、虚拟滚动在大量行时的流畅性
- `CompareFilterBar`：各筛选按钮的状态切换和列表过滤

### 集成测试

- Playwright E2E：打开两个目录 → 触发对比 → 验证结果 → 设置同步方向 → 执行同步 → 验证文件系统结果
- 文件对比流程：在对比结果中双击文件 → 打开 diff 视图 → 验证差异显示 → 导航测试
- 同步配置文件：保存 → 加载 → 验证参数一致性

### 性能测试

- 1,000 / 10,000 / 100,000 文件的目录对比耗时基准
- 100MB / 1GB 文件的内容比较内存占用和耗时
- diff 视图渲染 10,000 行 / 100,000 行文件的帧率

### 边界场景

- 对比过程中文件被外部修改或删除
- 同步操作中磁盘空间不足
- 文件名包含特殊字符（Unicode、空格、点号开头）
- 空目录与非空目录的对比
- 同一目录与自身对比

---

## Dependencies

- **RFC-001 (Core File Operations)**：同步操作依赖核心文件复制、移动、删除基础设施
- **similar crate**（Rust）：`^2.x`，文件 diff 的底层 Myers 算法实现
- **rayon crate**（Rust）：`^1.x`，并行文件遍历和对比
- **sha2 crate**（Rust）：`^0.10`，分块内容哈希
- **tokio**（Rust）：异步 I/O 和事件流
- **Radix UI Dialog**：对话框基础组件
- **TanStack Table**：对比结果表格渲染
- **@tanstack/react-virtual**：`^3.x`，diff 视图虚拟滚动
