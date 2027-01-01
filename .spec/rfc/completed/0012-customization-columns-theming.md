# RFC-012: Customization, Custom Columns & Theming

**Status:** Implemented

| 字段       | 值                                     |
| ---------- | -------------------------------------- |
| **编号**   | RFC-012                                |
| **标题**   | Customization, Custom Columns & Theming |
| **作者**   | Explorasa Core Team                     |
| **创建日期** | 2026-03-15                           |
| **最后更新** | 2026-03-15                           |

---

## 结案与归档（2026-03-28）

根目录 [`ROADMAP.md`](../../ROADMAP.md) Phase 4 本 RFC 为 ✅。

| 交付项 | 代码证据 |
|--------|----------|
| `load_config` / `save_config` / `reset_config` | `apps/desktop/src-tauri/src/lib.rs`；`apps/desktop/src-tauri/src/commands/config_commands.rs` |
| 前端 | `apps/desktop/src/app/configSlice.ts`；`packages/ui/src/SettingsDialog.tsx` |

**与原文的差异**：正文若提及 `tauri-plugin-store`，实际为 **config_commands** 管理的 JSON；Git 列、缩略图网格等高级项以仓库是否包含对应组件为准。

---

## Summary

实现全面的用户自定义能力，包括自定义列视图（文件属性、权限、所有者、Git 状态等）、列预设方案、基于文件类型的颜色编码、字体配置、主题系统（浅色/深色/自定义配色）、布局开关（工具栏、命令栏、状态栏、驱动器按钮、标签栏）、缩略图网格视图，以及一个统一的设置对话框。所有配置通过 JSON 文件持久化，并在运行时由 Redux 管理。

---

## Context / Problem

### 为什么可定制性至关重要

Total Commander 的用户忠诚度很大程度上来自其极高的可定制性。每个用户都能将界面调整为自己最高效的工作状态：

- **列视图**：默认只显示文件名、大小、日期，但高级用户可能需要查看文件权限（Unix）、所有者、Git 状态、EXIF 数据等
- **配色方案**：不同类型的文件用不同颜色高亮（可执行文件绿色、压缩包红色、隐藏文件灰色），让用户一眼识别文件类型
- **布局**：有些用户喜欢极简界面（隐藏工具栏和状态栏），有些用户需要所有信息一目了然
- **主题**：除了基本的浅色/深色模式，用户可能需要自定义配色以匹配其桌面环境或个人偏好

### 当前状态

Explorasa 目前已有：

- 基于 Tailwind CSS + Radix Themes 的暗色模式切换
- 基于 TanStack Table 的可调列宽表格
- 固定的列配置（名称、大小、日期、类型）

缺失的能力：

- 无法自定义显示哪些列
- 无法保存/加载列配置预设
- 无法按文件类型配置颜色
- 无法自定义字体和字号
- 无统一的设置界面
- 无用户级配置持久化
- 无缩略图/网格视图模式

---

## Goals

1. **自定义列**：用户可定义面板中显示的列——名称、大小、日期、类型、权限、所有者、扩展名、路径、自定义列
2. **列预设**：保存/加载命名的列配置方案（如"详细"、"简洁"、"开发者"）
3. **文件颜色编码**：按扩展名、通配符模式或文件属性为文件着色（如 `*.exe` → 绿色, `*.zip` → 红色, 隐藏文件 → 灰色）
4. **字体配置**：可配置字体族和字号（文件列表、路径栏、状态栏独立配置）
5. **主题系统**：浅色、深色和自定义配色方案，基于 CSS 自定义属性，支持导入/导出主题
6. **布局开关**：显示/隐藏工具栏、命令栏、状态栏、驱动器按钮栏、标签栏
7. **排序指示器和默认排序**：可配置默认排序列和排序方向
8. **行高和图标尺寸**：可调节文件列表的行高和文件图标大小
9. **设置对话框**：分类的设置 UI——外观、列、颜色、布局、快捷键
10. **配置持久化**：所有设置以 JSON 格式持久化到应用数据目录
11. **缩略图视图**：文件预览的网格视图模式，替代列表视图

---

## Proposed Solution

### 架构总览

```
┌───────────────────────────────────────────────────────────────┐
│                      React Frontend                           │
│                                                               │
│  ┌──────────────────────────────────────────────────────────┐ │
│  │                  SettingsDialog                           │ │
│  │  ┌────────┐ ┌───────────────────────────────────────┐    │ │
│  │  │Category│ │ Active Panel                          │    │ │
│  │  │Sidebar │ │ (Appearance / Columns / Colors /      │    │ │
│  │  │        │ │  Layout / Shortcuts)                   │    │ │
│  │  └────────┘ └───────────────────────────────────────┘    │ │
│  └──────────────────────────────────────────────────────────┘ │
│                                                               │
│  ┌────────────────────┐    ┌──────────────────────────────┐   │
│  │ configSlice.ts     │    │ ThemeProvider                │   │
│  │ (Redux Toolkit)    │◄──►│ (CSS 变量注入)               │   │
│  └────────┬───────────┘    └──────────────────────────────┘   │
│           │ Tauri IPC                                         │
│───────────┼───────────────────────────────────────────────────│
│  ┌────────┴───────────────────────────────────────────────┐   │
│  │                 Rust Backend                            │   │
│  │  ┌──────────────────┐  ┌─────────────────────────────┐ │   │
│  │  │ config_commands   │  │ file_info_commands          │ │   │
│  │  │ save/load/reset   │  │ get_extended_info           │ │   │
│  │  └──────────────────┘  │ (permissions, owner, git)   │ │   │
│  │                        └─────────────────────────────┘ │   │
│  └────────────────────────────────────────────────────────┘   │
└───────────────────────────────────────────────────────────────┘
```

### 列系统设计

#### ColumnConfig 类型

```typescript
interface ColumnConfig {
  id: string;
  label: string;
  accessor: string;
  width: number;
  minWidth: number;
  visible: boolean;
  sortable: boolean;
  align: 'left' | 'center' | 'right';
}

interface ColumnPreset {
  id: string;
  name: string;
  columns: ColumnConfig[];
  isBuiltIn: boolean;
}
```

内置预设：

| 预设名称 | 包含列                                  |
| -------- | --------------------------------------- |
| 默认     | 名称、大小、日期、类型                    |
| 详细     | 名称、扩展名、大小、日期、权限、所有者     |
| 简洁     | 名称、大小                               |
| 开发者   | 名称、大小、日期、权限、Git 状态           |

#### 扩展文件属性

需要 Rust 后端提供额外的文件元数据：

```rust
#[derive(Serialize)]
pub struct ExtendedFileInfo {
    pub permissions: String,     // "rwxr-xr-x" 格式
    pub owner: String,           // 文件所有者用户名
    pub group: String,           // 文件所属组
    pub inode: u64,              // inode 编号
    pub hard_links: u64,         // 硬链接数
    pub git_status: Option<String>, // "M" / "A" / "?" / "!" 等
}
```

`git_status` 通过检查文件所在 Git 仓库的 `git status --porcelain` 输出来确定，使用 `git2` crate（libgit2 的 Rust 绑定）避免依赖系统 Git 命令。

### 文件颜色编码

#### ColorRule 类型

```typescript
interface ColorRule {
  id: string;
  name: string;
  pattern: string;          // glob 模式，如 "*.exe", "*.{zip,rar,7z}"
  matchType: 'extension' | 'pattern' | 'attribute';
  attribute?: 'hidden' | 'system' | 'readonly' | 'directory' | 'symlink';
  foreground: string;       // CSS 颜色值
  background?: string;      // 可选背景色
  bold: boolean;
  italic: boolean;
  priority: number;         // 优先级，数值越大优先级越高
}
```

默认颜色规则：

| 规则名称   | 匹配模式                       | 颜色    |
| ---------- | ------------------------------ | ------- |
| 可执行文件 | `*.{exe,bat,cmd,sh,ps1}`       | #22c55e |
| 压缩包     | `*.{zip,rar,7z,tar,gz,bz2}`    | #ef4444 |
| 图片       | `*.{jpg,jpeg,png,gif,svg,webp}` | #a855f7 |
| 文档       | `*.{pdf,doc,docx,xls,xlsx}`     | #3b82f6 |
| 隐藏文件   | `attribute:hidden`              | #6b7280 |
| 目录       | `attribute:directory`           | #f59e0b |

颜色规则在前端渲染时通过 CSS 类动态应用：

```tsx
const getFileClasses = (entry: FileEntry, rules: ColorRule[]): string => {
  const matched = rules
    .filter(rule => matchesRule(entry, rule))
    .sort((a, b) => b.priority - a.priority);

  if (matched.length === 0) return '';

  const rule = matched[0];
  return cn(
    rule.bold && 'font-bold',
    rule.italic && 'italic',
  );
};
```

inline style 用于 `color` 和 `backgroundColor`，避免为每条规则生成唯一 CSS 类。

### 主题系统

#### CSS 自定义属性

所有颜色通过 CSS 自定义属性定义，在根元素上通过 `data-theme` 属性切换：

```css
:root,
[data-theme='light'] {
  --color-bg-primary: #ffffff;
  --color-bg-secondary: #f8fafc;
  --color-bg-panel: #f1f5f9;
  --color-text-primary: #0f172a;
  --color-text-secondary: #475569;
  --color-border: #e2e8f0;
  --color-accent: #3b82f6;
  --color-accent-hover: #2563eb;
  --color-selection: #dbeafe;
  --color-scrollbar: #cbd5e1;
  --color-toolbar-bg: #f8fafc;
  --color-statusbar-bg: #e2e8f0;
}

[data-theme='dark'] {
  --color-bg-primary: #0f172a;
  --color-bg-secondary: #1e293b;
  --color-bg-panel: #334155;
  --color-text-primary: #f1f5f9;
  --color-text-secondary: #94a3b8;
  --color-border: #334155;
  --color-accent: #60a5fa;
  --color-accent-hover: #93c5fd;
  --color-selection: #1e3a5f;
  --color-scrollbar: #475569;
  --color-toolbar-bg: #1e293b;
  --color-statusbar-bg: #1e293b;
}
```

自定义主题存储为 JSON 对象，包含所有 CSS 变量的键值对。应用时动态注入到 `document.documentElement.style`。

#### Theme 类型

```typescript
interface Theme {
  id: string;
  name: string;
  isBuiltIn: boolean;
  colors: Record<string, string>;
}
```

### 设置对话框 `SettingsDialog`

采用分类侧边栏 + 右侧内容区的经典布局：

| 分类     | 包含设置项                                                       |
| -------- | ---------------------------------------------------------------- |
| 外观     | 主题选择、字体族、字号、行高、图标大小、缩略图视图开关             |
| 列       | 列可见性切换、列顺序拖拽、列宽设置、列预设管理                     |
| 颜色     | 文件颜色规则列表、新增/编辑/删除规则、颜色选择器、实时预览         |
| 布局     | 工具栏显示/隐藏、命令栏显示/隐藏、状态栏显示/隐藏、驱动器栏、标签栏 |
| 快捷键   | 快捷键列表和自定义（依赖 RFC-003）                                |

对话框通过 `Ctrl+,`（macOS 为 `Cmd+,`）或菜单 "工具 → 设置" 打开。

### Redux 状态管理 `configSlice.ts`

```typescript
interface ConfigState {
  theme: {
    activeThemeId: string;
    customThemes: Theme[];
  };
  columns: {
    activePresetId: string;
    customPresets: ColumnPreset[];
  };
  colorRules: ColorRule[];
  appearance: {
    fontFamily: string;
    fontSize: number;
    rowHeight: number;
    iconSize: 'small' | 'medium' | 'large';
    viewMode: 'list' | 'thumbnails';
    thumbnailSize: number;
  };
  layout: {
    showToolbar: boolean;
    showCommandBar: boolean;
    showStatusBar: boolean;
    showDriveButtons: boolean;
    showTabs: boolean;
  };
  sorting: {
    defaultColumn: string;
    defaultDirection: 'asc' | 'desc';
  };
  isSettingsDialogOpen: boolean;
  isDirty: boolean;
}
```

### Rust 后端

#### 配置持久化

```rust
#[tauri::command]
pub async fn save_config(
    app: AppHandle,
    config: serde_json::Value,
) -> Result<(), String> {
    let config_dir = app.path().app_config_dir()
        .map_err(|e| e.to_string())?;
    let config_path = config_dir.join("explorasa-config.json");
    let json = serde_json::to_string_pretty(&config)
        .map_err(|e| e.to_string())?;
    tokio::fs::write(&config_path, json).await
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn load_config(
    app: AppHandle,
) -> Result<serde_json::Value, String> {
    let config_dir = app.path().app_config_dir()
        .map_err(|e| e.to_string())?;
    let config_path = config_dir.join("explorasa-config.json");
    if !config_path.exists() {
        return Ok(serde_json::json!({}));
    }
    let content = tokio::fs::read_to_string(&config_path).await
        .map_err(|e| e.to_string())?;
    serde_json::from_str(&content)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn reset_config(
    app: AppHandle,
) -> Result<(), String> {
    let config_dir = app.path().app_config_dir()
        .map_err(|e| e.to_string())?;
    let config_path = config_dir.join("explorasa-config.json");
    if config_path.exists() {
        tokio::fs::remove_file(&config_path).await
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}
```

#### 扩展文件信息

```rust
#[tauri::command]
pub async fn get_file_extended_info(
    path: String,
) -> Result<ExtendedFileInfo, String> {
    // Unix: 使用 std::os::unix::fs::MetadataExt
    // Windows: 使用 std::os::windows::fs::MetadataExt
    // Git: 使用 git2 crate 获取工作区状态
}
```

---

## Implementation Details

### 文件结构

```
apps/desktop/src-tauri/src/
├── commands/
│   ├── config_commands.rs       # save_config / load_config / reset_config
│   └── file_info_commands.rs    # get_file_extended_info
└── config/
    └── defaults.rs              # 默认配置值常量

apps/desktop/src/
├── features/settings/
│   ├── SettingsDialog.tsx        # 设置对话框主组件
│   ├── AppearancePanel.tsx       # 外观设置面板
│   ├── ColumnsPanel.tsx          # 列配置面板
│   ├── ColorsPanel.tsx           # 颜色规则面板
│   ├── LayoutPanel.tsx           # 布局设置面板
│   ├── ShortcutsPanel.tsx        # 快捷键设置面板（依赖 RFC-003）
│   └── components/
│       ├── ColorPicker.tsx       # 颜色选择器组件
│       ├── ColumnReorder.tsx     # 列顺序拖拽组件
│       └── ThemePreview.tsx      # 主题实时预览组件
├── features/config/
│   ├── configSlice.ts            # Redux 状态
│   ├── configDefaults.ts         # 默认配置常量
│   ├── hooks/
│   │   ├── useConfig.ts          # 配置读取 hook
│   │   ├── useTheme.ts           # 主题切换 hook
│   │   └── useColorRules.ts      # 颜色规则应用 hook
│   └── utils/
│       ├── colorMatcher.ts       # 文件颜色匹配逻辑
│       └── themeInjector.ts      # CSS 变量注入工具
├── themes/
│   ├── light.json                # 内置浅色主题
│   ├── dark.json                 # 内置深色主题
│   └── index.ts                  # 主题注册与导出
└── features/filePane/
    └── FilePane.tsx              # 扩展：动态列、颜色规则、视图模式
```

### 实施检查清单

1. 定义 `ColumnConfig`、`ColumnPreset`、`ColorRule`、`Theme` 类型
2. 实现 `configSlice.ts`——所有配置状态的 Redux slice，包含默认值
3. 实现 `configDefaults.ts`——内置预设（列预设、颜色规则、主题）
4. Rust 实现 `save_config` / `load_config` / `reset_config` 命令
5. Rust 实现 `get_file_extended_info`——Unix 权限、所有者、Git 状态
6. 实现 `ThemeProvider` 和 `themeInjector`——CSS 变量动态注入
7. 创建 `light.json` 和 `dark.json` 内置主题文件
8. 实现 `colorMatcher.ts`——根据 `ColorRule[]` 匹配文件并返回样式
9. 实现 `SettingsDialog.tsx`——主对话框骨架和分类侧边栏
10. 实现 `AppearancePanel.tsx`——主题选择、字体、行高、图标尺寸
11. 实现 `ColumnsPanel.tsx`——列可见性切换、拖拽排序、预设管理
12. 实现 `ColorsPanel.tsx`——颜色规则 CRUD、实时预览
13. 实现 `LayoutPanel.tsx`——工具栏/状态栏等显示开关
14. 实现 `ColorPicker.tsx`——基于 Radix Popover 的颜色选择器
15. 扩展 `FilePane.tsx`——动态列渲染、颜色规则应用、缩略图网格视图
16. 实现应用启动时加载配置——`load_config` → hydrate Redux store
17. 实现配置变更自动保存——debounced `save_config` 调用
18. 集成测试——设置变更 → 持久化 → 重启后恢复
19. 编写文档——README 添加自定义设置使用说明

---

## Alternatives Considered

### 1. 使用 Electron 的 `electron-store` 替代 Tauri 配置持久化

**方案**：如果使用 Electron，可以直接用 `electron-store` 管理配置。

**不适用原因**：Explorasa 基于 Tauri v2 构建，`electron-store` 不兼容。Tauri 的 `tauri-plugin-store` 提供了等效的能力，且与 Tauri 生态无缝集成。

### 2. 全局 CSS 文件替代 CSS 自定义属性

**方案**：为每个主题生成独立的完整 CSS 文件，通过替换 `<link>` 标签切换主题。

**优点**：
- 不需要 JavaScript 运行时注入

**缺点**：
- 主题切换时会有 FOUC（Flash of Unstyled Content）
- 自定义主题需要生成完整 CSS 文件，复杂度高
- 无法实现实时预览——每次变更都需要重新生成 CSS

**结论**：CSS 自定义属性是现代主题系统的标准做法，性能好，实时切换无闪烁，放弃全局 CSS 方案。

### 3. 将配置存储在 SQLite 而非 JSON 文件

**方案**：使用 `rusqlite` 将配置存储在 SQLite 数据库中。

**优点**：
- 结构化查询，适合复杂配置
- 原子性写入

**缺点**：
- 配置数据量很小（通常 < 10KB），SQLite 是重量级解决方案
- JSON 文件对用户更友好——可以手动编辑、备份、分享
- 引入额外的 crate 依赖

**结论**：JSON 文件完全满足需求，更轻量且对用户更透明。

### 4. 使用 CSS-in-JS 方案（styled-components / emotion）

**方案**：用 CSS-in-JS 库来动态生成基于配置的样式。

**优点**：
- 强大的动态样式能力

**缺点**：
- 项目已使用 Tailwind CSS，引入 CSS-in-JS 会造成两套样式方案并存
- 额外的运行时开销
- 增加包体积

**结论**：CSS 自定义属性 + Tailwind 的 `theme()` 函数已能满足所有动态样式需求，无需引入新的样式方案。

---

## Risks and Concerns

| 风险                              | 影响 | 缓解措施                                                     |
| --------------------------------- | ---- | ------------------------------------------------------------ |
| `git2` crate 编译体积较大          | 低   | `git2` 是可选功能，仅在用户启用 Git 状态列时加载               |
| 颜色规则过多导致渲染性能下降        | 中   | 颜色匹配使用预编译的 glob 模式缓存，避免每次渲染时重新编译正则   |
| 自定义主题 CSS 变量覆盖不完整       | 中   | 自定义主题必须基于内置主题扩展，未指定的变量回退到基础主题        |
| 配置文件损坏导致应用无法启动        | 高   | `load_config` 解析失败时回退到默认配置，并提示用户配置已重置     |
| 缩略图生成性能问题                 | 中   | 缩略图按需生成（仅可见区域），使用后台线程 + LRU 缓存            |
| 跨平台字体可用性差异               | 低   | 提供平台感知的默认字体列表，并在字体不可用时使用 fallback 字体   |
| 用户迁移旧版配置的兼容性           | 中   | 配置文件包含 `version` 字段，启动时检测版本差异并自动迁移        |

---

## Testing Strategy

### 单元测试

- **`configSlice.ts`**：测试所有 reducers——主题切换、列预设加载/保存/删除、颜色规则 CRUD、布局开关切换
- **`colorMatcher.ts`**：测试 glob 模式匹配逻辑——扩展名匹配、通配符匹配、属性匹配、优先级排序
- **`themeInjector.ts`**：测试 CSS 变量注入——完整主题应用、部分覆盖、回退行为
- **Rust `config_commands.rs`**：测试 JSON 序列化/反序列化、文件读写、损坏文件恢复
- **Rust `file_info_commands.rs`**：测试不同平台的文件权限解析、Git 状态获取

### 组件测试

- **`SettingsDialog.tsx`**：测试对话框打开/关闭、分类切换、设置变更
- **`ColumnsPanel.tsx`**：测试列可见性切换、拖拽排序、预设保存/加载/删除
- **`ColorsPanel.tsx`**：测试颜色规则新增/编辑/删除、实时预览
- **`AppearancePanel.tsx`**：测试主题切换、字体变更、行高调整
- **`LayoutPanel.tsx`**：测试各布局元素的显示/隐藏切换

### 集成测试

- **配置持久化闭环**：修改设置 → 保存 → 模拟重启 → 验证配置恢复正确
- **主题切换**：切换主题 → 验证所有 CSS 变量正确应用 → 验证 UI 无 FOUC
- **列配置**：调整列 → 保存预设 → 切换到其他预设 → 切回 → 验证列配置一致

### E2E 测试

- 使用 Playwright 测试完整用户流程：打开设置 → 切换主题 → 自定义列 → 添加颜色规则 → 关闭设置 → 验证文件列表正确反映所有变更
- 测试缩略图视图模式切换和渲染

---

## Dependencies

### RFC 依赖

| 依赖 RFC | 关系说明                                                     |
| -------- | ------------------------------------------------------------ |
| RFC-003  | 键盘导航——快捷键自定义复用本 RFC 的配置持久化系统和设置对话框   |

### Crate 依赖

| Crate               | 版本   | 用途                                |
| -------------------- | ------ | ----------------------------------- |
| `tauri-plugin-store` | ^2     | 配置文件持久化                       |
| `git2`               | ^0.19  | Git 仓库状态读取（自定义列用）        |
| `serde_json`         | ^1     | JSON 序列化/反序列化（已有）          |
| `tokio`              | ^1     | 异步文件操作（已有）                  |

### npm 依赖

| 包名                  | 版本   | 用途                     |
| --------------------- | ------ | ----------------------- |
| `@dnd-kit/core`       | ^6     | 列顺序拖拽排序            |
| `@dnd-kit/sortable`   | ^8     | 可排序列表组件            |
| `react-colorful`      | ^5     | 轻量级颜色选择器组件      |
