# RFC-008: Bookmarks & Favorites

**Status:** Implemented

| 字段       | 值                          |
| ---------- | --------------------------- |
| **编号**   | RFC-008                     |
| **标题**   | Bookmarks & Favorites       |
| **作者**   | Explorasa Core Team          |
| **创建日期** | 2026-03-15                |
| **最后更新** | 2026-03-15                |

---

## 结案与归档（2026-03-28）

根目录 [`ROADMAP.md`](../../ROADMAP.md) Phase 3 本 RFC 为 ✅。**已按仓库代码核对**。

| 交付项 | 代码证据 |
|--------|----------|
| `load_bookmarks` / `save_bookmarks` / `import_bookmarks` / `export_bookmarks` / `validate_bookmark_path` | `apps/desktop/src-tauri/src/lib.rs`；`apps/desktop/src-tauri/src/commands/bookmark_commands.rs` |
| 前端 | `apps/desktop/src/app/bookmarkSlice.ts`；`apps/desktop/src/App.tsx`（书签相关 UI 与快捷键） |

**与原文的差异**：持久化为 **应用数据目录下 JSON**，**非** `tauri-plugin-store` 方案（若正文曾写 store，以本节为准）。

---

## Summary

实现目录书签与收藏夹功能，为用户提供快速导航至常用目录的能力。Total Commander 的目录热列表（Ctrl+D）和驱动器按钮栏是资深用户最依赖的导航加速器之一，Explorasa 将复刻这一核心能力，并在此基础上引入现代化的交互体验——分类管理、拖拽排序、可选书签工具栏等。

---

## Context / Problem

### 现状与痛点

在日常文件管理中，高级用户通常需要频繁切换数十个常用目录：项目源码目录、下载文件夹、文档归档路径、挂载的网络驱动器等。当前 Explorasa 的导航手段仅限于：

- **面包屑导航**：需逐级点击，深层路径效率低下
- **设备栏**：仅能跳转到驱动器根目录
- **手动输入路径**：依赖用户记忆完整路径

这些方式无法满足高频导航需求。Total Commander 通过 Ctrl+D 热列表和可自定义的按钮栏解决了这一问题，平均可将目录切换操作从 5-8 次点击降低到 1 次按键 + 1 次选择。

### 用户场景

1. **开发者**：在 `~/projects/`、`~/Desktop/`、`/etc/`、Docker volumes 等路径之间频繁切换
2. **系统管理员**：需要快速访问日志目录、配置目录、备份存储位置
3. **设计师/内容创作者**：在素材库、输出目录、版本归档之间跳转
4. **跨项目工作者**：同时维护多个项目，每个项目有 3-5 个关键目录

---

## Goals

1. **Ctrl+D 弹出书签菜单**：以下拉列表形式展示已保存的书签目录，支持键盘快速选择
2. **快速添加当前目录**：在书签菜单中提供"添加当前目录"选项，一键收藏
3. **分类管理**：支持将书签组织到不同分类/文件夹中（如"项目"、"系统"、"临时"）
4. **完整 CRUD**：编辑书签名称、路径、分类，删除过时书签，拖拽排序
5. **可选书签工具栏**：在文件面板上方显示常用书签按钮，单击直达
6. **标签页联动**：双击标签栏空白区域弹出书签列表，书签可在新标签页中打开
7. **持久化存储**：书签数据在应用重启后保留
8. **导入/导出**：支持将书签导出为 JSON 文件，以及从文件导入（便于迁移和备份）

---

## Proposed Solution

### 数据模型

```typescript
interface Bookmark {
  id: string;           // UUID v4
  name: string;         // 显示名称，如 "项目源码"
  path: string;         // 绝对路径，如 "/Users/albert/projects"
  categoryId: string;   // 所属分类 ID
  icon?: string;        // 自定义图标标识（可选）
  shortcut?: string;    // 快捷键绑定（可选，如 "Ctrl+1"）
  createdAt: number;    // 创建时间戳
  sortOrder: number;    // 排序权重
}

interface BookmarkCategory {
  id: string;           // UUID v4
  name: string;         // 分类名称，如 "工作项目"
  sortOrder: number;    // 分类排序权重
  color?: string;       // 分类标记颜色（可选）
}

interface BookmarksState {
  categories: BookmarkCategory[];
  bookmarks: Bookmark[];
  showBar: boolean;     // 是否显示书签工具栏
}
```

### Rust 后端

使用 `tauri-plugin-store` 将书签数据存储为 JSON 文件，路径为应用数据目录下的 `bookmarks.json`。

```rust
// src-tauri/src/commands/bookmark_commands.rs

#[tauri::command]
async fn get_bookmarks(app: AppHandle) -> Result<BookmarksData, String>;

#[tauri::command]
async fn save_bookmarks(app: AppHandle, data: BookmarksData) -> Result<(), String>;

#[tauri::command]
async fn add_bookmark(app: AppHandle, bookmark: Bookmark) -> Result<(), String>;

#[tauri::command]
async fn remove_bookmark(app: AppHandle, id: String) -> Result<(), String>;

#[tauri::command]
async fn export_bookmarks(app: AppHandle, path: String) -> Result<(), String>;

#[tauri::command]
async fn import_bookmarks(app: AppHandle, path: String) -> Result<BookmarksData, String>;

#[tauri::command]
async fn validate_bookmark_path(path: String) -> Result<bool, String>;
```

`validate_bookmark_path` 用于在添加书签时验证路径是否存在，在加载书签时标记失效路径。

### 前端组件

| 组件                    | 职责                                                     | 位置              |
| ----------------------- | -------------------------------------------------------- | ----------------- |
| `BookmarkMenu.tsx`      | Ctrl+D 弹出的下拉菜单，基于 Radix `DropdownMenu`          | `packages/ui`     |
| `BookmarkManager.tsx`   | 完整的书签管理对话框（CRUD），基于 Radix `Dialog`           | `packages/ui`     |
| `BookmarkBar.tsx`       | 可选的书签工具栏，显示在面板顶部                            | `packages/ui`     |
| `BookmarkItem.tsx`      | 单个书签条目的渲染组件，支持拖拽排序                        | `packages/ui`     |
| `BookmarkCategoryGroup.tsx` | 书签分类折叠组，在菜单和管理器中复用                    | `packages/ui`     |

### Redux State

```typescript
// packages/ui/src/store/bookmarksSlice.ts

const bookmarksSlice = createSlice({
  name: 'bookmarks',
  initialState: { categories: [], bookmarks: [], showBar: false },
  reducers: {
    setBookmarks,        // 批量设置书签数据
    addBookmark,         // 添加单个书签
    updateBookmark,      // 更新书签属性
    removeBookmark,      // 删除书签
    reorderBookmarks,    // 拖拽排序后更新 sortOrder
    addCategory,         // 添加分类
    updateCategory,      // 更新分类
    removeCategory,      // 删除分类（连带移除下属书签或移至"未分类"）
    toggleBar,           // 切换书签工具栏可见性
  },
});
```

通过 `createAsyncThunk` 封装 Tauri IPC 调用，实现前端状态与后端存储的双向同步。

### 交互流程

1. **添加书签**：用户在文件面板中，按 Ctrl+D → 菜单出现 → 选择"添加当前目录" → 弹出简易表单（名称自动填充为目录名，可修改）→ 选择分类 → 确认
2. **使用书签**：按 Ctrl+D → 菜单出现 → 键盘上下选择或输入筛选 → 回车跳转
3. **管理书签**：Ctrl+D → 选择"管理书签…" → 打开 `BookmarkManager` 对话框 → 进行 CRUD 操作
4. **工具栏使用**：开启书签栏后，直接单击按钮跳转到对应目录

---

## Implementation Details

### 阶段划分

**阶段 A — 核心功能（MVP）**

1. 实现 Rust 端 `bookmark_commands.rs`，包含 `get_bookmarks`、`save_bookmarks`、`add_bookmark`、`remove_bookmark`
2. 创建 `bookmarksSlice.ts`，定义 state 结构和基本 reducers
3. 实现 `BookmarkMenu.tsx`，Ctrl+D 触发弹出，展示扁平书签列表
4. 实现"添加当前目录"功能

**阶段 B — 分类与管理**

5. 实现 `BookmarkCategory` 数据模型和分类 CRUD
6. 实现 `BookmarkManager.tsx` 完整管理对话框
7. 实现拖拽排序（使用 `@dnd-kit/core`）
8. 书签菜单支持按分类分组显示

**阶段 C — 工具栏与高级功能**

9. 实现 `BookmarkBar.tsx` 可选工具栏
10. 实现导入/导出功能
11. 实现 `validate_bookmark_path` 失效路径检测与标记
12. 标签栏双击打开书签列表联动

### 文件结构

```
apps/desktop/src-tauri/src/commands/
  └── bookmark_commands.rs      # Rust 命令实现

packages/ui/src/
  ├── components/bookmarks/
  │   ├── BookmarkMenu.tsx       # Ctrl+D 下拉菜单
  │   ├── BookmarkManager.tsx    # 管理对话框
  │   ├── BookmarkBar.tsx        # 工具栏
  │   ├── BookmarkItem.tsx       # 单条书签渲染
  │   └── BookmarkCategoryGroup.tsx  # 分类折叠组
  └── store/
      └── bookmarksSlice.ts      # Redux 状态管理
```

### 存储格式

```json
{
  "version": 1,
  "categories": [
    { "id": "cat-001", "name": "工作项目", "sortOrder": 0, "color": "#3b82f6" }
  ],
  "bookmarks": [
    {
      "id": "bm-001",
      "name": "Explorasa 源码",
      "path": "/Users/albert/projects/explorasa",
      "categoryId": "cat-001",
      "sortOrder": 0,
      "createdAt": 1710460800000
    }
  ],
  "showBar": false
}
```

`version` 字段用于未来的数据迁移。

---

## Alternatives Considered

1. **使用系统级收藏夹（如 macOS Finder Favorites）而非自建**：系统收藏夹 API 因平台差异较大（macOS LSSharedFileList / Windows Shell / Linux GVFS），且无法支持分类和自定义排序。自建方案确保跨平台一致性和完全的功能控制。

2. **将书签存储在 SQLite 而非 JSON 文件中**：对于书签这种数据量小（通常 < 500 条）、写入频率低的场景，JSON 文件方案更简单、可读性更好、便于手动编辑和导入导出。当书签数量达到数千级别时可考虑迁移至 SQLite。

3. **使用浏览器式书签栏替代 Ctrl+D 菜单**：浏览器式书签栏占用固定屏幕空间，对于文件管理器来说不够紧凑。我们选择以 Ctrl+D 菜单为主入口，书签栏作为可选功能让用户自行决定。

4. **基于搜索的导航替代书签**：搜索式导航（如 macOS Spotlight）适合偶发性查找，但对于固定的常用目录列表，书签的确定性和速度更优。两者互补而非替代。

---

## Risks and Concerns

| 风险                              | 影响   | 缓解措施                                              |
| --------------------------------- | ------ | ----------------------------------------------------- |
| 书签路径失效（目录被移动/删除）     | 中     | 加载时调用 `validate_bookmark_path` 标记失效条目，灰显提示 |
| `tauri-plugin-store` API 变更      | 低     | 封装存储层为独立模块，降低耦合                          |
| 大量书签导致菜单性能问题            | 低     | 分类折叠 + 搜索筛选，控制可见列表长度                    |
| 多窗口并发修改书签数据冲突          | 中     | 使用文件锁或 Tauri 事件广播实现跨窗口同步                |
| 导入的书签数据格式不兼容            | 低     | 导入时严格校验 schema，拒绝不合规数据并提示用户           |

---

## Testing Strategy

### 单元测试

- **Rust 端**：对 `bookmark_commands.rs` 中的每个命令编写测试，使用临时目录和临时 store 文件，验证 CRUD 操作的正确性、路径验证逻辑、导入导出的数据完整性
- **Redux Slice**：对 `bookmarksSlice.ts` 的每个 reducer 编写测试，验证状态变更的正确性（添加、删除、排序、分类联动删除等）

### 组件测试

- 使用 `@testing-library/react` 测试 `BookmarkMenu`：验证 Ctrl+D 触发弹出、书签列表渲染、点击跳转
- 测试 `BookmarkManager`：验证表单校验、CRUD 操作、拖拽排序
- 测试 `BookmarkBar`：验证渲染、点击跳转、显示/隐藏切换

### 集成测试

- 使用 Playwright 测试完整书签工作流：添加书签 → Ctrl+D 打开 → 选择跳转 → 管理书签 → 删除
- 测试导入/导出往返（roundtrip）一致性

### 边界场景

- 路径中包含特殊字符（空格、中文、Unicode）
- 超长路径名
- 书签指向的目录不存在时的行为
- 空书签列表时的 UI 状态
- 并发导入操作

---

## Dependencies

- **RFC-002 (Multi-Tab Support)**：书签支持"在新标签页中打开"功能，依赖标签页系统
- **RFC-003 (Keyboard Navigation)**：Ctrl+D 快捷键注册，依赖键盘快捷键系统
- **tauri-plugin-store**：`^2.x`，用于持久化书签数据
- **@dnd-kit/core**：`^6.x`，用于书签拖拽排序
- **Radix UI DropdownMenu**：书签下拉菜单基础组件
- **Radix UI Dialog**：书签管理对话框基础组件
- **uuid**：生成书签和分类的唯一 ID
