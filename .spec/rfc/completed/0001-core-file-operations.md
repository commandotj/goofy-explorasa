# RFC-001: Core File Operations

**Status:** Implemented

| 字段       | 值                          |
| ---------- | --------------------------- |
| **编号**   | RFC-001                     |
| **标题**   | Core File Operations        |
| **阶段**   | Phase 1 — Foundation        |
| **作者**   | Explorasa Core Team          |
| **创建日期** | 2026-03-15                |
| **最后更新** | 2026-03-28                |
| **依赖**   | 无                          |

---

## 结案与实现对照（2026-03-28）

根目录 [`ROADMAP.md`](../../ROADMAP.md) Phase 1 为 ✅。本节按 **RFC 正文语句** 对照当前仓库；**✅** 已实现，**⚠️** 部分一致，**❌** 未实现或与文不符。证据路径便于代码审查。

### Summary / Goals（P0）

| RFC 陈述 | 结论 | 证据或说明 |
|----------|------|------------|
| F5 复制到对窗 | ✅ | `useKeyboardNav.ts`（`F5` → `onCopy`）；`useFileOps.ts` `doCopy` |
| F6 移动 | ✅ | `F6`（非 Shift）→ `onMove` |
| F7 新建文件夹 | ✅ | `F7` → `onCreateDir`；`FilePane` 对话框 |
| F8 / Del 删除；回收站或永久删除 | ✅ | `F8`/`Delete`：`onDelete(!shiftKey)` → `useTrash`；**Shift+Del** 永久删除与 RFC「Shift+Del」一致 |
| Shift+F6 就地重命名 | ⚠️ | 行为有，按键为 **Shift+F6** 在文中一致，但代码绑定为 **`F6` + `shiftKey`**（即 Shift+F6）；见 `useKeyboardNav.ts` |
| 进度对话框：当前文件、**双进度条**（当前文件+整体）、速度、ETA、取消 | ✅ | `ProgressDialog.tsx`：文件数进度条 + 字节进度条（删除时无字节条）；速度/ETA/取消均有 |
| 冲突：覆盖 / 跳过 / 自动重命名 | ✅ | `ConflictDialog.tsx`；`resolve_conflict` / `file_ops.rs` `auto_rename`（`file (1).txt` 形式，见单测） |
| 冲突「全部应用」 | ⚠️ | 有 **全部覆盖**、**全部跳过**；**无「全部自动重命名」**按钮 |
| 递归复制/移动/删除 | ✅ | `copy_dir_recursive` 等（`file_ops.rs`） |

### Goals（P1）

| RFC 陈述 | 结论 | 证据或说明 |
|----------|------|------------|
| 操作队列 + 可查看状态 | ✅ | `fileOpsSlice.pendingQueue`；`TransferQueuePanel.tsx`（RFC-013 命名，非 `OperationQueue.tsx`） |
| 取消进行中操作 | ✅ | `cancel_op` + `CancelRegistry`（`watch` 通道，非正文 `CancellationToken` 字面）；`ProgressDialog` 取消 |
| 完成后刷新目标（源）列表 | ✅ | `App.tsx`：`activeOperations` 清空时 `refreshBothPanes()` |

### Goals（P2）

| RFC 陈述 | 结论 | 证据或说明 |
|----------|------|------------|
| 撤销（Ctrl+Z） | ✅ | `performFileOpUndo`、`fileOpUndoStack`（**RFC-013**；与 `App.tsx` 快捷键） |
| 操作审计日志 | ❌ | 无持久化/结构化「操作日志」实现 |

### Proposed Solution / 设计细节

| RFC 陈述 | 结论 | 证据或说明 |
|----------|------|------------|
| `file-op-progress` / `file-op-conflict` 事件 | ✅ | `file_ops.rs` emit；`file-ops-bridge.ts` listen |
| 进度限流 ~100ms | ✅ | `PROGRESS_INTERVAL_MS = 100`（`file_ops.rs`） |
| 大文件分块（如 64KB） | ✅ | `copy_file_chunked` 内缓冲读写在 `file_ops.rs` |
| 跨分区 move → copy+delete | ✅ | `rename` 失败且 `cross-device` / raw 18（`file_ops.rs`） |
| 风险表：符号链接递归防循环（inode 集合） | ❌ | `file_ops.rs` **未**见 `symlink`/`inode` 去环逻辑 |
| Redux 草稿中的 `history: CompletedOperation[]` 等 | ⚠️ | 实际状态在 `fileOpsSlice.ts`（`activeOperations`、`pendingQueue`、`fileOpUndoStack` 等），结构与正文伪代码不完全相同 |

### 实施检查清单（§ Implementation Details）

| 项 | 结论 | 说明 |
|----|------|------|
| 1–7 Rust 命令与注册 | ✅ | `lib.rs` + `file_ops.rs` |
| 8–9 前端 slice + bridge | ✅ | `fileOpsSlice.ts`、`file-ops-bridge.ts` |
| 10–11 Progress / Conflict | ✅ | `packages/ui` |
| 12 `OperationQueue` 组件 | ⚠️ | **`TransferQueuePanel.tsx`** 承担队列 UI |
| 13 FilePane 快捷键 | ✅ | `FilePane` + `useKeyboardNav` |
| 14 完成后刷新 | ✅ | 见上 |
| 15 Rust 单测 | ✅ | `file_ops.rs` `#[cfg(test)]`（含 `auto_rename`） |
| 16 React 测 | ⚠️ | 有 `ProgressDialog`/`ConflictDialog`/`fileOpsSlice` 等测试；**未**声称覆盖 reducer 全部分支 |
| 17 Playwright Tauri E2E | ❌ | `e2e/example.spec.ts` **`test.skip`** |

### 核心代码索引（复查用）

`apps/desktop/src-tauri/src/lib.rs`、`commands/file_ops.rs` · `apps/desktop/src/app/fileOpsSlice.ts` · `hooks/useFileOps.ts` · `hooks/useKeyboardNav.ts` · `api/file-ops-bridge.ts` · `App.tsx`（刷新与 Ctrl+Z）· `packages/ui/ProgressDialog.tsx` · `packages/ui/ConflictDialog.tsx` · `components/TransferQueuePanel.tsx`

---

## Summary

为 Explorasa 双窗格文件管理器添加核心文件操作能力：**复制（F5）、移动（F6）、新建文件夹（F7）、删除（F8/Del）、就地重命名（Shift+F6）**。包含进度对话框、冲突解决策略（覆盖/跳过/自动重命名）、递归目录操作以及操作撤销支持。这是 Explorasa 从"只读浏览器"进化为"真正的文件管理器"的关键一步。

---

## Context / Problem

### 现状

目前 Explorasa 仅能浏览目录结构——用户可以在双窗格中导航、查看文件列表，但无法执行任何文件操作。这与 Total Commander 的核心价值相去甚远。Total Commander 用户日常最频繁的操作就是在双窗格之间复制和移动文件，这些操作必须快速、可靠、且具有完善的错误处理。

### 技术现状

Rust 后端（`src-tauri/src/commands/`）目前已有：

- `fs_commands.rs`：`list_dir` 命令，返回目录条目
- `drive_commands.rs`：`list_drives` 命令，返回可用驱动器

前端 Redux 状态管理在 `fileManagerSlice.ts` 中，追踪每个窗格的当前路径和文件列表，但没有任何文件操作相关的状态。

### 用户痛点

- 用户需要切换到系统文件管理器才能完成基本的复制/移动操作
- 没有进度反馈机制，对于大文件或大量文件的操作体验尤其差
- 没有冲突处理策略，用户无法控制重名文件的处理方式

---

## Goals

### 必须实现（P0）

1. **F5 复制**：将当前窗格选中的文件/目录复制到另一个窗格所在目录
2. **F6 移动**：将选中文件/目录移动到另一个窗格所在目录
3. **F7 新建文件夹**：在当前窗格目录下创建新文件夹
4. **F8/Del 删除**：删除选中的文件/目录（移入回收站或永久删除）
5. **Shift+F6 就地重命名**：将文件名变为可编辑状态，直接修改
6. **进度对话框**：显示当前文件、进度百分比、传输速度、预估剩余时间
7. **冲突解决对话框**：目标路径存在同名文件时，提供覆盖/跳过/自动重命名选项
8. **递归目录操作**：复制/移动/删除操作递归处理整个目录树

### 应该实现（P1）

9. **操作队列**：多个操作排队执行，可查看队列状态
10. **取消支持**：正在进行的操作可随时取消
11. **操作完成后自动刷新目标目录列表**

### 可以延后（P2）

12. **撤销支持**：维护最近操作的历史记录，支持 Ctrl+Z 撤销
13. **操作日志**：记录所有文件操作的详细日志，供审计和排错

---

## Proposed Solution

### 架构概览

```
┌─────────────────────────────────────────────────────────┐
│                     React Frontend                       │
│  ┌──────────┐  ┌───────────────┐  ┌──────────────────┐  │
│  │ FilePane │  │ ProgressDialog│  │ ConflictDialog   │  │
│  │ (触发操作)│  │ (进度展示)     │  │ (冲突解决)       │  │
│  └────┬─────┘  └───────┬───────┘  └────────┬─────────┘  │
│       │                │                    │            │
│  ┌────▼────────────────▼────────────────────▼─────────┐  │
│  │              fileOpsSlice (Redux)                   │  │
│  │  activeOps[] | queue[] | conflictPending | history  │  │
│  └────────────────────┬──────────────────────────────┘  │
│                       │ Tauri invoke / listen            │
└───────────────────────┼──────────────────────────────────┘
                        │
┌───────────────────────▼──────────────────────────────────┐
│                   Rust Backend (Tauri)                     │
│  ┌────────────────────────────────────────────────────┐   │
│  │              file_ops.rs                            │   │
│  │  copy_files | move_files | delete_files             │   │
│  │  rename_file | create_dir                           │   │
│  │                                                     │   │
│  │  → tokio::fs 异步操作                                │   │
│  │  → AppHandle.emit("file-op-progress", payload)      │   │
│  │  → AppHandle.emit("file-op-conflict", payload)      │   │
│  └────────────────────────────────────────────────────┘   │
└───────────────────────────────────────────────────────────┘
```

### Rust 后端设计

#### 新增文件：`src-tauri/src/commands/file_ops.rs`

```rust
// 核心数据结构
pub struct FileOpRequest {
    pub operation: FileOpType,     // Copy | Move | Delete
    pub sources: Vec<PathBuf>,     // 源文件路径列表
    pub destination: PathBuf,      // 目标目录
    pub conflict_strategy: ConflictStrategy,  // Overwrite | Skip | AutoRename
}

pub enum FileOpType { Copy, Move, Delete }
pub enum ConflictStrategy { Ask, Overwrite, Skip, AutoRename }

pub struct FileOpProgress {
    pub op_id: String,
    pub current_file: String,
    pub bytes_copied: u64,
    pub total_bytes: u64,
    pub files_done: u32,
    pub files_total: u32,
    pub speed_bps: u64,
    pub eta_seconds: u32,
}
```

#### Tauri 命令签名

| 命令            | 参数                                         | 返回值                  |
| --------------- | -------------------------------------------- | ----------------------- |
| `copy_files`    | `sources: Vec<String>`, `dest: String`, `strategy: String` | `Result<String, String>` (op_id) |
| `move_files`    | `sources: Vec<String>`, `dest: String`, `strategy: String` | `Result<String, String>` |
| `delete_files`  | `paths: Vec<String>`, `use_trash: bool`       | `Result<(), String>`    |
| `rename_file`   | `old_path: String`, `new_name: String`        | `Result<(), String>`    |
| `create_dir`    | `path: String`                               | `Result<(), String>`    |
| `cancel_op`     | `op_id: String`                              | `Result<(), String>`    |

#### 异步与进度报告

所有文件操作使用 `tokio::fs` 执行异步 I/O。复制大文件时采用分块读写（chunk size: 64KB），每个 chunk 完成后通过 `AppHandle.emit()` 发送 `file-op-progress` 事件。前端通过 `@tauri-apps/api/event` 的 `listen()` 订阅这些事件。

#### 冲突检测

在写入目标文件前，先检查目标路径是否已存在。若存在且策略为 `Ask`，则发送 `file-op-conflict` 事件并暂停当前操作，等待前端回复用户的选择。前端通过 `invoke("resolve_conflict", { op_id, choice })` 回复。

#### 回收站支持

删除操作默认使用 `trash` crate 将文件移入系统回收站，而非永久删除。用户可通过 Shift+Del 强制永久删除。

### 前端设计

#### Redux Slice：`fileOpsSlice.ts`

```typescript
interface FileOpsState {
  activeOperations: Record<string, FileOperation>;
  queue: FileOpRequest[];
  conflictPending: ConflictInfo | null;
  history: CompletedOperation[];
}

interface FileOperation {
  id: string;
  type: 'copy' | 'move' | 'delete';
  status: 'running' | 'paused' | 'completed' | 'cancelled' | 'error';
  progress: FileOpProgress;
}
```

#### UI 组件

**`ProgressDialog`**（`packages/ui/src/ProgressDialog.tsx`）

- 显示操作类型图标（复制/移动/删除）
- 当前正在处理的文件名（路径过长时截断中间部分）
- 双进度条：当前文件进度 + 整体进度
- 传输速度（自动切换 KB/s、MB/s 单位）
- 预估剩余时间
- 取消按钮

**`ConflictDialog`**（`packages/ui/src/ConflictDialog.tsx`）

- 显示冲突的源文件和目标文件信息（名称、大小、修改时间）
- 四个选项按钮：覆盖、跳过、自动重命名、全部应用此选择
- 使用 Radix UI Dialog 实现模态行为

**`OperationQueue`**（`packages/ui/src/OperationQueue.tsx`）

- 底部状态栏区域展示当前操作简要信息
- 点击展开可查看完整队列
- 每个队列项显示操作类型、文件数量、进度百分比

---

## Implementation Details

### 实施检查清单

1. 创建 `src-tauri/src/commands/file_ops.rs`，实现 `copy_files` 命令（含分块进度报告）
2. 实现 `move_files` 命令——同分区使用 `rename`，跨分区退化为 copy + delete
3. 实现 `delete_files` 命令——集成 `trash` crate，支持回收站和永久删除
4. 实现 `rename_file` 和 `create_dir` 命令
5. 实现 `cancel_op` 命令——通过 `CancellationToken` 中断正在进行的操作
6. 实现冲突检测和 `resolve_conflict` 命令
7. 在 `mod.rs` 中注册所有新命令到 Tauri builder
8. 创建前端 `fileOpsSlice.ts`——定义状态结构和所有 reducers
9. 创建 `tauri-bridge` 层的文件操作 API 封装函数
10. 实现 `ProgressDialog` 组件
11. 实现 `ConflictDialog` 组件
12. 实现 `OperationQueue` 组件
13. 在 `FilePane` 中绑定 F5/F6/F7/F8/Shift+F6 快捷键触发对应操作
14. 操作完成后自动刷新源和目标窗格的文件列表
15. 编写 Rust 单元测试（临时目录 + 断言文件存在性）
16. 编写 React 组件测试（模拟 Redux 状态 + 渲染断言）
17. 编写 E2E 测试——Playwright 模拟 F5 操作并验证文件出现在目标窗格

### 跨分区移动策略

`move_files` 在源和目标位于同一文件系统时使用 `std::fs::rename`（原子操作、零拷贝）。若 `rename` 返回 `ErrorKind::CrossesDevices`，则退化为先 `copy_files` 再删除源文件，并在进度对话框中说明原因。

### 自动重命名算法

当冲突策略为 `AutoRename` 时，目标文件名按以下规则生成：

```
original.txt → original (1).txt → original (2).txt → ...
```

在 Rust 侧实现为循环检测 + 递增后缀的纯函数，确保无竞态条件（使用目标目录的文件列表快照）。

---

## Alternatives Considered

### 方案 A：纯前端实现（通过 Tauri FS API）

Tauri 提供了 `@tauri-apps/plugin-fs` 插件，可在前端直接进行文件操作。

- **优点**：无需编写 Rust 代码，开发速度快
- **缺点**：无法获得精细的进度报告（尤其是大文件分块进度）；跨平台行为不一致；无法利用 Rust 的并发能力处理大量小文件
- **结论**：❌ 放弃。进度报告和性能是核心需求，必须在 Rust 侧实现。

### 方案 B：使用系统原生文件操作 API

调用 `NSFileManager`（macOS）、`SHFileOperation`（Windows）等系统 API。

- **优点**：与系统行为完全一致，自动支持回收站
- **缺点**：每个平台需要不同的 Rust 实现（条件编译）；进度回调机制各平台不同；大幅增加维护成本
- **结论**：❌ 放弃。使用 `tokio::fs` + `trash` crate 可以覆盖绝大多数场景，且代码统一。

### 方案 C（推荐）：自定义 Rust 异步实现 + trash crate

即本 RFC 的 Proposed Solution。

- **优点**：统一的跨平台行为；精细的进度报告；完全可控的冲突策略；利用 Rust 异步并发能力
- **缺点**：需要编写和维护较多 Rust 代码
- **结论**：✅ 采用。对于文件管理器这一核心功能，投入是值得的。

---

## Risks and Concerns

| 风险                           | 概率 | 影响 | 缓解措施                                      |
| ------------------------------ | ---- | ---- | --------------------------------------------- |
| 大文件复制时的内存压力           | 低   | 中   | 使用固定大小的缓冲区（64KB），不一次性读入内存    |
| 符号链接的递归处理导致死循环      | 中   | 高   | 记录已访问的 inode 集合，检测循环并跳过          |
| 权限不足导致操作失败             | 中   | 中   | 每个文件操作前检查权限，失败时提供清晰的错误信息   |
| 操作中途断电导致数据不一致        | 低   | 高   | 移动操作采用"先复制后删除"策略，确保源文件在复制完成前不被删除 |
| Tauri 事件通道的消息背压         | 低   | 低   | 限制进度事件的发送频率（最快每 100ms 一次）       |

---

## Testing Strategy

### Rust 单元测试

- 在 `file_ops.rs` 底部使用 `#[cfg(test)]` 模块
- 使用 `tempdir` crate 创建临时目录
- 测试用例：单文件复制、多文件复制、目录递归复制、同名文件冲突处理（每种策略）、空目录处理、权限拒绝处理、取消操作
- 自动重命名函数的纯函数单元测试

### React 组件测试

- `ProgressDialog`：模拟不同进度状态的渲染、取消按钮交互
- `ConflictDialog`：四种选择按钮的点击事件、"全部应用"逻辑
- `fileOpsSlice`：reducer 的每个 action 的状态转换测试

### E2E 测试

- Playwright 启动 Tauri 应用
- 场景 1：在左窗格选中文件 → 按 F5 → 确认复制 → 验证文件出现在右窗格
- 场景 2：按 F7 → 输入名称 → 验证新文件夹出现在列表中
- 场景 3：选中文件 → 按 F8 → 确认删除 → 验证文件从列表中消失

---

## Dependencies

### Rust Crate 新增

| Crate      | 版本   | 用途                                   |
| ---------- | ------ | -------------------------------------- |
| `trash`    | `^5`   | 跨平台回收站支持                        |
| `tokio`    | `^1`   | 异步文件 I/O（已在 Tauri 依赖中）       |
| `uuid`     | `^1`   | 生成操作 ID                             |
| `tempdir`  | `^0.3` | 测试用临时目录（dev-dependency）         |

### 前端依赖

无新增依赖。使用现有的 `@tauri-apps/api`、`@reduxjs/toolkit`、`@radix-ui/themes`。

### RFC 依赖

- 本 RFC 无前置 RFC 依赖
- RFC-003（键盘导航）依赖本 RFC 提供的功能键绑定
- RFC-004、RFC-006、RFC-009、RFC-010 均依赖本 RFC 提供的基础文件操作能力
