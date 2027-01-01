# RFC-003: Keyboard Navigation & Shortcuts

**Status:** Implemented

| 字段       | 值                                    |
| ---------- | ------------------------------------- |
| **编号**   | RFC-003                               |
| **标题**   | Keyboard Navigation & Shortcuts       |
| **阶段**   | Phase 1 — Foundation                  |
| **作者**   | Explorasa Core Team                    |
| **创建日期** | 2026-03-15                          |
| **最后更新** | 2026-03-15                          |
| **依赖**   | RFC-001（功能键触发文件操作）           |

---

## 结案与归档（2026-03-28）

根目录 [`ROADMAP.md`](../../ROADMAP.md) Phase 1 本 RFC 为 ✅。**已按仓库代码核对**。

| 交付项 | 代码证据 |
|--------|----------|
| 窗格内键盘导航、快速搜索、与文件操作键联动 | `apps/desktop/src/hooks/useKeyboardNav.ts`；`apps/desktop/src/components/FilePane.tsx` |
| 全局撤销（与 TC  parity） | **RFC-013**：`App.tsx`；`fileOpsSlice` |

**与原文的差异**：**无** `apps/desktop/src/common/keyboardMap.ts`；**无** `keyboardSlice` 与 `store.ts` 注册；未采用「`useKeyboardHandler` 在 `App.tsx` 全局挂载」的拆分方式，逻辑集中在 **`useKeyboardNav` + `FilePane`**。

---

## Summary

为 Explorasa 实现全面的**键盘驱动导航和快捷键系统**，对标 Total Commander 的键盘操作体验。Total Commander 之所以深受高级用户喜爱，很大程度上是因为几乎所有操作都可以通过键盘完成。本 RFC 涵盖：文件列表导航（方向键、翻页、Home/End）、文件选择（Space/Insert 切换、Shift+方向键范围选择）、功能键（F3-F8）、窗格切换（Tab）、快速搜索（键入字母跳转到匹配文件）以及驱动器选择（Alt+F1/F2）。

---

## Context / Problem

### 现状

当前 Explorasa 仅有最基本的鼠标交互能力——用户可以点击文件列表项、点击面包屑导航、点击设备栏。没有任何专门的键盘导航支持。这与 Total Commander 的键盘驱动理念严重不符。

### Total Commander 的键盘体验

Total Commander 的键盘系统是其灵魂。资深用户几乎不需要触碰鼠标就能完成所有文件管理操作：

- **方向键**：上/下移动光标（注意：光标 ≠ 选中，这是关键区别）
- **Enter**：进入目录 / 打开文件
- **Backspace**：返回上级目录
- **Tab**：在左右窗格间切换焦点
- **Space / Insert**：切换当前项的选中状态并下移光标
- **Shift+方向键**：扩展/收缩范围选择
- **F3**：查看文件（RFC-005）
- **F4**：编辑文件（用外部编辑器）
- **F5**：复制（RFC-001）
- **F6**：移动（RFC-001）
- **F7**：新建文件夹（RFC-001）
- **F8 / Del**：删除（RFC-001）
- **Shift+F6**：就地重命名（RFC-001）
- **Alt+F1 / Alt+F2**：左/右窗格驱动器选择
- **键入字母**：快速搜索——跳转到文件名以该字母开头的文件

### 用户期望

目标用户群体是从 Total Commander 迁移来的高级用户。他们对键盘响应的期望非常高：

- 零延迟的光标移动
- 可预测的焦点行为
- 与 Total Commander 一致的按键映射

---

## Goals

### 必须实现（P0）

1. **光标导航**：上/下方向键移动光标行，光标行有明显的视觉指示
2. **Enter 进入目录**：光标在目录项上时，Enter 进入该目录；在文件上时使用系统默认程序打开
3. **Backspace 返回上级**：返回父目录
4. **Tab 切换窗格**：Tab 键在左右窗格间切换焦点，活动窗格有明显的边框指示
5. **Home / End**：光标跳到列表首项 / 末项
6. **Page Up / Page Down**：光标上移 / 下移一个可视区域的行数
7. **Space 切换选中**：Space 键切换当前光标项的选中状态，并将光标下移一行
8. **Insert 切换选中**：行为与 Space 相同（兼容 Total Commander 习惯）
9. **Shift+上/下方向键**：范围选择——从锚点到光标之间的所有项被选中
10. **功能键绑定**：F3/F4/F5/F6/F7/F8 触发对应的文件操作（依赖 RFC-001 和未来 RFC-005）
11. **Shift+F6 就地重命名**：触发重命名编辑状态

### 应该实现（P1）

12. **快速搜索**：在文件列表处于焦点时，键入字母字符自动开启快速搜索模式，光标跳转到第一个匹配的文件名
13. **Alt+F1 / Alt+F2**：弹出左/右窗格的驱动器选择下拉菜单
14. **Ctrl+A**：全选当前目录下的所有文件（不含 `..` 上级目录项）
15. **Escape**：取消当前操作（如关闭快速搜索 overlay、取消选择）

### 可以延后（P2）

16. **自定义快捷键**：RFC-012 将提供用户自定义快捷键的能力
17. **Vim 模式**：j/k 导航、/ 搜索（作为可选插件）
18. **快捷键速查表**：F1 或 ? 弹出快捷键帮助面板

---

## Proposed Solution

### 架构设计

```
┌─────────────────────────────────────────────────────────────┐
│                     App (Root)                               │
│  ┌───────────────────────────────────────────────────────┐   │
│  │  KeyboardHandler (全局键盘事件监听)                     │   │
│  │  ┌─────────────────────────────────────┐              │   │
│  │  │  KEYBOARD_MAP                       │              │   │
│  │  │  key combo → action name            │              │   │
│  │  │  "F5" → "copyFiles"                 │              │   │
│  │  │  "Tab" → "switchPane"               │              │   │
│  │  │  "Space" → "toggleSelect"           │              │   │
│  │  └─────────────────────────────────────┘              │   │
│  │       ↓ dispatch(action)                              │   │
│  └───────┼───────────────────────────────────────────────┘   │
│          ↓                                                   │
│  ┌───────▼───────────────────────────────────────────────┐   │
│  │  keyboardSlice (Redux)                                │   │
│  │  focusedPane | cursorIndex | anchorIndex | isSearching│   │
│  └───────┬───────────────────────────────────────────────┘   │
│          ↓                                                   │
│  ┌───────▼──────┐  ┌───────────────┐                        │
│  │  FilePane L  │  │  FilePane R   │                        │
│  │  useFileList  │  │  useFileList  │                        │
│  │  Keyboard()  │  │  Keyboard()   │                        │
│  └──────────────┘  └───────────────┘                        │
└─────────────────────────────────────────────────────────────┘
```

### 核心概念：光标 vs 选择

这是本 RFC 最关键的设计决策。在 Total Commander 中：

- **光标（Cursor）**：当前焦点行，高亮显示，始终只有一个
- **选择（Selection）**：用户标记的文件集合，可以为空，也可以有多个

光标和选择是**独立的概念**。Space/Insert 在光标位置切换选中状态，但光标移动本身不改变选择。Shift+方向键是范围选择的特殊模式。

### 键盘映射常量

```typescript
const KEYBOARD_MAP: Record<string, string> = {
  'ArrowUp':          'cursorUp',
  'ArrowDown':        'cursorDown',
  'Home':             'cursorToFirst',
  'End':              'cursorToLast',
  'PageUp':           'cursorPageUp',
  'PageDown':         'cursorPageDown',
  'Enter':            'activate',
  'Backspace':        'navigateUp',
  'Tab':              'switchPane',
  'Space':            'toggleSelectAndAdvance',
  'Insert':           'toggleSelectAndAdvance',
  'Shift+ArrowUp':    'rangeSelectUp',
  'Shift+ArrowDown':  'rangeSelectDown',
  'Ctrl+a':           'selectAll',
  'Escape':           'cancelAction',
  'F3':               'viewFile',
  'F4':               'editFile',
  'F5':               'copyFiles',
  'F6':               'moveFiles',
  'F7':               'createDir',
  'F8':               'deleteFiles',
  'Delete':           'deleteFiles',
  'Shift+F6':         'renameInPlace',
  'Alt+F1':           'driveSelectLeft',
  'Alt+F2':           'driveSelectRight',
} as const;
```

**RFC-013 补充**：**Ctrl+Z** / **Cmd+Z** 在 `App.tsx` 全局注册（不在上表内）：焦点不在可编辑控件时，优先触发批量重命名撤销；否则撤销最近一次**成功完成**的**复制或移动**（统一 LIFO：`useFileOps.performFileOpUndo`；复制→回收站删除推算出的目标路径，移动→移回原父目录）。

此映射定义为独立常量，未来 RFC-012 将允许用户覆盖。

### Redux 状态设计

#### `keyboardSlice.ts`

```typescript
interface KeyboardState {
  focusedPane: 'left' | 'right';
  panes: {
    left: PaneKeyboardState;
    right: PaneKeyboardState;
  };
  quickSearch: QuickSearchState;
}

interface PaneKeyboardState {
  cursorIndex: number;          // 光标所在行索引
  anchorIndex: number | null;   // 范围选择的锚点（Shift 选择起点）
  selectedIndices: Set<number>; // 选中项的索引集合
}

interface QuickSearchState {
  isActive: boolean;            // 快速搜索是否激活
  query: string;                // 搜索文本
  paneId: 'left' | 'right';    // 搜索作用的窗格
}
```

核心 Reducers：

| Reducer               | 行为描述                                             |
| --------------------- | ---------------------------------------------------- |
| `cursorUp`            | cursorIndex 减 1（最小为 0）                          |
| `cursorDown`          | cursorIndex 加 1（最大为 entries.length - 1）          |
| `cursorToFirst`       | cursorIndex 设为 0                                    |
| `cursorToLast`        | cursorIndex 设为 entries.length - 1                   |
| `cursorPageUp`        | cursorIndex 减 pageSize（可视区域行数）                |
| `cursorPageDown`      | cursorIndex 加 pageSize                              |
| `switchPane`          | focusedPane 切换为另一侧                              |
| `toggleSelectAndAdvance` | 切换 cursorIndex 处项的选中状态，然后 cursorDown    |
| `rangeSelectUp`       | 更新 anchorIndex，选中从 anchor 到 cursor 之间的项     |
| `rangeSelectDown`     | 同上，方向相反                                        |
| `selectAll`           | 选中所有项（跳过 `..` 项）                             |
| `clearSelection`      | 清空选中集合                                          |
| `quickSearchStart`    | 激活快速搜索                                          |
| `quickSearchInput`    | 更新搜索文本，移动光标到匹配项                          |
| `quickSearchEnd`      | 关闭快速搜索                                          |

### Hook 设计

#### `useFileListKeyboard(paneId: string)`

这是每个 `FilePane` 使用的核心 hook，负责：

1. 监听该窗格是否为焦点窗格
2. 根据 `keyboardSlice` 状态计算光标行的样式
3. 确保光标移动时滚动列表，使光标行始终可见（`scrollIntoView`）
4. 在 Enter 时调用目录导航或文件打开逻辑

```typescript
function useFileListKeyboard(paneId: 'left' | 'right') {
  const dispatch = useAppDispatch();
  const { cursorIndex, selectedIndices } = useAppSelector(
    state => state.keyboard.panes[paneId]
  );
  const isFocused = useAppSelector(
    state => state.keyboard.focusedPane === paneId
  );

  const cursorRowRef = useRef<HTMLTableRowElement>(null);

  useEffect(() => {
    cursorRowRef.current?.scrollIntoView({ block: 'nearest' });
  }, [cursorIndex]);

  return { cursorIndex, selectedIndices, isFocused, cursorRowRef };
}
```

#### `useKeyboardHandler()`

挂载在 App 顶层，全局监听 `keydown` 事件：

1. 将原生 `KeyboardEvent` 转换为标准化的 key combo 字符串（如 `"Shift+ArrowUp"`）
2. 查找 `KEYBOARD_MAP` 获取 action 名称
3. 根据 action 名称 dispatch 对应的 Redux action 或调用 Tauri 命令
4. 处理字母键的快速搜索逻辑（当没有修饰键且不在输入框中时）

### 快速搜索设计

当用户在文件列表聚焦状态下开始输入字母/数字，触发快速搜索模式：

```
┌──────────────────────────────────────┐
│  FilePane                            │
│  ┌────────────────────────────────┐  │
│  │  file_a.txt                    │  │
│  │▸ document.pdf         ← 光标   │  │
│  │  image.png                     │  │
│  └────────────────────────────────┘  │
│  ┌────────────────────────────────┐  │
│  │  🔍 doc_                       │  │  ← QuickSearchOverlay
│  └────────────────────────────────┘  │
└──────────────────────────────────────┘
```

- 搜索 overlay 显示在文件列表底部
- 光标自动跳转到第一个文件名以输入文本为前缀的项
- 继续输入缩小匹配范围
- 500ms 无输入后自动关闭，或按 Escape/Enter 手动关闭
- 搜索不区分大小写

#### `QuickSearchOverlay` 组件

```typescript
interface QuickSearchOverlayProps {
  isActive: boolean;
  query: string;
  matchCount: number;
}
```

使用 `position: absolute` 定位在 FilePane 底部，半透明背景，显示搜索图标 + 当前输入 + 匹配数量。

### 焦点指示器设计

| 元素         | 焦点状态                                | 非焦点状态                   |
| ------------ | --------------------------------------- | --------------------------- |
| 窗格边框      | `ring-2 ring-blue-500`                 | `ring-1 ring-gray-300`      |
| 光标行       | `bg-blue-100 dark:bg-blue-900`         | 不显示（透明）               |
| 选中行       | `bg-blue-50 dark:bg-blue-950 font-bold`| 保持选中样式不变             |
| 光标+选中行   | `bg-blue-200 dark:bg-blue-800 font-bold`| 仅显示选中样式             |

焦点指示器的关键原则是：用户必须能一眼看出哪个窗格是活动的、光标在哪一行、哪些文件被选中。

---

## Implementation Details

### 实施检查清单

1. 定义 `KEYBOARD_MAP` 常量对象（`apps/desktop/src/common/keyboardMap.ts`）
2. 创建 `keyboardSlice.ts`，定义完整的状态类型和所有 reducers
3. 将 `keyboardSlice` 集成到 Redux store
4. 实现 `useKeyboardHandler` hook——全局 keydown 监听和 action 分发
5. 在 `App.tsx` 中挂载 `useKeyboardHandler`
6. 实现 `useFileListKeyboard` hook——光标状态、选中状态、scrollIntoView
7. 重构 `FilePane.tsx`——集成 `useFileListKeyboard`，渲染光标行和选中行样式
8. 重构 `ResizableTable`——表格行支持光标/选中样式 props
9. 实现窗格焦点指示器——活动窗格边框高亮
10. 实现 `QuickSearchOverlay` 组件
11. 实现快速搜索逻辑——字母键触发、前缀匹配、超时自动关闭
12. 实现 Enter 键行为——目录则导航，文件则调用 Tauri `open` 命令
13. 实现 Backspace 返回上级目录
14. 实现 Alt+F1/F2 驱动器选择弹窗
15. 集成功能键（F5/F6/F7/F8/Shift+F6）到 RFC-001 的文件操作（若 RFC-001 已完成）
16. 编写 `keyboardSlice` 的单元测试
17. 编写 `useFileListKeyboard` 的 hook 测试
18. 编写 `QuickSearchOverlay` 的组件测试
19. 编写 E2E 测试：键盘导航场景、Space 选择场景、Tab 切换场景

### 键盘事件处理注意事项

#### 防止浏览器默认行为

某些按键组合有浏览器默认行为（如 Backspace 导致页面后退、Space 导致页面滚动）。必须在处理这些键时调用 `event.preventDefault()`。

#### 输入框冲突

当用户焦点在输入框（如路径栏、重命名编辑框、搜索框）时，键盘快捷键不应被全局 handler 拦截。通过检测 `event.target` 是否为 `input`、`textarea` 或 `[contenteditable]` 元素来跳过处理。

#### 修饰键标准化

不同操作系统上修饰键名称不同（macOS 的 `Meta` vs Windows 的 `Ctrl`）。将键盘事件标准化为统一格式：

```typescript
function normalizeKeyCombo(event: KeyboardEvent): string {
  const parts: string[] = [];
  if (event.ctrlKey || event.metaKey) parts.push('Ctrl');
  if (event.shiftKey) parts.push('Shift');
  if (event.altKey) parts.push('Alt');
  parts.push(event.key);
  return parts.join('+');
}
```

### 性能考量

- 键盘事件监听使用被动模式（passive）处理非需要 preventDefault 的键
- cursorIndex 变化时的 scrollIntoView 使用 `requestAnimationFrame` 避免同步重排
- 快速搜索的前缀匹配对当前目录文件列表执行线性扫描——对于万级文件量仍在毫秒级完成

---

## Alternatives Considered

### 方案 A：每个 FilePane 独立监听键盘事件

每个 FilePane 组件通过 `onKeyDown` prop 处理自己的键盘事件。

- **优点**：事件作用域天然隔离到各窗格
- **缺点**：Tab 切换窗格、全局功能键等跨组件的键盘事件无法在单个窗格内处理；需要额外机制协调焦点状态
- **结论**：❌ 放弃。文件管理器的键盘交互本质上是全局性的。

### 方案 B（推荐）：全局 KeyboardHandler + Redux 状态

即本 RFC 的 Proposed Solution。

- **优点**：所有键盘逻辑集中管理，易于维护和扩展；通过 Redux 状态驱动 UI 更新，逻辑与渲染解耦；未来自定义快捷键只需替换 KEYBOARD_MAP
- **缺点**：全局 handler 需要额外逻辑排除输入框场景
- **结论**：✅ 采用。集中式管理的可维护性优势远大于边界场景处理的额外成本。

### 方案 C：使用第三方快捷键库（如 react-hotkeys-hook）

引入 `react-hotkeys-hook` 或 `mousetrap` 等库简化键盘绑定。

- **优点**：API 简洁，开箱即用
- **缺点**：引入额外依赖；对于 Explorasa 这种高度定制化的键盘需求（如光标 vs 选择的分离、快速搜索模式），第三方库的抽象反而成为限制；性能不可控
- **结论**：❌ 放弃。自定义实现更灵活，且核心代码量不大（约 200 行）。

---

## Risks and Concerns

| 风险                               | 概率 | 影响 | 缓解措施                                    |
| ---------------------------------- | ---- | ---- | ------------------------------------------- |
| 系统级快捷键冲突（如 macOS Ctrl+Space） | 中 | 中   | 使用 `navigator.platform` 检测 OS，必要时调整映射 |
| 快速搜索与输入法冲突                 | 中   | 中   | 检测 `event.isComposing`，IME 输入期间不触发快速搜索 |
| 光标和选择状态与文件列表不同步        | 低   | 高   | 目录内容变化时重置光标到安全位置（clamp 到列表范围内） |
| 高频键盘事件导致 Redux dispatch 过多  | 低   | 低   | cursorIndex 变化是简单的数值更新，Redux 处理极快    |
| 无障碍访问（Screen Reader）兼容性     | 中   | 中   | 使用适当的 ARIA 属性（`role="grid"`, `aria-activedescendant`） |

---

## Testing Strategy

### 单元测试

- `keyboardSlice`：每个 reducer 的状态转换测试
  - cursorUp 在 index=0 时不变
  - cursorDown 在最后一行时不变
  - toggleSelectAndAdvance 正确切换选中状态并移动光标
  - rangeSelectDown 从 anchorIndex 到 cursorIndex 全部选中
  - quickSearchInput 正确匹配第一个前缀文件
- `normalizeKeyCombo`：各种修饰键组合的标准化测试
- `KEYBOARD_MAP`：确保所有定义的 action 在 reducer 中有对应处理

### 组件测试

- `QuickSearchOverlay`：渲染状态、输入文本显示、匹配数量显示
- `FilePane` 键盘集成：模拟 keydown 事件 → 验证光标行样式变化
- 焦点指示器：Tab 按下后活动窗格边框样式切换

### E2E 测试（Playwright）

- 场景 1：方向键导航 → 验证光标行逐行移动
- 场景 2：Space 键选中 3 个文件 → 验证选中文件数量显示 → 按 F5 → 验证进入复制流程
- 场景 3：Tab 键切换窗格 → 验证焦点指示器从左窗格移到右窗格
- 场景 4：输入 "doc" → 验证光标跳转到 "documents" 文件 → Escape 关闭搜索
- 场景 5：Shift+方向键选择范围 → 验证连续的 5 行被选中

---

## Dependencies

### 新增依赖

无需新增任何依赖。所有键盘处理逻辑使用原生 DOM API + React hooks + Redux 实现。

### 现有依赖（无需新增）

| 包名                   | 用途                           |
| ---------------------- | ------------------------------ |
| `@reduxjs/toolkit`     | keyboardSlice 状态管理          |
| `react`                | hooks（useEffect, useRef）     |
| `@radix-ui/themes`     | 焦点指示器样式                  |
| `tailwindcss`          | 光标行和选中行样式类名           |

### RFC 依赖

- **依赖 RFC-001**：功能键（F5/F6/F7/F8/Shift+F6）需要 RFC-001 提供的文件操作命令。在 RFC-001 未完成前，这些功能键的 handler 可以先注册但 dispatch 空操作（no-op），待 RFC-001 合并后接入真实逻辑。
- **被 RFC-005 依赖**：F3 查看文件功能将在 RFC-005 中实现，但 F3 按键绑定在本 RFC 中注册。
- **被 RFC-012 依赖**：RFC-012 将扩展 `KEYBOARD_MAP` 为用户可配置。
