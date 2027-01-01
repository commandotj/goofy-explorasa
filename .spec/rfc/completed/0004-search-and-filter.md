# RFC-004: Search & Filter

**Status:** Implemented

| Field       | Value                                      |
| ----------- | ------------------------------------------ |
| **RFC**     | 004                                        |
| **Title**   | Search & Filter                            |
| **Created** | 2026-03-15                                 |
| **Author**  | Explorasa Team                              |
| **Project** | Explorasa (Total Commander Clone)           |

---

## 结案与归档（2026-03-28）/ Closure

根目录 [`ROADMAP.md`](../../ROADMAP.md) Phase 2 本 RFC 为 ✅。下列路径可审查。

| Deliverable | Code evidence |
|-------------|---------------|
| `search_files` / `cancel_search` | `apps/desktop/src-tauri/src/lib.rs`; `apps/desktop/src-tauri/src/commands/search_commands.rs`; `apps/desktop/src/api/search-bridge.ts` |
| Redux + UI | `apps/desktop/src/app/searchSlice.ts`; `packages/ui/src/SearchDialog.tsx`; `apps/desktop/src/App.tsx` |

**与原文清单的差异**：**未**实现 `find_duplicates` 命令与 **DuplicateFinder** UI；快速过滤栏若与正文描述不一致，以当前 `FilePane` / `fileManagerSlice` 为准。

---

## Summary

为 Explorasa 实现高级文件搜索与快速过滤功能，对标 Total Commander 的 Alt+F7 搜索对话框与 Ctrl+S 快速过滤栏。
涵盖实时过滤当前目录视图、按名称/内容/大小/日期进行高级搜索、搜索结果管理，以及重复文件查找等能力。

---

## Context / Problem

Total Commander 提供两种核心搜索机制：

1. **快速过滤栏 (Ctrl+S)**：在当前目录列表中实时键入文本进行过滤，不需要打开对话框，操作极其轻量。
2. **高级搜索对话框 (Alt+F7)**：支持通配符/正则匹配文件名、全文搜索文件内容、按大小/日期/属性筛选、递归搜索子目录，
   搜索结果可直接送入文件操作（复制/移动/删除）。

当前 Explorasa 尚未实现任何搜索或过滤功能。在大量文件的目录中，用户无法快速定位目标文件，
也无法跨目录搜索特定内容。这严重制约了文件管理器的实用性。

### 现有技术栈关键点

- **Rust 后端**：Tauri v2 command 层，已有 `fs_commands.rs` 和 `drive_commands.rs`。
- **前端状态管理**：Redux Toolkit (`fileManagerSlice.ts`)，存储当前目录条目列表。
- **UI 框架**：React 18 + Radix UI + TanStack Table + Tailwind CSS。

---

## Goals

### 必须实现 (P0)

1. **快速过滤栏 (Ctrl+S)**
   - 在当前面板顶部或底部显示过滤输入框
   - 实时过滤已加载的文件列表（纯前端操作，不发起后端请求）
   - 支持通配符模式匹配（`*`, `?`）
   - 按 Escape 关闭过滤栏并恢复完整列表

2. **高级搜索对话框 (Alt+F7)**
   - 按文件名搜索（通配符 + 正则表达式）
   - 按文件内容搜索（全文搜索）
   - 按文件大小范围筛选
   - 按修改日期范围筛选
   - 按文件属性筛选（只读、隐藏等）
   - 递归搜索子目录（可配置深度）

3. **搜索结果面板**
   - 以列表形式展示搜索结果，包含文件路径、大小、日期
   - 双击结果项跳转到该文件所在目录
   - 支持将搜索结果送入文件操作（全选/部分选择后复制/移动/删除）

### 应该实现 (P1)

4. **重复文件查找**
   - 按大小 → 部分哈希 → 完整哈希的三级递进策略
   - 结果按组展示，每组内的文件互为重复
   - 用户可选择保留哪个文件、删除其余

### 未来考虑 (P2)

5. **搜索归档内容** — 依赖 RFC-006 (Archive Handling) 完成后实现
6. **保存搜索条件** — 将常用搜索保存为模板以便复用

---

## Proposed Solution

### 架构概览

```
┌─────────────────────────────────────────────────────┐
│                     Frontend                         │
│                                                     │
│  QuickFilterBar ─── Redux fileManagerSlice          │
│       (纯前端过滤，不调后端)                          │
│                                                     │
│  SearchDialog ───┐                                  │
│  SearchResults ──┤── Redux searchSlice              │
│  DuplicateFinder─┘       │                          │
│                          │ Tauri invoke             │
├──────────────────────────┼──────────────────────────┤
│                     Rust Backend                     │
│                          │                          │
│  search_commands.rs                                 │
│  ├── search_files()     ← walkdir + 内容匹配        │
│  ├── search_content()   ← 逐行扫描文件内容           │
│  └── find_duplicates()  ← 大小→部分hash→完整hash    │
│                                                     │
│  Tauri Event Stream ──→ 实时推送搜索结果             │
└─────────────────────────────────────────────────────┘
```

### Rust 后端设计

#### 1. `search_files` 命令

```rust
#[derive(Deserialize)]
pub struct SearchParams {
    pub root_dir: String,
    pub name_pattern: Option<String>,      // 通配符或正则
    pub use_regex: bool,                   // 是否按正则解释 name_pattern
    pub content_pattern: Option<String>,   // 文件内容搜索关键词
    pub min_size: Option<u64>,             // 最小文件大小 (bytes)
    pub max_size: Option<u64>,             // 最大文件大小 (bytes)
    pub date_from: Option<String>,         // ISO 8601 日期下限
    pub date_to: Option<String>,           // ISO 8601 日期上限
    pub recursive: bool,                   // 是否递归子目录
    pub max_depth: Option<usize>,          // 递归深度限制
    pub include_hidden: bool,              // 是否包含隐藏文件
}

#[derive(Serialize, Clone)]
pub struct SearchResult {
    pub path: String,
    pub name: String,
    pub size: u64,
    pub modified: String,
    pub is_dir: bool,
    pub matched_line: Option<String>,      // 内容匹配时的行文本
    pub line_number: Option<usize>,        // 内容匹配时的行号
}
```

- 使用 `walkdir` crate 进行递归目录遍历，通过 `max_depth` 控制深度。
- 文件名匹配使用 `glob` crate（通配符模式）或 `regex` crate（正则模式）。
- 内容搜索使用 `BufReader` 逐行读取，避免一次性加载大文件到内存。
- 通过 Tauri Event (`app.emit("search-result", result)`) 实时流式推送每条匹配结果，
  而非等所有结果返回，确保用户立即看到反馈。
- 搜索支持取消：前端发送 `cancel_search` 命令，后端通过 `AtomicBool` 标志位中断遍历循环。

#### 2. `find_duplicates` 命令

```rust
#[derive(Deserialize)]
pub struct DuplicateParams {
    pub root_dir: String,
    pub min_size: Option<u64>,             // 忽略小于此大小的文件
    pub recursive: bool,
}

#[derive(Serialize, Clone)]
pub struct DuplicateGroup {
    pub hash: String,                      // SHA-256 完整哈希
    pub size: u64,
    pub files: Vec<String>,               // 重复文件路径列表
}
```

三级递进策略：
1. **按文件大小分组** — 大小唯一的文件直接排除，极大减少后续计算量。
2. **按前 4KB 部分哈希分组** — 对同大小文件仅读取头部进行 SHA-256 哈希。
3. **按完整哈希确认** — 对部分哈希相同的文件计算完整 SHA-256 哈希，最终确认是否真正重复。

进度通过 Tauri Event 推送，报告当前阶段和已处理文件数。

### 前端设计

#### 1. `QuickFilterBar` 组件

```typescript
// 位置：packages/ui/src/QuickFilterBar.tsx

interface QuickFilterBarProps {
  visible: boolean;
  onFilterChange: (pattern: string) => void;
  onClose: () => void;
}
```

- 通过快捷键 Ctrl+S 触发显示，Escape 关闭。
- 输入框使用 `debounce`（150ms）避免频繁过滤大列表。
- 过滤逻辑在 `fileManagerSlice` 中实现：维护 `filterPattern` 字段，
  `selectFilteredEntries` selector 根据 pattern 过滤 `entries` 数组。
- 支持通配符模式：将 `*` 转为 `.*`，`?` 转为 `.`，构造正则表达式进行匹配。

#### 2. `SearchDialog` 组件

```typescript
// 位置：apps/desktop/src/components/SearchDialog.tsx

interface SearchDialogProps {
  open: boolean;
  onClose: () => void;
  initialDir: string;
}
```

- 使用 Radix UI `Dialog` 实现模态对话框。
- 对话框内部分为三个 Tab 页（使用 Radix `Tabs`）：
  - **General（常规）**：文件名模式、搜索目录、递归选项。
  - **Advanced（高级）**：大小范围、日期范围、文件属性。
  - **Content（内容）**：文件内容关键词、编码选择。
- 点击"搜索"后调用 Tauri `search_files` 命令，并监听 `search-result` 事件。
- 搜索过程中显示进度指示器和"取消"按钮。

#### 3. `SearchResults` 组件

```typescript
// 位置：apps/desktop/src/components/SearchResults.tsx

interface SearchResultsProps {
  results: SearchResult[];
  onNavigate: (path: string) => void;
  onFeedToOperation: (paths: string[]) => void;
}
```

- 使用 TanStack Table 渲染结果列表，支持排序和列调整。
- 右键菜单提供：打开所在目录、复制路径、送入文件操作。
- 结果计数实时更新（搜索进行中持续增加）。

#### 4. `searchSlice` Redux Slice

```typescript
// 位置：apps/desktop/src/app/searchSlice.ts

interface SearchState {
  isSearching: boolean;
  searchParams: SearchParams | null;
  results: SearchResult[];
  duplicateGroups: DuplicateGroup[];
  error: string | null;
  progress: {
    phase: 'scanning' | 'matching' | 'hashing';
    processedCount: number;
    totalCount: number | null;
  } | null;
}
```

---

## Implementation Details

### 实施检查清单

1. **Rust: 创建 `search_commands.rs`**
   - 实现 `SearchParams` / `SearchResult` 结构体
   - 实现 `search_files` 命令，使用 `walkdir` + `glob`/`regex`
   - 实现内容搜索逻辑（`BufReader` 逐行扫描）
   - 实现搜索取消机制（`AtomicBool` + `AppHandle` state）
   - 通过 Tauri Event 流式推送结果

2. **Rust: 实现 `find_duplicates` 命令**
   - 三级递进哈希策略
   - 进度事件推送

3. **Rust: 注册命令到 `mod.rs` 和 `lib.rs`**

4. **前端: 创建 `searchSlice.ts`**
   - 定义 state 结构
   - 创建 async thunk 调用 Tauri 命令
   - 创建事件监听器处理流式结果

5. **前端: 实现 `QuickFilterBar` 组件**
   - 键盘快捷键绑定 (Ctrl+S)
   - 通配符转正则的过滤逻辑
   - 在 `fileManagerSlice` 中添加 `filterPattern` 和 selector

6. **前端: 实现 `SearchDialog` 组件**
   - General / Advanced / Content 三 Tab 布局
   - 表单验证和参数构造
   - 搜索/取消交互

7. **前端: 实现 `SearchResults` 组件**
   - TanStack Table 渲染
   - 右键菜单和操作联动

8. **前端: 实现 `DuplicateFinder` 界面**
   - 触发重复文件搜索
   - 分组展示结果
   - 批量操作（保留/删除）

9. **快捷键注册**
   - Alt+F7 打开搜索对话框
   - Ctrl+S 打开快速过滤栏

10. **单元测试 & 集成测试**
    - Rust 端搜索逻辑测试（使用临时目录）
    - 前端组件测试（QuickFilterBar、SearchDialog）
    - Redux slice 测试

---

## Alternatives Considered

### 方案 A：完全后端搜索（包括快速过滤）

将所有搜索和过滤逻辑都放在 Rust 后端，前端每次输入都调用 Tauri 命令。

- **优点**：逻辑集中，前端简单。
- **缺点**：快速过滤场景下 IPC 延迟明显（每次击键都需要跨进程通信），用户体验差。
  当前目录的文件列表已经在前端 Redux store 中，纯前端过滤延迟趋近于零。
- **结论**：不采用。快速过滤使用纯前端方案，高级搜索使用后端方案。

### 方案 B：使用系统级搜索工具（如 ripgrep）

将 `ripgrep` 作为外部二进制文件捆绑到 Tauri 应用中，通过 `Command::new("rg")` 调用。

- **优点**：ripgrep 性能极高，功能成熟。
- **缺点**：增加应用体积（rg 约 5-10MB），跨平台分发需要为每个目标平台打包不同二进制，
  与 Tauri Event 流式推送的集成需要额外解析 stdout 输出。
- **结论**：暂不采用。使用 Rust 原生 `walkdir` + `regex` 方案，性能足够且集成更自然。
  如果未来性能瓶颈明确，可考虑迁移到 ripgrep 的底层库 `grep-searcher`。

### 方案 C：全文搜索引擎（如 tantivy）

集成 Rust 全文搜索引擎 `tantivy` 建立本地索引。

- **优点**：搜索速度极快（毫秒级），支持复杂查询语法。
- **缺点**：需要预先建立索引，索引占用额外磁盘空间，索引维护逻辑复杂（需要监听文件变化更新索引）。
  对于文件管理器场景，用户通常是临时搜索、不频繁重复搜索同一目录树。
- **结论**：不在初始版本实现。作为 P2 优化项保留，当用户频繁搜索同一大目录树时可考虑引入。

---

## Risks and Concerns

1. **大目录树搜索性能**
   - 风险：搜索包含百万级文件的目录树时可能耗时过长。
   - 缓解：流式推送结果让用户立即看到反馈；提供取消机制；`max_depth` 限制递归深度；
     内容搜索仅在文件名匹配后触发（先过滤后搜索内容，减少 IO）。

2. **大文件内容搜索内存占用**
   - 风险：搜索内容时，遇到 GB 级大文件可能导致内存压力。
   - 缓解：使用 `BufReader` 逐行读取，设置单文件大小上限（默认 100MB，可配置），
     超过上限自动跳过并在结果中标记。

3. **编码问题**
   - 风险：非 UTF-8 编码的文件无法正确进行内容搜索。
   - 缓解：尝试 UTF-8 解码，失败时尝试系统默认编码（使用 `encoding_rs` crate），
     仍失败则跳过该文件并记录警告。

4. **搜索取消的竞态条件**
   - 风险：用户取消搜索后，已在 channel 中的结果可能仍被发送到前端。
   - 缓解：前端在收到取消确认后忽略后续事件；使用搜索 ID 标记每次搜索，
     前端丢弃 ID 不匹配的结果。

5. **重复文件查找误报**
   - 风险：哈希碰撞（极低概率）或符号链接导致误报。
   - 缓解：使用 SHA-256（碰撞概率可忽略），检测并排除符号链接。

---

## Testing Strategy

### 单元测试

- **Rust `search_files`**：在 `#[cfg(test)]` 模块中创建临时目录结构，
  验证文件名匹配、内容搜索、大小/日期过滤的正确性。
- **Rust `find_duplicates`**：创建已知重复文件，验证分组结果。
- **前端 `QuickFilterBar`**：使用 Testing Library 测试输入过滤、通配符匹配、Escape 关闭。
- **前端 `searchSlice`**：测试 reducer 状态变化、async thunk 流程。

### 集成测试

- **端到端搜索流程**：启动 Tauri 应用，打开搜索对话框，输入条件，验证结果列表。
- **快速过滤流程**：Ctrl+S 触发过滤栏，输入文本，验证列表过滤效果。

### 性能测试

- 在包含 10,000+ 文件的目录中测试搜索响应时间。
- 验证流式推送的首条结果延迟 < 500ms。
- 验证搜索取消后资源正确释放。

---

## Dependencies

| Dependency        | Type     | Notes                                        |
| ----------------- | -------- | -------------------------------------------- |
| `walkdir`         | Rust     | 递归目录遍历                                   |
| `glob`            | Rust     | 通配符文件名匹配                               |
| `regex`           | Rust     | 正则表达式匹配                                 |
| `sha2`            | Rust     | SHA-256 哈希计算（重复文件查找）                 |
| `encoding_rs`     | Rust     | 非 UTF-8 文件编码处理                           |
| RFC-006           | RFC      | 搜索归档内容功能依赖归档处理能力                  |

### 不需要的外部依赖

- 快速过滤为纯前端实现，无需额外 npm 包。
- 搜索 UI 使用已有的 Radix UI + TanStack Table，无需新增 UI 库。
