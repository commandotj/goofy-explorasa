# RFC-009: Multi-Rename Tool

**Status:** Implemented

| 字段       | 值                          |
| ---------- | --------------------------- |
| **编号**   | RFC-009                     |
| **标题**   | Multi-Rename Tool           |
| **作者**   | Explorasa Core Team          |
| **创建日期** | 2026-03-15                |
| **最后更新** | 2026-03-15                |

---

## 结案与归档（2026-03-28）

根目录 [`ROADMAP.md`](../../ROADMAP.md) Phase 3 本 RFC 为 ✅。

| 交付项 | 代码证据 |
|--------|----------|
| `preview_rename` / `execute_rename` / `undo_last_rename` | `apps/desktop/src-tauri/src/lib.rs`；`apps/desktop/src-tauri/src/commands/rename_commands.rs` |
| 前端 | `apps/desktop/src/app/renameSlice.ts`；`apps/desktop/src/api/rename-bridge.ts`；`packages/ui/src/MultiRenameDialog.tsx` |

---

## Summary

实现 Total Commander 标志性的批量重命名工具（Ctrl+M），支持模式掩码、正则替换、序号计数器、大小写转换、日期模板等高级重命名功能，并提供实时预览和操作撤销能力。这是 Total Commander 最受推崇的效率工具之一，Explorasa 将完整复刻其核心功能并引入更现代的交互体验。

---

## Context / Problem

### 现状与痛点

批量重命名文件是高级用户的高频需求。典型场景包括：

- **照片整理**：将 `IMG_20260315_001.jpg` 批量重命名为 `2026-03-15-旅行-001.jpg`
- **代码资源管理**：将 `icon_home_dark.svg` 系列文件统一调整命名格式
- **音视频文件**：为下载的播客或视频文件添加序号和日期前缀
- **文档归档**：按日期和类别重新组织扫描文件的命名

当前 Explorasa 仅支持单文件重命名（通过 RFC-001 的基础文件操作）。对于需要同时重命名数十甚至数百个文件的场景，用户不得不借助外部工具（shell 脚本、第三方重命名工具）或逐一操作，效率极低。

### Total Commander 的重命名工具为何经典

Total Commander 的 Multi-Rename Tool（Ctrl+M）之所以被用户视为杀手级功能，在于：

1. **掩码系统直观强大**：`[N]` 原始名、`[C]` 计数器、`[E]` 扩展名等占位符一目了然
2. **实时预览**：每次修改参数后即时显示所有文件的新名称，消除"盲操作"恐惧
3. **可撤销**：所有重命名操作记录日志，出错可还原
4. **组合能力**：掩码 + 替换 + 大小写 + 计数器可自由组合，覆盖绝大多数重命名需求

---

## Goals

1. **Ctrl+M 打开批量重命名对话框**：预加载当前面板中选中的文件列表
2. **掩码模板系统**：支持以下占位符
   - `[N]` — 原始文件名（不含扩展名）
   - `[N1-5]` — 原始文件名的第 1 到第 5 个字符
   - `[E]` — 原始扩展名
   - `[C]` — 计数器（自增序号）
   - `[C10+2:3]` — 计数器从 10 开始、步长 2、宽度 3（如 010, 012, 014）
   - `[D]` — 日期（YYYY-MM-DD）
   - `[T]` — 时间（HH-MM-SS）
   - `[Y]` — 年份
   - `[P]` — 父目录名称
3. **搜索与替换**：在文件名中搜索指定字符串并替换，支持正则表达式
4. **大小写转换**：全部大写、全部小写、标题大小写（Title Case）、首字母大写
5. **计数器配置**：起始值、步长、位宽，支持按目录重置计数
6. **实时预览**：左列显示原始名称，右列显示新名称，差异部分高亮
7. **操作撤销**：每次批量重命名生成操作日志，支持一键还原
8. **扩展名独立处理**：文件名和扩展名使用独立的掩码模板
9. **直接编辑模式**：在文本列表中直接编辑文件名，每行一个，适合非规则命名场景
10. **冲突检测**：重命名前检测目标文件名是否冲突，提示用户解决

---

## Proposed Solution

### Rust 后端

重命名引擎在 Rust 端实现，确保性能和可靠性。前端仅负责 UI 交互和调用预览/执行命令。

```rust
// src-tauri/src/commands/rename_commands.rs

/// 解析掩码模板并计算新文件名（不执行实际重命名）
#[tauri::command]
async fn preview_rename(params: RenameParams) -> Result<Vec<RenamePreview>, String>;

/// 执行批量重命名，返回操作日志
#[tauri::command]
async fn apply_rename(params: RenameParams) -> Result<RenameLog, String>;

/// 根据操作日志还原重命名
#[tauri::command]
async fn undo_rename(log: RenameLog) -> Result<UndoResult, String>;
```

**核心数据结构**：

```rust
struct RenameParams {
    files: Vec<FileEntry>,        // 待重命名文件列表
    name_mask: String,            // 文件名掩码，如 "[N]-[C]"
    ext_mask: String,             // 扩展名掩码，如 "[E]"（空则保持原扩展名）
    search: String,               // 搜索字符串
    replace: String,              // 替换字符串
    use_regex: bool,              // 搜索是否使用正则
    case_transform: CaseTransform,// 大小写转换类型
    counter: CounterConfig,       // 计数器配置
}

struct CounterConfig {
    start: u32,                   // 起始值，默认 1
    step: u32,                    // 步长，默认 1
    width: u32,                   // 位宽（零填充），默认 1
    reset_per_dir: bool,          // 按目录重置计数
}

enum CaseTransform {
    None,
    Uppercase,
    Lowercase,
    TitleCase,
    FirstLetterUpper,
}

struct RenamePreview {
    original_path: String,
    original_name: String,
    new_name: String,
    has_conflict: bool,           // 目标文件名是否已存在
}

struct RenameLog {
    id: String,                   // 操作 ID
    timestamp: u64,               // 执行时间戳
    entries: Vec<RenameLogEntry>, // 每个文件的重命名记录
}

struct RenameLogEntry {
    original_path: String,
    new_path: String,
    success: bool,
}
```

### 重命名引擎设计

掩码解析器采用 token 化方式处理，执行管线如下：

```
输入文件列表
  → 掩码解析（token 化：[N]、[C]、[E] 等）
  → 逐文件展开 token（填入实际值）
  → 搜索替换（字符串或正则）
  → 大小写转换
  → 冲突检测
  → 输出预览 / 执行重命名
```

每个阶段独立为纯函数，便于单元测试和组合。

### 前端组件

| 组件                      | 职责                                                     | 位置              |
| ------------------------- | -------------------------------------------------------- | ----------------- |
| `MultiRenameDialog.tsx`   | 主对话框，整合所有重命名参数和预览区域                      | `packages/ui`     |
| `RenamePreviewTable.tsx`  | 旧名 → 新名的双列表格，差异高亮                            | `packages/ui`     |
| `MaskInput.tsx`           | 掩码输入框，带 token 提示和自动补全                        | `packages/ui`     |
| `CounterSettings.tsx`     | 计数器配置面板（起始值、步长、位宽）                        | `packages/ui`     |
| `DirectEditPanel.tsx`     | 直接编辑模式面板，多行文本编辑器                            | `packages/ui`     |
| `RenameHistoryDialog.tsx` | 重命名历史记录与撤销对话框                                 | `packages/ui`     |

### Redux State

```typescript
// packages/ui/src/store/renameSlice.ts

interface RenameState {
  isOpen: boolean;
  files: FileEntry[];
  nameMask: string;
  extMask: string;
  search: string;
  replace: string;
  useRegex: boolean;
  caseTransform: CaseTransform;
  counter: CounterConfig;
  previews: RenamePreview[];
  isDirectEditMode: boolean;
  directEditContent: string;
  history: RenameLog[];
}
```

---

## Implementation Details

### 阶段划分

**阶段 A — 核心重命名引擎（MVP）**

1. 实现 Rust 端掩码解析器，支持 `[N]`、`[E]`、`[C]` 三个基础 token
2. 实现 `preview_rename` 和 `apply_rename` 命令
3. 创建 `MultiRenameDialog.tsx` 基础 UI：文件列表、掩码输入、预览
4. 绑定 Ctrl+M 快捷键

**阶段 B — 完整掩码与搜索替换**

5. 扩展掩码解析器支持 `[N1-5]`、`[C10+2:3]`、`[D]`、`[T]`、`[Y]`、`[P]`
6. 实现搜索替换功能（含正则模式）
7. 实现大小写转换
8. 冲突检测与提示

**阶段 C — 高级功能**

9. 实现操作日志与 `undo_rename` 撤销命令
10. 实现 `RenameHistoryDialog.tsx` 历史与撤销界面
11. 实现直接编辑模式
12. 计数器按目录重置功能

### 文件结构

```
apps/desktop/src-tauri/src/
  ├── commands/
  │   └── rename_commands.rs     # 重命名 Tauri 命令
  ├── rename/
  │   ├── mod.rs                 # 模块入口
  │   ├── engine.rs              # 重命名引擎核心逻辑
  │   ├── mask_parser.rs         # 掩码 token 解析器
  │   ├── case_transform.rs      # 大小写转换
  │   └── conflict_checker.rs    # 冲突检测
  └── data/
      └── rename_logs/           # 操作日志存储目录

packages/ui/src/
  ├── components/rename/
  │   ├── MultiRenameDialog.tsx
  │   ├── RenamePreviewTable.tsx
  │   ├── MaskInput.tsx
  │   ├── CounterSettings.tsx
  │   ├── DirectEditPanel.tsx
  │   └── RenameHistoryDialog.tsx
  └── store/
      └── renameSlice.ts
```

### 掩码解析示例

输入文件：`holiday_photo.jpg`，掩码：`[Y]-[D]-[N1-7]-[C:3]`

```
[Y]     → "2026"
[D]     → "2026-03-15"
[N1-7]  → "holiday"
[C:3]   → "001"
结果    → "2026-2026-03-15-holiday-001.jpg"
```

预览表格实时显示此映射，用户可直观确认结果是否符合预期。

### 操作日志格式

```json
{
  "id": "rename-20260315-143022",
  "timestamp": 1710511822000,
  "entries": [
    {
      "original_path": "/Users/albert/photos/IMG_001.jpg",
      "new_path": "/Users/albert/photos/2026-03-15-001.jpg",
      "success": true
    }
  ]
}
```

日志文件存储在应用数据目录的 `rename_logs/` 子目录下，保留最近 50 次操作记录。

---

## Alternatives Considered

1. **仅在前端实现重命名逻辑**：JavaScript 的文件系统操作能力有限（Tauri 环境下需通过 IPC），且重命名引擎涉及大量字符串处理和正则操作，Rust 的性能和安全性更适合此场景。保持重命名引擎在 Rust 端也确保了事务性——部分失败时可安全回滚。

2. **使用已有 Rust 重命名库（如 `rename` crate）**：现有库的 API 设计不够贴合 Total Commander 的掩码语法。自行实现掩码解析器可确保 100% 兼容 TC 的行为，且代码量可控（约 300-500 行）。

3. **使用流式/增量预览替代全量预览**：对于文件数量 < 10000 的场景，全量预览的延迟在可接受范围内（< 100ms）。增量预览增加了状态管理复杂度，在 MVP 阶段不值得引入。可在性能瓶颈出现时再优化。

4. **不实现撤销功能**：批量重命名属于高风险操作，没有撤销功能会严重降低用户信心。操作日志的实现成本低，但显著提升用户体验和安全感。

---

## Risks and Concerns

| 风险                              | 影响   | 缓解措施                                              |
| --------------------------------- | ------ | ----------------------------------------------------- |
| 重命名过程中部分文件失败            | 高     | 采用两阶段方式：先检查所有目标文件不存在，再批量重命名；支持回滚 |
| 掩码语法学习成本                    | 中     | 提供常用模板快捷按钮，悬停提示语法说明                    |
| 正则表达式注入或异常                | 中     | Rust 端使用 `regex` crate 的安全编译，设置超时限制       |
| 操作日志文件积累占用磁盘            | 低     | 限制保留最近 50 条记录，提供手动清理入口                  |
| 跨平台文件名规则差异                | 中     | 预览阶段检测非法字符（Windows `<>:"/\|?*`），提前警告     |
| 重命名大量文件时 UI 无响应          | 中     | Rust 端异步执行，前端显示进度条，支持取消操作              |

---

## Testing Strategy

### 单元测试

- **掩码解析器**：覆盖所有 token 类型（`[N]`、`[N1-5]`、`[C]`、`[C10+2:3]`、`[D]`、`[T]`、`[Y]`、`[P]`），边界情况（空掩码、无效语法、极端索引）
- **大小写转换**：验证 Unicode 字符的大小写转换正确性（中日韩字符、带重音字母）
- **搜索替换**：普通字符串替换、正则替换、空匹配、全局替换
- **冲突检测**：同名文件检测、大小写不敏感文件系统（macOS/Windows）的冲突判断
- **计数器**：起始值、步长、位宽、溢出、按目录重置

### 组件测试

- `MultiRenameDialog`：掩码输入 → 预览更新 → 执行 → 结果反馈
- `RenamePreviewTable`：差异高亮渲染、冲突标记
- `CounterSettings`：参数变更联动预览刷新

### 集成测试

- Playwright E2E：选中多个文件 → Ctrl+M → 输入掩码 → 确认预览 → 执行 → 验证文件系统实际结果
- 撤销流程：执行重命名 → 打开历史 → 撤销 → 验证文件名恢复
- 错误恢复：部分文件锁定时的重命名行为

---

## Dependencies

- **RFC-001 (Core File Operations)**：重命名依赖核心文件操作基础设施（如文件权限检查、错误处理模式）
- **RFC-003 (Keyboard Navigation)**：Ctrl+M 快捷键注册
- **regex crate**（Rust）：正则表达式引擎
- **chrono crate**（Rust）：日期/时间 token 展开
- **uuid crate**（Rust）：操作日志 ID 生成
- **Radix UI Dialog**：对话框基础组件
- **TanStack Table**：预览表格组件
