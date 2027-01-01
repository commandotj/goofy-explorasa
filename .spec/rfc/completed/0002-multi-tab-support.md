# RFC-002: Multi-Tab Support

**Status:** Implemented

| 字段       | 值                          |
| ---------- | --------------------------- |
| **编号**   | RFC-002                     |
| **标题**   | Multi-Tab Support           |
| **阶段**   | Phase 1 — Foundation        |
| **作者**   | Explorasa Core Team          |
| **创建日期** | 2026-03-15                |
| **最后更新** | 2026-03-15                |
| **依赖**   | 无                          |

---

## 结案与归档（2026-03-28）

根目录 [`ROADMAP.md`](../../ROADMAP.md) Phase 1 本 RFC 为 ✅。**已按仓库代码核对**。

| 交付项 | 代码证据 |
|--------|----------|
| `tabsSlice`、活动标签选择器 | `apps/desktop/src/app/tabsSlice.ts`；`apps/desktop/src/app/store.ts` |
| `TabBar` / 窗格集成 | `packages/ui/src/TabBar.tsx`；`apps/desktop/src/components/FilePane.tsx` |
| 会话持久化 | `apps/desktop/src/hooks/useTabPersistence.ts`；**`localStorage` 键 `explorasa-tabs-v1`** |

**与原文的差异**：**未**使用 `tauri-plugin-store`；**无** Rust 命令 `save_tabs` / `load_tabs`（持久化由前端 `localStorage` 完成）。

---

## Summary

为 Explorasa 的每个窗格引入**多标签页（Multi-Tab）**功能，复刻 Total Commander 的 Folder Tabs 特性。用户可以在同一窗格内打开多个目录标签，通过标签切换快速在不同目录间跳转，而无需反复导航。标签支持拖拽排序、中键关闭、右键上下文菜单、锁定保护和跨会话持久化。

---

## Context / Problem

### 现状

当前 Explorasa 的每个窗格只能显示一个目录。当用户需要在多个目录间切换时，必须反复使用面包屑或设备栏进行导航，操作路径冗长且容易丢失当前工作位置。

### Total Commander 的标签功能

Total Commander 的 Folder Tabs 是其最受欢迎的功能之一：

- 每个窗格顶部有一行标签栏，每个标签代表一个目录
- Ctrl+T 新建标签，Ctrl+W 关闭当前标签
- 标签可以拖拽重新排序
- 中键点击标签可快速关闭
- 右键菜单提供：关闭、关闭其他、关闭右侧、锁定、复制路径等选项
- 标签状态（打开的目录、排序方式、选中的文件）在退出时自动保存，下次启动恢复

### 用户场景

1. **项目工作**：用户同时处理多个项目目录，需要频繁切换
2. **文件整理**：从多个不同来源目录收集文件到目标目录
3. **对比参考**：打开同一项目的不同版本目录做对照

---

## Goals

### 必须实现（P0）

1. **标签栏 UI**：每个窗格顶部显示标签栏，标签显示目录名称
2. **Ctrl+T 新建标签**：在当前窗格新建标签，默认打开当前目录
3. **Ctrl+W 关闭标签**：关闭当前活动标签；最后一个标签不可关闭
4. **Ctrl+Tab / Ctrl+Shift+Tab**：切换到下一个/上一个标签
5. **点击标签切换**：点击标签栏中的标签激活对应目录
6. **中键关闭**：鼠标中键点击标签关闭该标签
7. **标签状态独立**：每个标签维护自己的路径、文件列表、滚动位置、排序方式和选中文件

### 应该实现（P1）

8. **拖拽排序**：拖拽标签重新排列顺序（使用已有的 `@dnd-kit` 库）
9. **标签上下文菜单**：右键菜单提供关闭、关闭其他、关闭右侧、复制路径选项
10. **跨会话持久化**：应用关闭时保存标签状态，启动时恢复

### 可以延后（P2）

11. **标签锁定**：锁定的标签不可关闭，图标显示锁定状态
12. **标签间拖拽文件**：将文件拖放到其他标签上以移动/复制
13. **标签颜色标记**：用户可为标签设置颜色以便区分

---

## Proposed Solution

### 数据模型设计

#### Tab 数据结构

```typescript
interface Tab {
  id: string;                    // UUID，标签唯一标识
  path: string;                  // 当前目录路径
  label: string;                 // 显示名称（通常为目录名）
  entries: FileEntry[];          // 目录内容列表
  scrollPosition: number;        // 列表滚动位置（像素）
  sortColumn: string;            // 排序列标识
  sortDirection: 'asc' | 'desc'; // 排序方向
  selectedItems: Set<string>;    // 选中文件的路径集合
  isLocked: boolean;             // 是否锁定
}
```

#### Pane 状态扩展

```typescript
interface PaneState {
  tabs: Tab[];                   // 标签列表
  activeTabIndex: number;        // 当前活动标签索引
}
```

现有的 `fileManagerSlice` 中每个窗格的状态将从"单一目录"升级为"标签数组"。当前活动标签的 `path` 和 `entries` 即为窗格显示的内容。

### 架构设计

```
┌──────────────────────────────────────────────────────────────┐
│                        FilePane                               │
│  ┌────────────────────────────────────────────────────────┐   │
│  │  TabBar                                                │   │
│  │  ┌─────┐ ┌─────┐ ┌─────┐ ┌───┐                       │   │
│  │  │ src │ │ docs│ │ test│ │ + │  ← DndContext 包裹      │   │
│  │  └─────┘ └─────┘ └─────┘ └───┘                       │   │
│  └────────────────────────────────────────────────────────┘   │
│  ┌────────────────────────────────────────────────────────┐   │
│  │  PathBreadcrumb (当前活动标签的路径)                     │   │
│  └────────────────────────────────────────────────────────┘   │
│  ┌────────────────────────────────────────────────────────┐   │
│  │  ResizableTable (当前活动标签的文件列表)                  │   │
│  └────────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────┘
```

### Redux 状态管理

#### 新增 `tabsSlice.ts`

在 `apps/desktop/src/app/` 下新建 `tabsSlice.ts`，或将标签逻辑整合到现有的 `fileManagerSlice.ts` 中。考虑到关注点分离，推荐独立 slice。

核心 Actions：

| Action            | Payload                           | 说明                     |
| ----------------- | --------------------------------- | ------------------------ |
| `addTab`          | `{ paneId, path? }`              | 新建标签                  |
| `closeTab`        | `{ paneId, tabIndex }`           | 关闭指定标签              |
| `setActiveTab`    | `{ paneId, tabIndex }`           | 切换活动标签              |
| `reorderTabs`     | `{ paneId, fromIndex, toIndex }` | 拖拽排序                  |
| `updateTabPath`   | `{ paneId, tabIndex, path }`     | 更新标签路径（导航时）     |
| `updateTabEntries`| `{ paneId, tabIndex, entries }`  | 更新标签文件列表           |
| `updateTabScroll` | `{ paneId, tabIndex, position }` | 保存滚动位置              |
| `updateTabSort`   | `{ paneId, tabIndex, column, direction }` | 更新排序状态   |
| `toggleTabLock`   | `{ paneId, tabIndex }`           | 切换锁定状态              |
| `restoreTabs`     | `{ leftPaneTabs, rightPaneTabs }`| 从持久化存储恢复标签      |

#### Selector 设计

```typescript
const selectActiveTab = (state: RootState, paneId: string): Tab =>
  state.tabs[paneId].tabs[state.tabs[paneId].activeTabIndex];

const selectTabCount = (state: RootState, paneId: string): number =>
  state.tabs[paneId].tabs.length;
```

### UI 组件设计

#### `TabBar` 组件（`packages/ui/src/TabBar.tsx`）

- 接收 `tabs: Tab[]`、`activeIndex: number` 和回调 props
- 使用 `@dnd-kit/sortable` 实现拖拽排序
- 每个标签项为 `TabItem` 子组件
- 末尾有"+"按钮用于新建标签
- 当标签过多时，显示左右滚动箭头
- 标签栏高度固定（32px），不影响文件列表区域

#### `TabItem` 子组件

- 显示目录名图标 + 标签文字
- 锁定标签显示锁图标
- 激活状态高亮（Tailwind CSS `bg-accent` / `border-b-2`）
- 鼠标悬停显示完整路径 tooltip
- 中键点击事件处理（`onAuxClick`，`button === 1`）
- 右键触发 Radix UI DropdownMenu

#### 标签上下文菜单

使用 `@radix-ui/react-dropdown-menu` 构建，菜单项：

| 菜单项           | 快捷键           | 动作                   |
| ---------------- | ---------------- | ---------------------- |
| 关闭标签          | Ctrl+W          | 关闭当前标签            |
| 关闭其他标签      | —               | 关闭除当前以外的标签     |
| 关闭右侧标签      | —               | 关闭当前标签右侧的所有   |
| 锁定/解锁标签     | —               | 切换锁定状态            |
| 复制路径          | —               | 将路径复制到剪贴板       |

### 持久化方案

使用 `tauri-plugin-store` 在应用数据目录下创建 `tabs.json` 文件：

```json
{
  "leftPane": {
    "tabs": [
      { "path": "/Users/user/Documents", "sortColumn": "name", "sortDirection": "asc", "isLocked": false },
      { "path": "/Users/user/Downloads", "sortColumn": "modified", "sortDirection": "desc", "isLocked": true }
    ],
    "activeTabIndex": 0
  },
  "rightPane": {
    "tabs": [
      { "path": "/Users/user/Desktop", "sortColumn": "name", "sortDirection": "asc", "isLocked": false }
    ],
    "activeTabIndex": 0
  }
}
```

持久化仅保存路径、排序和锁定状态。文件列表（`entries`）、滚动位置和选中状态不持久化——启动时重新从 Rust 后端加载目录内容。

#### Rust 命令

| 命令           | 参数                | 返回值                 |
| -------------- | ------------------- | ---------------------- |
| `save_tabs`    | `data: TabsJson`    | `Result<(), String>`   |
| `load_tabs`    | —                   | `Result<TabsJson, String>` |

---

## Implementation Details

### 实施检查清单

1. 设计并创建 `tabsSlice.ts`，定义完整的 Tab 和 PaneState 类型
2. 实现所有 tab actions 和 reducers（addTab、closeTab、setActiveTab、reorderTabs 等）
3. 编写 selector 函数（selectActiveTab、selectTabCount 等）
4. 重构 `fileManagerSlice.ts`，将单目录状态迁移为通过 tabsSlice 间接获取
5. 创建 `TabBar.tsx` 组件（`packages/ui/src/TabBar.tsx`）
6. 创建 `TabItem.tsx` 子组件，集成 `@dnd-kit/sortable`
7. 实现标签上下文菜单（Radix UI DropdownMenu）
8. 集成到 `FilePane.tsx`——在面包屑上方插入 TabBar
9. 绑定全局键盘快捷键：Ctrl+T、Ctrl+W、Ctrl+Tab、Ctrl+Shift+Tab
10. 添加 `tauri-plugin-store` 依赖，创建 Rust 端 `save_tabs` / `load_tabs` 命令
11. 在应用启动流程中加载持久化标签，退出时保存
12. 处理标签过多时的溢出滚动（标签栏左右箭头或横向滚动）
13. 编写 Redux slice 单元测试
14. 编写 TabBar 和 TabItem 组件测试
15. 编写 E2E 测试：创建标签 → 切换标签 → 关闭标签 → 重启后恢复

### 与现有代码的集成

目前 `FilePane` 组件直接从 `fileManagerSlice` 获取路径和文件列表。引入标签后，需要将数据源切换为 `tabsSlice` 的 `selectActiveTab`：

```typescript
// 迁移前
const currentPath = useAppSelector(state => state.fileManager.panes[paneId].path);

// 迁移后
const activeTab = useAppSelector(state => selectActiveTab(state, paneId));
const currentPath = activeTab.path;
```

这是一次**向后兼容的渐进式迁移**——默认每个窗格初始化一个标签，UI 行为与迁移前完全一致。

---

## Alternatives Considered

### 方案 A：在 fileManagerSlice 中内嵌标签逻辑

将标签数组直接放在现有的 `fileManagerSlice` 中。

- **优点**：减少一个 slice，状态访问路径更短
- **缺点**：`fileManagerSlice` 已经较为复杂，再加入标签逻辑会使其膨胀；关注点混合导致维护困难
- **结论**：❌ 放弃。关注点分离的收益大于额外一层间接访问的成本。

### 方案 B（推荐）：独立 `tabsSlice` + selector 桥接

即本 RFC 的 Proposed Solution。

- **优点**：关注点清晰分离，单一职责；tabsSlice 可独立测试；未来扩展（如标签分组）更容易
- **缺点**：需要在 FilePane 中改变数据源的引用方式
- **结论**：✅ 采用。

### 方案 C：使用 React Context 而非 Redux

每个 Pane 用 Context Provider 管理自己的标签状态。

- **优点**：状态天然隔离到各窗格
- **缺点**：失去 Redux DevTools 的调试能力；持久化需要额外机制；不同窗格间的联动（如拖拽标签到另一窗格）实现更复杂
- **结论**：❌ 放弃。全局 Redux store 更适合需要持久化和跨组件通信的场景。

---

## Risks and Concerns

| 风险                           | 概率 | 影响 | 缓解措施                                      |
| ------------------------------ | ---- | ---- | --------------------------------------------- |
| 标签过多导致栏溢出              | 高   | 低   | 实现横向滚动 + 箭头导航，或标签最大宽度递减     |
| 大量标签的目录内容同时缓存占用内存 | 中 | 中   | 仅缓存活动标签的文件列表，非活动标签切换时重新加载 |
| fileManagerSlice 重构的回归风险  | 中   | 高   | 先编写充分的现有功能测试，再进行重构             |
| dnd-kit 版本与现有依赖的兼容性   | 低   | 中   | 使用已锁定的 dnd-kit 版本（已在 package.json 中） |
| 持久化数据格式变更的向前兼容     | 低   | 中   | `tabs.json` 使用版本字段，迁移时检测并升级格式   |

---

## Testing Strategy

### Redux 单元测试

- `tabsSlice` 的每个 reducer：addTab 默认行为、closeTab 边界条件（最后一个标签不可关闭）、reorderTabs 索引更新、restoreTabs 数据格式校验
- Selector 的输出正确性

### React 组件测试

- `TabBar`：渲染正确数量的标签、点击切换活动标签、拖拽排序后回调被正确调用
- `TabItem`：激活状态样式、锁定图标显示、中键关闭事件、右键菜单渲染
- `FilePane` 集成测试：标签切换后路径和文件列表更新

### E2E 测试（Playwright）

- 场景 1：Ctrl+T 新建标签 → 验证标签栏新增一项 → 导航到其他目录 → 切回第一个标签 → 验证路径恢复
- 场景 2：打开 3 个标签 → Ctrl+W 关闭中间标签 → 验证活动标签自动切到相邻标签
- 场景 3：退出应用 → 重新启动 → 验证标签数量和路径与退出前一致

---

## Dependencies

### 新增依赖

| 包名                      | 版本          | 用途                            |
| ------------------------- | ------------- | ------------------------------- |
| `tauri-plugin-store`      | `^2`          | Tauri 端持久化存储，保存标签状态  |

### 现有依赖（无需新增）

| 包名                     | 用途                              |
| ------------------------ | --------------------------------- |
| `@dnd-kit/core`          | 拖拽排序的核心库                   |
| `@dnd-kit/sortable`      | 可排序列表封装                     |
| `@radix-ui/react-dropdown-menu` | 标签右键上下文菜单           |
| `@reduxjs/toolkit`       | 标签状态管理                       |

### RFC 依赖

- 本 RFC 无前置 RFC 依赖
- RFC-008（Bookmarks）依赖本 RFC 的标签基础设施
- RFC-011（FTP/SFTP）依赖本 RFC 以支持远程目录标签
