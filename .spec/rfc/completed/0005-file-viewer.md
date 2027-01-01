# RFC-005: Built-in File Viewer (Lister)

**Status:** Implemented

| Field       | Value                                      |
| ----------- | ------------------------------------------ |
| **RFC**     | 005                                        |
| **Title**   | Built-in File Viewer (Lister)              |
| **Created** | 2026-03-15                                 |
| **Author**  | Explorasa Team                              |
| **Project** | Explorasa (Total Commander Clone)           |

---

## 结案与归档（2026-03-28）/ Closure

根目录 [`ROADMAP.md`](../../ROADMAP.md) Phase 2 本 RFC 为 ✅。

| Deliverable | Code evidence |
|-------------|---------------|
| `read_file_text` / `read_file_hex` / `get_file_metadata` / `open_with_default` | `apps/desktop/src-tauri/src/lib.rs`; `apps/desktop/src-tauri/src/commands/viewer_commands.rs`; `apps/desktop/src/api/viewer-bridge.ts` |
| 前端 | `apps/desktop/src/app/viewerSlice.ts`; `packages/ui/src/FileViewer.tsx` |

**与原文清单的差异**：实现为 **分页** `read_file_text` / `read_file_hex`，非单一 `read_file_chunk` 命名；未按正文引入 **CodeMirror 6** 全套依赖（查看器为自研/简化实现）；Quick View / Binary 等以仓库实际组件为准。

---

## Summary

为 Explorasa 实现内置文件查看器（对标 Total Commander 的 "Lister"），通过 F3 快捷键激活。
支持文本（含语法高亮）、十六进制、图片和二进制四种查看模式，以及 Ctrl+Q 快速预览面板。
大文件通过分块流式读取避免内存溢出。

---

## Context / Problem

Total Commander 的 Lister 是核心功能之一，允许用户在不启动外部编辑器的情况下快速预览文件内容。
它支持多种查看模式：

- **文本模式**：显示纯文本内容，支持自动换行和搜索。
- **十六进制模式**：以 hex dump 格式显示二进制数据，右侧附 ASCII 字符解读。
- **图片模式**：预览常见图片格式。
- **多媒体模式**：播放音视频文件（通过系统插件）。

此外，Total Commander 提供 **Quick View (Ctrl+Q)** 功能：在对面板中直接嵌入预览，
用户在当前面板选中文件时，对面板实时显示文件内容，无需打开额外窗口。

当前 Explorasa 缺乏任何文件预览能力。用户只能通过双击打开外部应用查看文件，
这在频繁浏览文件内容的场景下效率极低。

### 现有技术栈关键点

- **Rust 后端**：已有 `fs_commands.rs`，可扩展文件读取能力。
- **Tauri Asset Protocol**：可用于安全地在前端加载本地文件（图片等）。
- **前端**：React 18 + Radix UI，可使用 Dialog 或内联方式渲染查看器。

---

## Goals

### 必须实现 (P0)

1. **F3 激活文件查看器**
   - 选中文件后按 F3 打开全屏/近全屏模态查看器
   - 查看器顶部显示文件名、大小、修改时间

2. **文本查看模式**
   - 以纯文本显示文件内容
   - 语法高亮（基于文件扩展名自动检测语言）
   - 支持搜索文本 (Ctrl+F)
   - 支持跳转到指定行号
   - 支持自动换行切换

3. **十六进制查看模式**
   - 每行显示 16 字节的十六进制值
   - 右侧 ASCII 字符侧边栏（不可打印字符用 `.` 替代）
   - 地址偏移量列（左侧）
   - 支持跳转到指定偏移量

4. **图片查看模式**
   - 支持 PNG、JPEG、GIF、WebP、SVG 格式
   - 自适应缩放（fit-to-window）
   - 支持缩放和平移操作
   - 显示图片尺寸和文件大小信息

5. **大文件支持**
   - 文本模式：分块加载（每次加载 64KB），支持向上/向下翻页
   - 十六进制模式：虚拟滚动，仅渲染可见行
   - 设置查看文件大小上限警告（默认 500MB）

6. **F4 外部编辑器**
   - 按 F4 使用系统默认编辑器打开当前文件

### 应该实现 (P1)

7. **Quick View 面板 (Ctrl+Q)**
   - 将对面板切换为预览模式
   - 在当前面板中选中文件时，对面板实时显示内容
   - 再次按 Ctrl+Q 恢复普通文件列表

8. **二进制查看模式**
   - 原始字节视图（无十六进制转换）
   - 显示文件头部 magic bytes 信息
   - 文件类型识别

### 未来考虑 (P2)

9. **Markdown 渲染模式** — 渲染 Markdown 文件为格式化 HTML
10. **PDF 预览** — 使用 `pdf.js` 渲染 PDF 文件
11. **音视频预览** — 使用 HTML5 `<audio>` / `<video>` 标签

---

## Proposed Solution

### 架构概览

```
┌──────────────────────────────────────────────────────┐
│                      Frontend                         │
│                                                      │
│  FileViewer (Modal)                                  │
│  ├── ViewerToolbar     ← 模式切换、搜索、缩放控制     │
│  ├── TextViewer        ← CodeMirror 语法高亮          │
│  ├── HexViewer         ← 自定义虚拟滚动组件           │
│  ├── ImageViewer       ← <img> + Tauri asset protocol│
│  └── BinaryViewer      ← 原始字节 + magic bytes       │
│                                                      │
│  QuickViewPane                                       │
│  └── FileViewer (inline mode)                        │
│                                                      │
│  viewerSlice.ts        ← Redux 状态管理              │
│          │ Tauri invoke                              │
├──────────┼───────────────────────────────────────────┤
│                    Rust Backend                       │
│          │                                           │
│  viewer_commands.rs                                  │
│  ├── read_file_chunk()  ← 分块读取文件内容            │
│  ├── get_file_info()    ← MIME 类型检测 + 元数据      │
│  └── open_with_default()← 系统默认应用打开            │
└──────────────────────────────────────────────────────┘
```

### Rust 后端设计

#### 1. `read_file_chunk` 命令

```rust
#[derive(Deserialize)]
pub struct ReadChunkParams {
    pub path: String,
    pub offset: u64,          // 起始字节偏移
    pub length: usize,        // 读取字节数（默认 65536 = 64KB）
    pub encoding: Option<String>, // 文本编码（默认 UTF-8）
}

#[derive(Serialize)]
pub struct FileChunk {
    pub data: Vec<u8>,        // 原始字节数据（Base64 编码传输）
    pub text: Option<String>, // 尝试解码后的文本（文本模式使用）
    pub offset: u64,
    pub total_size: u64,      // 文件总大小
    pub is_eof: bool,         // 是否已到达文件末尾
}
```

- 使用 `std::fs::File` + `seek` + `read_exact` 实现随机访问读取。
- 文本解码尝试 UTF-8，失败时使用 `encoding_rs` 尝试系统编码。
- 返回原始字节（Base64）和解码文本，前端根据查看模式选择使用哪个。

#### 2. `get_file_info` 命令

```rust
#[derive(Serialize)]
pub struct FileInfo {
    pub path: String,
    pub name: String,
    pub size: u64,
    pub mime_type: String,          // MIME 类型
    pub is_text: bool,              // 是否为文本文件
    pub is_image: bool,             // 是否为图片
    pub encoding: Option<String>,   // 检测到的文件编码
    pub modified: String,           // ISO 8601 格式
    pub created: String,
    pub permissions: String,        // Unix 权限字符串
}
```

- MIME 类型检测使用 `infer` crate（基于 magic bytes）+ 文件扩展名回退。
- 文本文件判断：MIME 以 `text/` 开头，或为已知代码文件扩展名（`.rs`, `.ts`, `.json` 等）。
- 编码检测使用 `chardet` 或 `encoding_rs_io` crate 采样文件头部字节。

#### 3. `open_with_default` 命令

```rust
#[tauri::command]
pub async fn open_with_default(path: String) -> Result<(), String> {
    // 使用 tauri-plugin-shell 的 open API
    // 或 std::process::Command 调用平台特定命令
    // macOS: open, Windows: start, Linux: xdg-open
}
```

### 前端设计

#### 1. `FileViewer` 组件

```typescript
// packages/ui/src/FileViewer/FileViewer.tsx

type ViewerMode = 'text' | 'hex' | 'image' | 'binary';

interface FileViewerProps {
  filePath: string;
  inline?: boolean;       // true = Quick View 模式（内嵌面板）
  onClose?: () => void;   // modal 模式下的关闭回调
}
```

组件结构：

```
FileViewer/
├── FileViewer.tsx         // 主组件：模式切换 + 子组件渲染
├── ViewerToolbar.tsx      // 工具栏：模式选择、搜索、设置
├── TextViewer.tsx         // 文本查看：CodeMirror 集成
├── HexViewer.tsx          // 十六进制查看：虚拟滚动
├── ImageViewer.tsx        // 图片查看：缩放 + 平移
├── BinaryViewer.tsx       // 二进制查看：magic bytes
└── index.ts               // 导出
```

#### 2. `TextViewer` — 语法高亮方案

选择 **CodeMirror 6** 而非 Monaco Editor：
- CodeMirror 6 体积更小（~150KB vs Monaco ~2MB），加载更快。
- 只读查看模式下无需 Monaco 的完整编辑能力。
- CodeMirror 6 的 streaming / 大文件扩展更适合分块加载场景。

语言检测映射表基于文件扩展名（`.ts` → TypeScript, `.rs` → Rust, `.py` → Python 等），
仅按需加载对应语言包。

#### 3. `HexViewer` — 虚拟滚动

- 每行 16 字节，显示格式：`偏移量 | 十六进制值（8+8 分组）| ASCII 字符`。
- 使用虚拟滚动（仅渲染可见区域内的行），支持百万行级别的大文件。
- 实现方式：根据容器高度和行高计算可见行范围，通过 `read_file_chunk` 按需加载数据。
- 选中字节高亮：点击某字节时，十六进制值和 ASCII 字符同时高亮。

#### 4. `viewerSlice` Redux Slice

```typescript
// apps/desktop/src/app/viewerSlice.ts

interface ViewerState {
  isOpen: boolean;
  mode: ViewerMode;
  filePath: string | null;
  fileInfo: FileInfo | null;
  quickViewEnabled: boolean;   // Ctrl+Q 模式是否开启
  textContent: string | null;  // 当前加载的文本内容
  hexData: Uint8Array | null;  // 当前加载的二进制数据
  currentOffset: number;       // 当前偏移量
  searchQuery: string;         // 查看器内搜索
  error: string | null;
}
```

---

## Implementation Details

### 实施检查清单

1. **Rust: 创建 `viewer_commands.rs`**
   - 实现 `ReadChunkParams` / `FileChunk` 结构体
   - 实现 `read_file_chunk` 命令（随机访问 + 编码检测）
   - 实现 `FileInfo` 结构体和 `get_file_info` 命令（MIME 检测）
   - 实现 `open_with_default` 命令

2. **Rust: 注册命令到 `mod.rs` 和 `lib.rs`**

3. **前端: 安装 CodeMirror 6 依赖**
   - `@codemirror/view`, `@codemirror/state`, `@codemirror/language`
   - 按需加载的语言包（`@codemirror/lang-javascript`, `@codemirror/lang-rust` 等）

4. **前端: 创建 `viewerSlice.ts`**
   - 定义 state 结构
   - 创建 `openViewer` / `closeViewer` / `changeMode` actions
   - 创建 `loadFileChunk` async thunk

5. **前端: 实现 `FileViewer` 组件框架**
   - 模态对话框容器（Radix Dialog）
   - 模式切换逻辑
   - 文件信息头部

6. **前端: 实现 `TextViewer` 组件**
   - CodeMirror 6 只读编辑器
   - 语言检测 + 按需加载语言包
   - 分块加载大文件
   - Ctrl+F 文本搜索

7. **前端: 实现 `HexViewer` 组件**
   - 虚拟滚动渲染
   - 偏移量/十六进制/ASCII 三列布局
   - 字节选中高亮
   - 跳转到指定偏移量

8. **前端: 实现 `ImageViewer` 组件**
   - Tauri asset protocol 加载图片
   - 缩放 (wheel + pinch) 和平移 (drag)
   - 图片元信息显示

9. **前端: 实现 `BinaryViewer` 组件**
   - 原始字节显示
   - Magic bytes 文件类型识别

10. **前端: 实现 `QuickViewPane`**
    - Ctrl+Q 切换对面板为预览模式
    - 监听活动面板选中文件变化，实时更新预览

11. **快捷键注册**
    - F3 打开文件查看器
    - F4 外部编辑器打开
    - Ctrl+Q 切换 Quick View

12. **单元测试 & 集成测试**

---

## Alternatives Considered

### 方案 A：使用 Monaco Editor 替代 CodeMirror

Monaco Editor（VS Code 的编辑器核心）功能更全面，支持更多语言。

- **优点**：语法高亮质量极高，支持折叠、小地图等高级功能。
- **缺点**：
  - 体积过大（~2MB gzip），对于只读查看器来说功能冗余。
  - 首次加载时间长，影响 F3 快速查看的响应速度。
  - 不支持真正的流式/分块文本加载，大文件需要全量加载。
- **结论**：不采用。CodeMirror 6 在只读查看场景下体积更小、加载更快、大文件支持更好。
  如果未来需要内置编辑功能（F4 内置编辑器），可以在编辑模式中引入 Monaco。

### 方案 B：使用 highlight.js 替代 CodeMirror

highlight.js 是纯语法高亮库，不是编辑器。

- **优点**：体积最小（~30KB + 语言包），渲染简单。
- **缺点**：
  - 不支持行号显示（需要自行实现）。
  - 不支持文本搜索（需要自行实现 Ctrl+F）。
  - 不支持滚动到指定行。
  - 大文件全量渲染 DOM 节点，性能差。
- **结论**：不采用。CodeMirror 6 提供了行号、搜索、虚拟滚动等开箱即用的能力，
  综合来看更适合文件查看器场景。

### 方案 C：使用 Webview 原生渲染图片

通过 `<webview>` 标签或 iframe 加载本地文件，利用浏览器原生渲染。

- **优点**：无需额外逻辑，浏览器原生支持大量格式。
- **缺点**：
  - 安全风险：加载任意本地文件到 webview 可能带来 XSS 风险。
  - Tauri 对 webview 嵌套的支持有限。
  - 无法控制渲染行为（缩放、平移等）。
- **结论**：不采用。使用 Tauri asset protocol + `<img>` 标签加载图片，更安全可控。

---

## Risks and Concerns

1. **CodeMirror 6 与应用打包体积**
   - 风险：即使 CodeMirror 6 比 Monaco 小，所有语言包加起来仍可能较大。
   - 缓解：使用动态 `import()` 按需加载语言包，初始只打包核心和最常用语言（JS/TS/JSON/Markdown）。
     通过 Vite 的代码分割自动生成语言包 chunk。

2. **大文件文本查看的分块拼接**
   - 风险：分块加载时，行可能在 chunk 边界被截断，导致显示异常或语法高亮错误。
   - 缓解：chunk 边界对齐到行尾（在 Rust 端读取时找到最近的 `\n` 并对齐），
     保证每个 chunk 都是完整行的集合。

3. **Tauri Asset Protocol 安全性**
   - 风险：通过 asset protocol 暴露本地文件可能被恶意利用。
   - 缓解：Tauri v2 的 asset protocol 默认使用 scope 限制，
     仅允许访问用户显式选择或应用工作目录下的文件。
     在 `tauri.conf.json` 中配置适当的 scope 规则。

4. **十六进制查看器的虚拟滚动精度**
   - 风险：滚动位置与实际字节偏移量不精确对应，导致跳转偏差。
   - 缓解：使用固定行高（monospace 字体），行号直接映射到字节偏移量（`行号 × 16`）。
     滚动位置计算为 `scrollTop / rowHeight * 16`。

5. **Quick View 与面板状态冲突**
   - 风险：Ctrl+Q 将对面板切换为预览时，面板的目录状态可能丢失。
   - 缓解：Quick View 是叠加层而非替换，面板的目录状态在 Redux store 中保持不变，
     退出 Quick View 时恢复显示。

---

## Testing Strategy

### 单元测试

- **Rust `read_file_chunk`**：测试不同偏移量和长度的读取、EOF 处理、非 UTF-8 文件。
- **Rust `get_file_info`**：测试各种文件类型的 MIME 检测准确性。
- **前端 `TextViewer`**：测试语言检测映射、搜索高亮、分块加载后的内容完整性。
- **前端 `HexViewer`**：测试字节格式化、ASCII 转换、虚拟滚动范围计算。
- **前端 `viewerSlice`**：测试模式切换、loadFileChunk thunk 流程。

### 集成测试

- **F3 打开查看器**：选中不同类型文件按 F3，验证正确的默认模式。
- **模式切换**：在查看器中切换 Text → Hex → Image，验证内容正确渲染。
- **Quick View**：Ctrl+Q 激活后，切换选中文件，验证预览实时更新。

### 性能测试

- 文本模式加载 100MB 日志文件：首屏渲染 < 1s，滚动流畅无卡顿。
- 十六进制模式浏览 1GB 二进制文件：虚拟滚动帧率 ≥ 30fps。
- 图片模式加载 50MB PNG：加载 + 首次渲染 < 3s。

---

## Dependencies

| Dependency             | Type     | Notes                                               |
| ---------------------- | -------- | --------------------------------------------------- |
| `infer`                | Rust     | 基于 magic bytes 的文件类型/MIME 检测                  |
| `encoding_rs`          | Rust     | 非 UTF-8 文件编码处理                                 |
| `tauri-plugin-shell`   | Rust     | `open_with_default` 使用系统默认应用打开文件            |
| `@codemirror/view`     | npm      | CodeMirror 6 核心视图层                               |
| `@codemirror/state`    | npm      | CodeMirror 6 状态管理                                 |
| `@codemirror/language` | npm      | CodeMirror 6 语言支持框架                             |
| `@codemirror/search`   | npm      | CodeMirror 6 搜索功能                                 |

### 不需要的外部依赖

- 十六进制查看器为自定义组件，不依赖第三方 hex viewer 库。
- 图片查看使用原生 `<img>` + CSS transform，不需要额外图片库。
