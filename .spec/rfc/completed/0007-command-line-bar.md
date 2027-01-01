# RFC-007: Command Line Bar

**Status:** Implemented

| Field       | Value                                      |
| ----------- | ------------------------------------------ |
| **RFC**     | 007                                        |
| **Title**   | Command Line Bar                           |
| **Created** | 2026-03-15                                 |
| **Author**  | Explorasa Team                              |
| **Project** | Explorasa (Total Commander Clone)           |

---

## 结案与归档（2026-03-28）/ Closure

根目录 [`ROADMAP.md`](../../ROADMAP.md) Phase 3 本 RFC 为 ✅。

| Deliverable | Code evidence |
|-------------|---------------|
| `execute_command` / `kill_process` / `open_terminal` | `apps/desktop/src-tauri/src/lib.rs`; `apps/desktop/src-tauri/src/commands/shell_commands.rs`; `apps/desktop/src/api/shell-bridge.ts` |
| 命令栏 UI | `apps/desktop/src/app/commandBarSlice.ts`; `apps/desktop/src/hooks/useCommandBar.ts`; `packages/ui/src/CommandBar.tsx`（内含 `OutputPanel`） |

**与原文清单的差异**：**无** `list_completions` 与独立 **CompletionPopup**；命令历史 **仅 Redux 内存**，**无** `tauri-plugin-store` 跨会话持久化；`useCommandBar.ts` 内部分快捷键/插入文件标注为 P1 未做者以代码注释为准。

---

## Summary

在窗口底部添加命令行输入栏，允许用户在活动面板的当前目录中直接执行 shell 命令。
支持命令历史、自动补全、快捷插入文件名/路径、输出展示面板，以及启动外部终端等能力。

---

## Context / Problem

Total Commander 在窗口底部始终显示一个命令行输入框。用户可以直接输入命令并按 Enter 执行，
当前面板的目录自动作为命令的工作目录。这是高级用户最常使用的功能之一，
它弥合了图形文件管理器和命令行终端之间的鸿沟。

Total Commander 命令行的核心特性：

- **即时命令执行**：无需切换到终端窗口，直接在文件管理器中执行命令。
- **上下文感知**：工作目录自动跟随活动面板，切换面板或目录时命令行的 cwd 同步更新。
- **快捷插入**：Ctrl+Enter 插入当前选中文件名，Ctrl+Shift+Enter 插入完整路径。
- **命令历史**：上下箭头浏览历史命令，支持增量搜索。
- **输出显示**：命令执行结果在小窗口中显示。

### 当前状态

- Explorasa 目前没有任何命令执行能力。
- Tauri v2 提供 `tauri-plugin-shell` 用于执行外部命令和打开系统应用。
- 前端有 `fileManagerSlice.ts` 管理当前目录路径，可作为命令行的工作目录来源。

### 用户场景

1. 用户在浏览 `/home/user/project` 目录时，想快速执行 `git status` 查看仓库状态。
2. 用户选中几个文件后，想用 `file *.txt` 检查文件类型。
3. 用户需要运行 `npm install` 但不想切换到终端窗口。
4. 用户想在当前目录启动一个完整的终端会话进行复杂操作。

---

## Goals

### 必须实现 (P0)

1. **命令行输入栏**
   - 位于窗口底部，始终可见（可通过设置隐藏）
   - 单行输入框，支持标准文本编辑操作
   - 按 Enter 执行命令
   - 工作目录自动跟随活动面板的当前路径
   - 显示当前工作目录标签（缩短显示，如 `~/project/src`）

2. **命令执行**
   - 在指定工作目录中执行 shell 命令
   - 捕获 stdout 和 stderr
   - 显示命令退出码
   - 支持取消/终止正在运行的命令 (Ctrl+C)

3. **命令历史**
   - 上/下箭头键浏览历史命令
   - 历史持久化存储（跨会话保留）
   - 历史列表下拉显示（最近 N 条）
   - 支持历史命令增量搜索（Ctrl+R）

4. **输出显示面板**
   - 命令执行后在输入栏上方展开输出面板
   - 显示 stdout（白色/默认色）和 stderr（红色）
   - 支持手动展开/折叠
   - 面板高度可拖拽调整
   - 支持复制输出文本
   - 自动滚动到最新输出

5. **快捷插入**
   - Ctrl+Enter：在输入框光标位置插入当前选中文件名
   - Ctrl+Shift+Enter：在输入框光标位置插入当前选中文件的完整路径
   - 选中多个文件时，插入空格分隔的文件名/路径列表

### 应该实现 (P1)

6. **Tab 自动补全**
   - 补全命令名（基于 PATH 中的可执行文件）
   - 补全文件路径（基于当前目录内容）
   - 多个匹配时显示候选列表

7. **启动外部终端**
   - 快捷键或按钮一键在当前目录打开系统终端
   - macOS: Terminal.app / iTerm2
   - Windows: Windows Terminal / cmd.exe / PowerShell
   - Linux: 检测默认终端 (gnome-terminal / konsole / xterm)

### 未来考虑 (P2)

8. **内嵌终端** — 使用 `xterm.js` 实现完整的内嵌终端模拟器
9. **命令别名** — 用户自定义命令缩写（如 `ll` → `ls -la`）
10. **命令模板** — 预设常用命令模板，支持变量替换（`%f` = 当前文件名）

---

## Proposed Solution

### 架构概览

```
┌──────────────────────────────────────────────────────────┐
│                       Frontend                            │
│                                                          │
│  ┌─────────────────────────────────────────────────┐     │
│  │ OutputPanel (可展开/折叠)                         │     │
│  │ ├── stdout 输出（默认色）                         │     │
│  │ └── stderr 输出（红色）                           │     │
│  ├─────────────────────────────────────────────────┤     │
│  │ CommandBar                                       │     │
│  │ ├── [cwd 标签] [命令输入框    ] [执行] [终端]     │     │
│  │ └── 历史下拉 / Tab 补全候选列表                   │     │
│  └─────────────────────────────────────────────────┘     │
│                                                          │
│  commandBarSlice.ts ← Redux 状态管理                     │
│          │ Tauri invoke / events                         │
├──────────┼───────────────────────────────────────────────┤
│                     Rust Backend                          │
│          │                                               │
│  shell_commands.rs                                       │
│  ├── execute_command(cmd, cwd) → 流式 stdout/stderr      │
│  ├── kill_process(pid)         → 终止运行中命令           │
│  ├── open_terminal(cwd)        → 打开系统终端             │
│  └── list_completions(prefix, cwd) → Tab 补全候选        │
│                                                          │
│  tauri-plugin-shell ← 命令执行基础设施                    │
│  tauri-plugin-store ← 历史记录持久化                      │
└──────────────────────────────────────────────────────────┘
```

### Rust 后端设计

#### 1. `execute_command` 命令

```rust
#[derive(Deserialize)]
pub struct ExecuteParams {
    pub command: String,     // 完整命令字符串（由 shell 解析）
    pub cwd: String,         // 工作目录
    pub env: Option<HashMap<String, String>>, // 额外环境变量
}

#[derive(Serialize, Clone)]
pub struct CommandOutput {
    pub stream: String,      // "stdout" | "stderr"
    pub data: String,        // 输出内容
}

#[derive(Serialize, Clone)]
pub struct CommandComplete {
    pub exit_code: Option<i32>,
    pub duration_ms: u64,    // 执行耗时（毫秒）
}
```

执行策略：
- 使用平台 shell 解析命令字符串（macOS/Linux: `sh -c "command"`，Windows: `cmd /C "command"`）。
- 通过 `std::process::Command` 创建子进程，设置工作目录和环境变量。
- stdout 和 stderr 分别通过独立线程读取，通过 Tauri Event 实时流式推送。
- 推送事件格式：`command-output` (CommandOutput) 和 `command-complete` (CommandComplete)。
- 将子进程 PID 存储在 `AppHandle` state 中，便于后续终止。

```rust
#[tauri::command]
pub async fn execute_command(
    app: AppHandle,
    params: ExecuteParams,
) -> Result<u32, String> {
    // 返回子进程 PID，前端通过事件接收输出
    let child = Command::new(shell_program())
        .args(shell_args(&params.command))
        .current_dir(&params.cwd)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;

    let pid = child.id();

    // 将 PID 注册到全局进程表
    app.state::<ProcessTable>().insert(pid, child);

    // 启动 stdout/stderr 读取线程，通过事件推送输出
    spawn_output_reader(app.clone(), pid, "stdout");
    spawn_output_reader(app.clone(), pid, "stderr");

    Ok(pid)
}
```

#### 2. `kill_process` 命令

```rust
#[tauri::command]
pub async fn kill_process(
    app: AppHandle,
    pid: u32,
) -> Result<(), String> {
    // 从全局进程表中取出并终止子进程
    app.state::<ProcessTable>()
        .kill(pid)
        .map_err(|e| e.to_string())
}
```

- `ProcessTable` 是线程安全的进程注册表（`Arc<Mutex<HashMap<u32, Child>>>`）。
- 终止时先尝试 SIGTERM，等待 3 秒后强制 SIGKILL。
- 进程完成或被终止时自动从表中移除。

#### 3. `open_terminal` 命令

```rust
#[tauri::command]
pub async fn open_terminal(cwd: String) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .args(["-a", "Terminal", &cwd])
            .spawn()
            .map_err(|e| e.to_string())?;
    }

    #[cfg(target_os = "windows")]
    {
        Command::new("cmd")
            .args(["/C", "start", "wt", "-d", &cwd])
            .spawn()
            .or_else(|_| {
                Command::new("cmd")
                    .args(["/C", "start", "cmd", "/K", &format!("cd /d {}", cwd)])
                    .spawn()
            })
            .map_err(|e| e.to_string())?;
    }

    #[cfg(target_os = "linux")]
    {
        // 尝试常见终端程序
        let terminals = ["gnome-terminal", "konsole", "xfce4-terminal", "xterm"];
        for term in &terminals {
            if Command::new(term)
                .arg(format!("--working-directory={}", cwd))
                .spawn()
                .is_ok()
            {
                return Ok(());
            }
        }
        Err("未找到可用的终端程序".to_string())
    }
}
```

#### 4. `list_completions` 命令

```rust
#[derive(Deserialize)]
pub struct CompletionParams {
    pub prefix: String,      // 当前输入的前缀
    pub cwd: String,         // 工作目录
    pub cursor_pos: usize,   // 光标在命令中的位置
}

#[derive(Serialize)]
pub struct CompletionResult {
    pub completions: Vec<String>, // 候选补全列表
    pub completion_type: String,  // "command" | "path"
}
```

补全策略：
- 如果光标在第一个 token（命令名）上，扫描 `PATH` 环境变量中的可执行文件。
- 如果光标在后续 token（参数）上，扫描当前目录下的文件/子目录。
- 候选列表按字母排序，最多返回 20 条。
- 可执行文件列表可在首次调用时缓存，减少重复扫描。

### 前端设计

#### 1. `CommandBar` 组件

```typescript
// packages/ui/src/CommandBar.tsx

interface CommandBarProps {
  cwd: string;                   // 当前工作目录
  onExecute: (cmd: string) => void;
  onOpenTerminal: () => void;
  visible: boolean;
}
```

组件结构：

```
CommandBar/
├── CommandBar.tsx          // 主容器：输入框 + 按钮
├── CommandInput.tsx        // 输入框：快捷键、历史导航、Tab 补全
├── OutputPanel.tsx         // 输出面板：stdout/stderr 渲染
├── HistoryDropdown.tsx     // 历史命令下拉列表
├── CompletionPopup.tsx     // Tab 补全候选弹出框
└── index.ts
```

#### 2. `CommandInput` 组件

```typescript
// packages/ui/src/CommandBar/CommandInput.tsx

interface CommandInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onHistoryPrev: () => void;       // ↑ 键
  onHistoryNext: () => void;       // ↓ 键
  onTabComplete: () => void;       // Tab 键
  onInsertFilename: () => void;    // Ctrl+Enter
  onInsertFullPath: () => void;    // Ctrl+Shift+Enter
  onCancel: () => void;            // Ctrl+C（命令运行中时）
  isRunning: boolean;              // 是否有命令正在运行
}
```

键盘事件处理：
- **Enter**：执行命令（如果非空）。
- **Up/Down**：浏览命令历史。
- **Tab**：触发自动补全。
- **Ctrl+C**：如果有命令运行中，终止命令；否则清空输入框。
- **Ctrl+Enter**：在光标位置插入选中文件名。
- **Ctrl+Shift+Enter**：在光标位置插入选中文件完整路径。
- **Ctrl+R**：进入历史增量搜索模式。
- **Escape**：关闭补全弹出框或历史下拉。

#### 3. `OutputPanel` 组件

```typescript
// packages/ui/src/CommandBar/OutputPanel.tsx

interface OutputPanelProps {
  lines: OutputLine[];
  expanded: boolean;
  onToggle: () => void;
  maxHeight: number;               // 最大高度（像素）
}

interface OutputLine {
  stream: 'stdout' | 'stderr';
  text: string;
  timestamp: number;
}
```

- 使用 `pre` 元素渲染输出，保留空白和换行。
- stderr 行使用红色文本 (`text-red-500`)。
- 支持 ANSI 颜色代码（使用 `ansi-to-html` npm 包转换）。
- 新命令执行时，之前的输出可折叠或清除。
- 面板高度通过拖拽分隔线调整（复用 `SplitterLayout` 组件）。

#### 4. `commandBarSlice` Redux Slice

```typescript
// apps/desktop/src/app/commandBarSlice.ts

interface CommandBarState {
  visible: boolean;                  // 命令栏是否可见
  inputValue: string;                // 当前输入值
  isRunning: boolean;                // 是否有命令运行中
  currentPid: number | null;         // 运行中命令的 PID
  outputLines: OutputLine[];         // 输出行列表
  outputExpanded: boolean;           // 输出面板是否展开
  history: string[];                 // 命令历史列表
  historyIndex: number;              // 当前历史浏览位置（-1 = 不在浏览）
  completions: string[];             // Tab 补全候选列表
  completionVisible: boolean;        // 补全弹出框是否显示
  error: string | null;
}
```

历史管理：
- 命令历史存储在 `tauri-plugin-store` 中（JSON 文件），跨会话持久化。
- 最多保留 1000 条历史记录，超出时 FIFO 淘汰最早记录。
- 重复命令不重复存储，而是将已有记录移到最新位置。
- 启动时从 store 加载历史到 Redux state。

---

## Implementation Details

### 实施检查清单

1. **Rust: 创建 `shell_commands.rs`**
   - 定义 `ProcessTable` 全局状态（线程安全进程注册表）
   - 实现 `execute_command` 命令（子进程创建 + 流式输出推送）
   - 实现 `kill_process` 命令（SIGTERM → 超时 → SIGKILL）
   - 实现 stdout/stderr 异步读取线程

2. **Rust: 实现 `open_terminal` 命令**
   - macOS / Windows / Linux 三平台适配
   - 检测可用终端程序

3. **Rust: 实现 `list_completions` 命令**
   - 命令名补全（扫描 PATH）
   - 文件路径补全（扫描 cwd）
   - 候选列表排序和限制

4. **Rust: 注册命令和状态到 `mod.rs` 和 `lib.rs`**
   - 注册 `ProcessTable` 为 Tauri managed state

5. **前端: 安装依赖**
   - `ansi-to-html`：ANSI 颜色代码转 HTML

6. **前端: 创建 `commandBarSlice.ts`**
   - 定义 state 结构
   - 实现 `executeCommand` async thunk
   - 实现事件监听器（`command-output` / `command-complete`）
   - 实现历史管理 actions（load / add / navigate）
   - 与 `tauri-plugin-store` 集成持久化历史

7. **前端: 实现 `CommandBar` 组件**
   - 主容器布局
   - cwd 标签显示
   - 执行/终端按钮

8. **前端: 实现 `CommandInput` 组件**
   - 键盘事件完整处理
   - Ctrl+Enter / Ctrl+Shift+Enter 文件名插入
   - Ctrl+R 增量搜索模式

9. **前端: 实现 `OutputPanel` 组件**
   - stdout/stderr 分色渲染
   - ANSI 颜色支持
   - 展开/折叠 + 高度拖拽

10. **前端: 实现 `HistoryDropdown` 组件**
    - 历史命令列表
    - 增量搜索过滤

11. **前端: 实现 `CompletionPopup` 组件**
    - Tab 触发的补全候选列表
    - 键盘导航选择候选项

12. **前端: 集成到主布局**
    - 在 `App.tsx` 底部渲染 `CommandBar`
    - 绑定全局快捷键（如 Ctrl+` 切换命令栏显隐）
    - 命令栏 cwd 与活动面板 currentPath 同步

13. **单元测试 & 集成测试**

---

## Alternatives Considered

### 方案 A：使用 `xterm.js` 实现完整内嵌终端

集成 `xterm.js` 提供完整的终端仿真器，支持交互式命令（如 vim、top）。

- **优点**：
  - 功能完整，支持 PTY 交互、颜色、光标移动等。
  - 用户无需切换到外部终端即可执行任何命令。
- **缺点**：
  - 实现复杂度极高：需要 PTY 后端（Rust 端使用 `portable-pty` 或 `conpty`），
    终端仿真的 WebSocket 桥接，以及前端的 `xterm.js` 集成。
  - `xterm.js` 体积较大（~300KB），增加应用包大小。
  - 与文件管理器的集成更复杂（同步 cwd、文件名插入等）。
  - Total Commander 本身也不是内嵌终端，而是简单的命令行输入。
- **结论**：P0 不采用。作为 P2 功能保留。当前阶段实现简单命令行输入栏即可满足核心需求。
  对于交互式命令，通过 `open_terminal` 启动外部终端。

### 方案 B：使用 `tauri-plugin-shell` 的 `sidecar` 模式

将 shell 作为 Tauri sidecar 进程运行，保持持久会话。

- **优点**：支持环境变量和状态在命令间保持（如 `cd` 改变工作目录后保留）。
- **缺点**：
  - sidecar 管理复杂（生命周期、异常恢复）。
  - 每次命令不再独立，状态互相影响可能导致难以调试的问题。
  - 与"每次命令在活动面板目录执行"的设计矛盾（持久 shell 的 cwd 会被 `cd` 改变）。
- **结论**：不采用。每次命令独立执行更简单可控，工作目录始终由活动面板决定。

### 方案 C：不实现命令行，仅提供"在终端中打开"

仅提供一个按钮或快捷键启动系统终端，不在应用内实现任何命令行功能。

- **优点**：实现成本极低，零维护负担。
- **缺点**：
  - 与 Total Commander 的核心体验不符。
  - 用户需要频繁在文件管理器和终端之间切换窗口。
  - 无法快速执行简单命令（如 `ls -la`、`git status`）。
- **结论**：不采用。命令行栏是 Total Commander 的核心交互特征，必须实现。
  "在终端中打开"作为补充功能保留。

---

## Risks and Concerns

1. **命令注入安全风险**
   - 风险：用户输入的命令直接传递给系统 shell 执行，可能执行危险命令（如 `rm -rf /`）。
   - 缓解：
     - 这是桌面应用，用户对自己的命令负全责（与直接使用终端无异）。
     - 不在命令中拼接未转义的变量（文件名插入时正确转义特殊字符）。
     - 对于 Ctrl+Enter 插入的文件名，使用 shell 引用包裹（`"filename with spaces"`）。
     - 不提供远程命令执行能力，仅限本机。

2. **长时间运行命令的资源管理**
   - 风险：用户执行 `yes` 或 `cat /dev/urandom` 等无限输出命令，内存持续增长。
   - 缓解：
     - 输出缓冲区设置上限（默认 10,000 行），超出时丢弃最早的行。
     - 对单次输出块大小设限（1MB），超过时截断并提示。
     - 提供明显的"终止"按钮和 Ctrl+C 快捷键。

3. **跨平台 shell 差异**
   - 风险：macOS/Linux 使用 bash/zsh，Windows 使用 cmd/PowerShell，命令语法差异大。
   - 缓解：
     - 命令行栏是透明的管道，不尝试统一跨平台命令语法。
     - 使用平台默认 shell（`$SHELL` 环境变量在 Unix，`cmd.exe` 在 Windows）。
     - 用户负责编写适合当前平台的命令。

4. **Ctrl+C 与 Tauri 快捷键冲突**
   - 风险：Ctrl+C 同时是"复制"和"终止命令"的快捷键，可能冲突。
   - 缓解：
     - 当命令正在运行且焦点在命令行输入框时，Ctrl+C 执行终止命令。
     - 当焦点在文件列表或其他区域时，Ctrl+C 执行复制操作。
     - 通过焦点状态和运行状态的组合判断决定行为。

5. **ANSI 转义码渲染复杂度**
   - 风险：命令输出中的 ANSI 转义码种类繁多（颜色、光标移动、清屏等），
     完整支持需要接近终端仿真器的能力。
   - 缓解：P0 阶段仅支持基本颜色代码（前景色/背景色/粗体/下划线），
     忽略光标移动和清屏等控制码。使用 `ansi-to-html` 库处理已支持的子集。

6. **命令历史安全性**
   - 风险：历史可能包含敏感信息（如数据库密码、API key）。
   - 缓解：
     - 历史文件存储在用户应用数据目录，遵循 OS 权限模型。
     - 未来可添加"清除历史"功能和"不记录"前缀（类似 bash 的空格前缀不记录行为）。

---

## Testing Strategy

### 单元测试

- **Rust `execute_command`**：测试简单命令执行（如 `echo hello`），验证输出和退出码。
- **Rust `kill_process`**：启动 `sleep` 命令后终止，验证进程确实被杀死。
- **Rust `open_terminal`**：在 CI 环境下 mock 测试（实际终端启动在集成测试中验证）。
- **Rust `list_completions`**：在临时目录中创建文件，验证补全结果正确性。
- **前端 `CommandInput`**：测试键盘事件处理（Enter、Up/Down、Tab、Ctrl+C、Ctrl+Enter）。
- **前端 `OutputPanel`**：测试 stdout/stderr 分色渲染、ANSI 颜色转换、自动滚动。
- **前端 `commandBarSlice`**：
  - 测试 `executeCommand` thunk 的状态流转（idle → running → complete）。
  - 测试历史管理（添加、导航、重复去重、持久化加载）。
  - 测试输出缓冲区大小限制。

### 集成测试

- **基本命令执行**：在命令栏输入 `echo hello`，按 Enter，验证输出面板显示 `hello`。
- **工作目录同步**：切换面板目录后执行 `pwd`，验证输出与面板路径一致。
- **命令终止**：执行 `sleep 60`，按 Ctrl+C，验证命令被终止且输出面板显示正确状态。
- **历史导航**：执行多条命令后，按 Up 键，验证输入框显示前一条命令。
- **文件名插入**：选中文件后按 Ctrl+Enter，验证文件名正确插入输入框。

### 跨平台测试

- macOS：验证 `sh -c` 执行和 Terminal.app 打开。
- Windows：验证 `cmd /C` 执行和 Windows Terminal / cmd.exe 打开。
- Linux：验证 `sh -c` 执行和终端程序检测。

### 边界测试

- 空命令（仅按 Enter）：不执行，不添加历史。
- 超长命令（>10,000 字符）：正常执行，不截断。
- 大量输出（>10,000 行）：旧行被丢弃，不导致内存溢出。
- 并发命令：当前命令运行中时，Enter 不响应（或排队等待）。

---

## Dependencies

| Dependency            | Type     | Notes                                             |
| --------------------- | -------- | ------------------------------------------------- |
| `tauri-plugin-shell`  | Rust     | 命令执行基础设施（已在项目依赖中）                    |
| `tauri-plugin-store`  | Rust     | 命令历史持久化存储                                  |
| `ansi-to-html`        | npm      | ANSI 转义码转 HTML 渲染                            |

### 不需要的外部依赖

- 命令输入框使用原生 `<input>` 元素 + 自定义键盘事件处理，不需要第三方输入库。
- 输出面板使用 `<pre>` + Tailwind CSS 样式，不需要额外 UI 库。
- Tab 补全由 Rust 后端提供数据，前端仅渲染候选列表。
