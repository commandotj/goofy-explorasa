# RFC-011: FTP/SFTP Client

**Status:** Implemented

| 字段       | 值                        |
| ---------- | ------------------------- |
| **编号**   | RFC-011                   |
| **标题**   | FTP/SFTP Client           |
| **作者**   | Explorasa Core Team        |
| **创建日期** | 2026-03-15              |
| **最后更新** | 2026-03-15              |

---

## 结案与归档（2026-03-28）

根目录 [`ROADMAP.md`](../../ROADMAP.md) Phase 4 本 RFC 为 ✅。

| 交付项 | 代码证据 |
|--------|----------|
| `connect_remote` / `disconnect_remote` / `list_remote_dir` / `remote_upload` / `remote_download` | `apps/desktop/src-tauri/src/lib.rs`；`apps/desktop/src-tauri/src/commands/remote_commands.rs` |
| 前端 | `apps/desktop/src/app/remoteSlice.ts`；`App.tsx` 远程连接与列表集成 |

**与原文的差异**：FXP、断点续传等若未在代码中出现，视为 **P1 / 未实现**；以 `remote_commands.rs` 与 UI 实际能力为准。

---

## Summary

实现一个内置的 FTP/SFTP 客户端，使其与 Explorasa 的双窗格界面无缝集成。远程服务器的目录将以与本地文件系统完全一致的方式呈现在面板中，用户可以像操作本地文件一样在本地与远程之间复制、移动文件，甚至在两个远程服务器之间直接传输（FXP）。所有传输操作支持断点续传、后台进度显示和排队处理。

---

## Context / Problem

### 为什么需要内置 FTP/SFTP

Total Commander 的 FTP 客户端是其最经典的功能之一——远程 FTP/SFTP 服务器在面板中呈现为普通目录，用户可以用与本地操作完全一致的方式进行文件管理。这意味着无需切换到专用的 FTP 工具（如 FileZilla、WinSCP），一切在同一个界面内完成。

对于开发者、运维人员和站长来说，这是一个高频使用场景：

- **部署代码**：将本地构建产物上传到远程服务器
- **日志分析**：从服务器下载日志文件进行本地分析
- **备份恢复**：在本地与远程之间同步文件
- **多服务器管理**：同时连接多台服务器，在它们之间传输文件

### 当前缺失

Explorasa 目前仅支持本地文件系统浏览。用户如需访问远程文件，必须使用外部工具。这破坏了"一站式文件管理"的核心体验。

### 协议覆盖范围

| 协议  | 说明                          | 端口 | 加密     |
| ----- | ----------------------------- | ---- | -------- |
| FTP   | 经典文件传输协议                | 21   | 无       |
| FTPS  | FTP over TLS（显式/隐式）       | 990  | TLS      |
| SFTP  | SSH File Transfer Protocol     | 22   | SSH      |

三者底层实现差异很大（FTP 基于 TCP 控制/数据双通道，SFTP 基于 SSH 子系统），但 Explorasa 需要在前端为用户呈现统一的体验。

---

## Goals

1. **连接 FTP、FTPS（FTP over TLS）和 SFTP 服务器**——覆盖最常见的三种远程文件传输协议
2. **远程目录以面板形式呈现**——与本地文件浏览完全一致的 UI 和交互
3. **本地与远程之间复制/移动文件**——正向和反向均支持
4. **连接管理器**——保存、编辑、删除服务器配置（主机、端口、用户名、密码/密钥、初始目录）
5. **断点续传**——网络中断后可从断点继续传输
6. **后台传输与进度显示**——传输过程中不阻塞主界面操作
7. **传输队列**——将多个文件加入队列，稍后统一处理
8. **FTP 被动/主动模式切换**——适配不同网络环境和防火墙配置
9. **SSH 密钥认证**——SFTP 支持基于 SSH 密钥的身份验证（除密码外）
10. **目录缓存**——缓存已访问的远程目录列表，加速后续导航

---

## Proposed Solution

### 架构总览

```
┌────────────────────────────────────────────────────────────┐
│                     React Frontend                         │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐ │
│  │ FilePane     │  │ Connection   │  │ TransferQueue    │ │
│  │ (local/remote│  │ Manager      │  │ (progress, retry)│ │
│  │  统一渲染)   │  │ Dialog       │  │                  │ │
│  └──────┬───────┘  └──────┬───────┘  └────────┬─────────┘ │
│         │                 │                    │           │
│─────────┼─────────────────┼────────────────────┼───────────│
│         │    Tauri IPC    │                    │           │
│─────────┼─────────────────┼────────────────────┼───────────│
│  ┌──────┴───────────────────────────────────────┴────────┐ │
│  │                 Rust Backend                           │ │
│  │  ┌─────────────────────────────────────────────────┐  │ │
│  │  │            FileSystem Trait                      │  │ │
│  │  │  ┌───────────┐ ┌───────────┐ ┌──────────────┐  │  │ │
│  │  │  │ LocalFs   │ │ FtpFs     │ │ SftpFs       │  │  │ │
│  │  │  │ (std::fs) │ │ (suppaftp)│ │ (ssh2)       │  │  │ │
│  │  │  └───────────┘ └───────────┘ └──────────────┘  │  │ │
│  │  └─────────────────────────────────────────────────┘  │ │
│  │  ┌─────────────┐  ┌───────────────┐                   │ │
│  │  │ TransferMgr │  │ CredentialMgr │                   │ │
│  │  │ (async queue│  │ (keyring)     │                   │ │
│  │  │  + progress)│  │               │                   │ │
│  │  └─────────────┘  └───────────────┘                   │ │
│  └───────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────┘
```

### Rust 后端

#### FileSystem 抽象 trait

设计统一的 `FileSystem` trait，让 `FilePane` 在前端无需关心底层是本地还是远程：

```rust
#[async_trait]
pub trait FileSystem: Send + Sync {
    async fn list_dir(&self, path: &str) -> Result<Vec<FileEntry>, FsError>;
    async fn read_file(&self, path: &str) -> Result<Vec<u8>, FsError>;
    async fn write_file(&self, path: &str, data: &[u8]) -> Result<(), FsError>;
    async fn delete(&self, path: &str) -> Result<(), FsError>;
    async fn rename(&self, from: &str, to: &str) -> Result<(), FsError>;
    async fn mkdir(&self, path: &str) -> Result<(), FsError>;
    async fn stat(&self, path: &str) -> Result<FileStat, FsError>;
}
```

三个实现：
- **`LocalFs`**：基于 `std::fs` / `tokio::fs`，封装现有的本地文件操作逻辑
- **`FtpFs`**：基于 `suppaftp` crate，支持 FTP 和 FTPS（显式/隐式 TLS）
- **`SftpFs`**：基于 `ssh2` crate，通过 SSH 通道进行文件操作

#### 连接管理与凭证存储

- 使用 `keyring` crate 将敏感信息（密码、私钥密码短语）存储到操作系统的原生密钥链中（macOS Keychain / Windows Credential Manager / Linux Secret Service）
- 非敏感配置（主机、端口、用户名、初始目录、协议类型）通过 `tauri-plugin-store` 持久化为 JSON 文件
- 每个连接配置以唯一 ID 标识，前端通过 ID 引用

#### 传输引擎

传输引擎是本 RFC 的核心模块，需要满足以下需求：

- **异步执行**：基于 `tokio` 运行时，不阻塞 UI
- **进度事件**：通过 Tauri 的 `emit` 机制向前端推送传输进度（已传输字节、总大小、速度、剩余时间）
- **断点续传**：FTP 使用 `REST` 命令，SFTP 使用 seek 定位来实现续传
- **重试逻辑**：网络错误时自动重试（指数退避，最多 3 次）
- **传输队列**：维护一个 `VecDeque<TransferTask>`，支持优先级排序、暂停/恢复
- **并发控制**：限制同时进行的传输数量（默认 2 个并发），避免连接耗尽

#### Tauri 命令

新增以下 IPC 命令：

| 命令                    | 参数                              | 返回值            | 说明                       |
| ----------------------- | --------------------------------- | ----------------- | -------------------------- |
| `remote_connect`        | connection_id, protocol           | session_id        | 建立远程连接               |
| `remote_disconnect`     | session_id                        | —                 | 断开连接                   |
| `remote_list_dir`       | session_id, path                  | Vec<FileEntry>    | 列出远程目录               |
| `remote_download`       | session_id, remote, local, resume | transfer_id       | 下载文件到本地             |
| `remote_upload`         | session_id, local, remote, resume | transfer_id       | 上传本地文件到远程         |
| `remote_mkdir`          | session_id, path                  | —                 | 创建远程目录               |
| `remote_delete`         | session_id, path                  | —                 | 删除远程文件/目录          |
| `remote_rename`         | session_id, from, to              | —                 | 重命名远程文件             |
| `transfer_queue_add`    | transfers: Vec<TransferTask>      | —                 | 批量添加到传输队列         |
| `transfer_queue_start`  | —                                 | —                 | 开始处理队列               |
| `transfer_queue_pause`  | —                                 | —                 | 暂停队列                   |
| `transfer_cancel`       | transfer_id                       | —                 | 取消指定传输               |
| `connection_save`       | ConnectionProfile                 | connection_id     | 保存连接配置               |
| `connection_list`       | —                                 | Vec<Profile>      | 获取所有保存的连接配置     |
| `connection_delete`     | connection_id                     | —                 | 删除连接配置               |

### React 前端

#### 连接管理器 `ConnectionManager.tsx`

- 使用 Radix Dialog 实现模态对话框
- 左侧为已保存的连接列表，支持搜索过滤
- 右侧为连接配置表单：协议选择（FTP/FTPS/SFTP）、主机、端口（根据协议自动填充默认值）、用户名、密码/密钥路径、初始目录、被动模式开关
- 底部操作栏：「连接」「保存」「删除」「测试连接」
- 快捷键 `Ctrl+F` 或菜单 "网络 → 连接" 触发

#### FilePane 复用

现有的 `FilePane` 组件通过 `dataSource` 抽象（即从哪里获取目录列表）来决定数据来源。引入远程文件系统后：

- `localPaneSlice` → 调用 `list_dir` Tauri 命令
- `remotePaneSlice` → 调用 `remote_list_dir` Tauri 命令

FilePane 本身不关心数据来源，只需要接收 `FileEntry[]` 并渲染。这样远程文件浏览自动获得排序、选择、右键菜单等所有已有能力。

#### 传输队列 `TransferQueue.tsx`

- 固定在窗口底部的可收起面板（类似 IDE 的终端面板）
- 列表展示：文件名、方向（↑ 上传 / ↓ 下载）、进度条、速度、剩余时间、状态
- 右键菜单：暂停、恢复、取消、重试、优先传输
- 整体控制：全部开始、全部暂停、清除已完成
- 传输完成后显示通知

#### Redux 状态管理 `remoteFsSlice.ts`

```typescript
interface RemoteFsState {
  sessions: Record<string, RemoteSession>;
  connections: ConnectionProfile[];
  transfers: TransferTask[];
  queueStatus: 'idle' | 'running' | 'paused';
}

interface RemoteSession {
  id: string;
  connectionId: string;
  protocol: 'ftp' | 'ftps' | 'sftp';
  host: string;
  connected: boolean;
  currentPath: string;
  directoryCache: Record<string, CachedDirectory>;
}

interface TransferTask {
  id: string;
  sessionId: string;
  direction: 'upload' | 'download';
  localPath: string;
  remotePath: string;
  totalBytes: number;
  transferredBytes: number;
  speed: number;
  status: 'queued' | 'active' | 'paused' | 'completed' | 'failed';
  error?: string;
  retryCount: number;
}
```

---

## Implementation Details

### 文件结构

```
apps/desktop/src-tauri/src/
├── commands/
│   ├── remote_commands.rs      # 远程连接、目录操作命令
│   ├── transfer_commands.rs    # 传输队列、上传下载命令
│   └── connection_commands.rs  # 连接配置 CRUD 命令
├── fs/
│   ├── mod.rs                  # FileSystem trait 定义
│   ├── local_fs.rs             # 本地文件系统实现
│   ├── ftp_fs.rs               # FTP/FTPS 实现
│   └── sftp_fs.rs              # SFTP 实现
├── transfer/
│   ├── engine.rs               # 传输引擎核心逻辑
│   └── queue.rs                # 传输队列管理
└── credential/
    └── manager.rs              # 凭证存储管理

apps/desktop/src/
├── features/remote/
│   ├── ConnectionManager.tsx   # 连接管理器对话框
│   ├── TransferQueue.tsx       # 传输队列面板
│   ├── remoteFsSlice.ts        # Redux 状态
│   └── hooks/
│       ├── useRemoteFs.ts      # 远程文件系统 hook
│       └── useTransfer.ts      # 传输进度监听 hook
└── features/filePane/
    └── FilePane.tsx            # 已有组件，扩展 dataSource 支持
```

### 实施检查清单

1. 定义 `FileSystem` trait 及 `FileEntry`、`FileStat` 共用类型
2. 实现 `LocalFs`——将现有 `list_dir` 等逻辑迁移到 trait 实现
3. 实现 `FtpFs`——集成 `suppaftp` crate，支持 FTP/FTPS 连接、目录列表、文件读写
4. 实现 `SftpFs`——集成 `ssh2` crate，支持 SSH 密钥和密码认证
5. 实现凭证管理模块——`keyring` crate 集成，存储/读取/删除凭证
6. 实现连接配置 CRUD 命令——`connection_save`、`connection_list`、`connection_delete`
7. 实现远程目录操作命令——`remote_connect`、`remote_list_dir`、`remote_mkdir`、`remote_delete`、`remote_rename`
8. 实现传输引擎——异步下载/上传，进度事件推送，断点续传
9. 实现传输队列——添加、启动、暂停、取消、重试、并发控制
10. 前端 `remoteFsSlice.ts`——Redux 状态定义和 reducers
11. 前端 `ConnectionManager.tsx`——连接管理器 UI
12. 前端 `FilePane` 扩展——支持 `remote` 数据源
13. 前端 `TransferQueue.tsx`——传输队列面板 UI
14. 目录缓存机制——前端 LRU 缓存 + 后端缓存失效策略
15. 集成测试——端到端测试本地-远程传输流程
16. 编写文档——README 中添加 FTP/SFTP 使用说明

---

## Alternatives Considered

### 1. 使用系统 FUSE 挂载远程文件系统

**方案**：通过 `sshfs` 或 `curlftpfs` 将远程文件系统挂载为本地目录，Explorasa 直接按本地文件系统访问。

**优点**：
- 无需在 Explorasa 中实现任何远程文件操作逻辑
- 所有现有功能自动适用于远程文件

**缺点**：
- 严重依赖操作系统支持——Windows 上 FUSE 支持有限（需要 WinFsp）
- 用户需要额外安装系统工具，增加使用门槛
- 无法控制传输进度、重试、断点续传等行为
- 延迟较高，大目录列表可能导致 UI 卡顿

**结论**：跨平台兼容性和用户体验不达标，放弃。

### 2. 集成现有 Rust FTP/SFTP 库但不做 trait 抽象

**方案**：直接在 Tauri 命令中调用 `suppaftp` 和 `ssh2`，为远程操作编写独立的 UI 组件。

**优点**：
- 实现更快，无需重构现有代码

**缺点**：
- 远程和本地的 UI 代码无法复用，维护成本高
- 未来添加新的文件系统类型（WebDAV、S3 等）时需要大量重复工作
- 违背 Explorasa "远程目录与本地目录体验一致"的核心设计目标

**结论**：短期省事但长期代价巨大，选择 `FileSystem` trait 抽象方案。

### 3. 使用 WebSocket 进行传输而非 Tauri IPC

**方案**：在 Rust 后端启动 WebSocket 服务器，前端通过 WebSocket 流式接收传输进度。

**优点**：
- 双向实时通信，进度更新更及时

**缺点**：
- Tauri 已有 `emit` 事件机制，能力上完全覆盖此场景
- 引入 WebSocket 增加了不必要的复杂度和安全考量（需要管理端口、TLS）
- 与 Tauri 架构理念不符

**结论**：Tauri 自身的事件系统已满足需求，无需额外引入 WebSocket。

---

## Risks and Concerns

| 风险                              | 影响 | 缓解措施                                                  |
| --------------------------------- | ---- | --------------------------------------------------------- |
| `suppaftp` crate 维护活跃度不足    | 中   | 评估 `async-ftp` 作为备选；关键路径编写充分测试以尽早发现兼容性问题 |
| SSH 密钥格式多样性（PEM/PPK/Ed25519）| 中   | 使用 `ssh2` 原生支持的格式，对 PPK 格式提供转换提示          |
| 大文件传输内存占用                  | 高   | 使用流式传输（streaming），分块读写而非一次性加载到内存       |
| 防火墙导致被动模式连接失败           | 中   | 提供被动/主动模式切换选项，连接失败时给出有意义的错误提示      |
| 凭证安全性                         | 高   | 使用 OS 原生密钥链存储，绝不以明文持久化密码；内存中的密码在使用后清零 |
| 远程服务器响应超时                  | 中   | 设置合理的超时时间（连接 10s、操作 30s），支持用户自定义       |
| 目录缓存过期导致数据不一致           | 低   | 缓存设置 TTL（默认 60s），提供手动刷新按钮（F5）              |

---

## Testing Strategy

### 单元测试

- **`FileSystem` trait 实现**：使用 mock FTP/SFTP 服务器（`libtest-mimic` + Docker 容器中运行的 vsftpd / OpenSSH）测试每个 trait 方法
- **传输引擎**：测试断点续传逻辑、重试退避策略、并发限制
- **凭证管理**：测试存储/读取/删除操作（使用测试用 keyring 后端）

### 集成测试

- **完整传输流程**：连接 → 列出目录 → 上传文件 → 验证远程文件存在 → 下载文件 → 比较校验和
- **断线恢复**：在传输过程中模拟网络中断，验证续传功能
- **多协议**：分别测试 FTP、FTPS、SFTP 三种协议的连接和传输

### 前端测试

- **`ConnectionManager.tsx`**：使用 `@testing-library/react` 测试表单验证、连接配置 CRUD
- **`TransferQueue.tsx`**：测试进度更新、状态切换、用户操作（暂停/恢复/取消）
- **`remoteFsSlice.ts`**：测试所有 reducers 和 async thunks

### E2E 测试

- 使用 Playwright 模拟完整的用户操作流程：打开连接管理器 → 配置连接 → 连接 → 浏览远程目录 → 复制文件到本地 → 断开连接

---

## Dependencies

### RFC 依赖

| 依赖 RFC | 关系说明                                                       |
| -------- | -------------------------------------------------------------- |
| RFC-001  | 核心文件操作——传输操作复用其复制/移动逻辑和冲突处理策略           |
| RFC-002  | 多标签页——远程连接在独立标签页中打开，标签关闭时断开连接          |

### Crate 依赖

| Crate              | 版本    | 用途                       |
| ------------------- | ------- | -------------------------- |
| `suppaftp`          | ^6      | FTP/FTPS 客户端            |
| `ssh2`              | ^0.9    | SSH/SFTP 客户端            |
| `keyring`           | ^3      | 操作系统密钥链访问          |
| `tauri-plugin-store` | ^2     | 连接配置持久化              |
| `tokio`             | ^1      | 异步运行时（已有）          |

### npm 依赖

无需新增前端依赖——所有 UI 组件基于已有的 Radix UI、TanStack Table 和 Tailwind CSS 构建。
