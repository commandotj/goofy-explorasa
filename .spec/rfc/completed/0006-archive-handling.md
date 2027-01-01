# RFC-006: Archive Handling

**Status:** Implemented

| Field       | Value                                      |
| ----------- | ------------------------------------------ |
| **RFC**     | 006                                        |
| **Title**   | Archive Handling                           |
| **Created** | 2026-03-15                                 |
| **Author**  | Explorasa Team                              |
| **Project** | Explorasa (Total Commander Clone)           |

---

## 结案与归档（2026-03-28）/ Closure

根目录 [`ROADMAP.md`](../../ROADMAP.md) Phase 2 本 RFC 为 ✅。

| Deliverable | Code evidence |
|-------------|---------------|
| `list_archive` / `extract_archive` / `compress_files` | `apps/desktop/src-tauri/src/lib.rs`; `apps/desktop/src-tauri/src/commands/archive_commands.rs`（ZIP / TAR / TAR.GZ） |

**与原文清单的差异**：**未**实现 7Z、RAR 处理器及正文中的 `SevenZHandler` / `RarHandler`；`VirtualPath` trait 等以当前 `fileManagerSlice` + 路径解析实现为准。

---

## Summary

实现归档文件的虚拟目录化处理，使用户可以像浏览普通目录一样浏览归档（ZIP、TAR、7Z 等）内部内容，
并支持从归档中提取文件、创建归档、在归档之间复制文件，以及后台打包/解包并显示进度。

---

## Context / Problem

Total Commander 的一大标志性功能是将归档文件视为"虚拟目录"：双击一个 `.zip` 文件就像进入一个普通文件夹，
用户可以在归档内部自由浏览、选择文件，然后像操作普通文件一样进行复制、移动和删除。

这种"归档透明化"设计极大地简化了用户的操作流程，无需切换到专门的压缩工具。
用户可以直接从 ZIP 中拖拽文件到普通目录，或反过来选择文件打包成归档。

### 当前状态

- Explorasa 目前没有任何归档处理能力。双击 `.zip` 文件会尝试使用系统默认应用打开。
- 文件系统操作 (`fs_commands.rs`) 仅处理真实文件路径。
- `fileManagerSlice.ts` 中的 `fetchDirectory` 仅调用 `list_dir` 获取真实目录列表。

### 核心挑战

1. **路径抽象**：需要区分"真实路径"和"归档内路径"，同时对前端保持透明。
2. **格式多样性**：需要支持多种归档格式，每种格式的 crate 接口不同。
3. **性能**：大型归档文件（数 GB）的列表和提取操作需要优化。
4. **嵌套归档**：归档内部可能还有归档（如 `.tar.gz` 内的 `.zip`）。

---

## Goals

### 必须实现 (P0)

1. **归档浏览**
   - 双击归档文件在当前面板中打开，显示归档内容列表
   - 支持在归档内部逐级浏览子目录
   - 归档内文件显示名称、大小（压缩前/压缩后）、修改日期
   - 面包屑导航正确反映归档路径（如 `/home/user/docs/archive.zip/folder/file.txt`）

2. **文件提取**
   - 从归档中复制文件到普通目录（等价于"解压"）
   - 支持选择性提取（只提取选中的文件/目录）
   - 后台执行，显示进度条（当前文件名 + 总进度百分比）
   - 支持取消提取操作

3. **归档创建**
   - 选择文件/目录后打包为归档（ZIP / TAR.GZ / 7Z）
   - 压缩级别可选（快速 / 标准 / 最佳）
   - 后台执行，显示进度条
   - 支持取消创建操作

4. **支持的格式**
   - **读写**：ZIP, TAR, TAR.GZ (TGZ), TAR.BZ2, TAR.XZ
   - **只读**：7Z, RAR

### 应该实现 (P1)

5. **归档间复制**
   - 从一个归档复制文件到另一个归档
   - 通过临时目录中转实现

6. **向已有归档添加文件**
   - 将普通文件复制到已有归档中（等价于"追加"）

### 未来考虑 (P2)

7. **嵌套归档浏览** — 浏览 `.tar.gz` 内部的 `.zip`
8. **归档密码保护** — 加密 ZIP 的创建和解密
9. **分卷归档** — 创建和合并分卷 ZIP/RAR

---

## Proposed Solution

### 架构概览

```
┌───────────────────────────────────────────────────────────┐
│                        Frontend                            │
│                                                           │
│  FilePane ──→ fetchDirectory() ──→ dispatch                │
│              (透明处理，无需区分归档/普通目录)                  │
│                                                           │
│  fileManagerSlice.ts                                      │
│  ├── fetchDirectory thunk                                 │
│  │   ├── isArchivePath? → invoke list_archive             │
│  │   └── else         → invoke list_dir                   │
│  ├── currentPath: string  ← 可能包含归档路径               │
│  └── entries: DirEntry[]  ← 归档内容与普通目录格式统一      │
│                                                           │
│  ArchiveDialog.tsx ← 创建归档时的选项对话框                 │
│  ProgressPanel.tsx ← 后台操作进度显示                       │
│            │ Tauri invoke / events                        │
├────────────┼─────────────────────────────────────────────┤
│                      Rust Backend                         │
│            │                                              │
│  VirtualPath (共享类型)                                    │
│  ├── Real(PathBuf)                                       │
│  └── Archive { archive: PathBuf, inner: String }         │
│                                                           │
│  archive_commands.rs                                      │
│  ├── list_archive(path, inner_dir)                       │
│  ├── extract_files(archive, files, dest)                 │
│  ├── create_archive(files, dest, format, level)          │
│  └── add_to_archive(archive, files)                      │
│                                                           │
│  archive_handlers/                                        │
│  ├── zip_handler.rs     ← zip crate                      │
│  ├── tar_handler.rs     ← tar + flate2/bzip2/xz2        │
│  ├── sevenz_handler.rs  ← sevenz-rust                    │
│  └── rar_handler.rs     ← unrar                          │
└───────────────────────────────────────────────────────────┘
```

### 核心设计：VirtualPath

```rust
/// 统一路径抽象：区分真实文件路径和归档内路径
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum VirtualPath {
    /// 真实文件系统路径
    Real(PathBuf),
    /// 归档内路径
    Archive {
        archive: PathBuf,   // 归档文件的真实路径
        inner: String,      // 归档内部的相对路径（空字符串 = 归档根目录）
    },
}

impl VirtualPath {
    /// 从字符串路径解析 VirtualPath
    /// 约定：路径中第一个归档扩展名之后的部分为归档内路径
    /// 例如 "/home/user/docs/test.zip/folder/file.txt"
    ///   → Archive { archive: "/home/user/docs/test.zip", inner: "folder/file.txt" }
    pub fn parse(path: &str) -> Self { /* ... */ }

    /// 判断路径是否指向归档内部
    pub fn is_archive(&self) -> bool { /* ... */ }

    /// 获取显示用的完整路径字符串
    pub fn display_path(&self) -> String { /* ... */ }
}
```

路径解析策略：
- 预定义归档扩展名集合：`.zip`, `.tar`, `.tar.gz`, `.tgz`, `.tar.bz2`, `.tar.xz`, `.7z`, `.rar`。
- 从路径字符串中找到第一个匹配的归档扩展名，之前的部分为归档文件路径，之后的部分为内部路径。
- 需要特殊处理复合扩展名（如 `.tar.gz`），确保不会将 `/path/to/foo.tar.gz/dir` 错误解析。

### Rust 后端命令设计

#### 1. `list_archive` 命令

```rust
#[derive(Deserialize)]
pub struct ListArchiveParams {
    pub archive_path: String,   // 归档文件真实路径
    pub inner_dir: String,      // 归档内子目录路径（空 = 根目录）
}

#[derive(Serialize)]
pub struct ArchiveEntry {
    pub name: String,
    pub path: String,              // 归档内完整路径
    pub size: u64,                 // 解压后大小
    pub compressed_size: u64,      // 压缩后大小
    pub is_dir: bool,
    pub modified: Option<String>,  // 某些归档格式可能不保存时间
}
```

- 根据归档文件扩展名分发到对应的 handler（ZipHandler / TarHandler / SevenZHandler / RarHandler）。
- 每个 handler 实现统一 trait：

```rust
pub trait ArchiveHandler {
    fn list(&self, archive: &Path, inner_dir: &str) -> Result<Vec<ArchiveEntry>>;
    fn extract(&self, archive: &Path, files: &[String], dest: &Path,
               progress: impl Fn(f64, &str)) -> Result<()>;
    fn create(&self, files: &[(PathBuf, String)], dest: &Path,
              level: CompressionLevel, progress: impl Fn(f64, &str)) -> Result<()>;
    fn add(&self, archive: &Path, files: &[(PathBuf, String)]) -> Result<()>;
}
```

#### 2. `extract_files` 命令

```rust
#[derive(Deserialize)]
pub struct ExtractParams {
    pub archive_path: String,
    pub files: Vec<String>,        // 要提取的归档内路径列表（空 = 全部提取）
    pub dest_dir: String,          // 目标目录
    pub overwrite: bool,           // 是否覆盖已存在文件
}
```

- 后台执行，通过 Tauri Event (`archive-progress`) 推送进度。
- 进度事件包含：当前文件名、已处理文件数、总文件数、百分比。
- 支持取消：通过 `AtomicBool` 标志位，在每个文件提取完成后检查。

#### 3. `create_archive` 命令

```rust
#[derive(Deserialize)]
pub struct CreateArchiveParams {
    pub files: Vec<String>,         // 要打包的文件/目录路径列表
    pub dest_path: String,          // 目标归档文件路径
    pub format: ArchiveFormat,      // ZIP / TAR_GZ / TAR_BZ2 / TAR_XZ / SEVEN_Z
    pub compression_level: CompressionLevel, // Fast / Normal / Best
}

#[derive(Deserialize)]
pub enum ArchiveFormat { Zip, TarGz, TarBz2, TarXz, SevenZ }

#[derive(Deserialize)]
pub enum CompressionLevel { Fast, Normal, Best }
```

### 前端设计

#### 1. `fileManagerSlice` 修改

核心变更：`fetchDirectory` thunk 根据路径类型分发不同的后端命令。

```typescript
// 归档扩展名常量集合
const ARCHIVE_EXTENSIONS = [
  '.zip', '.tar', '.tar.gz', '.tgz',
  '.tar.bz2', '.tar.xz', '.7z', '.rar',
] as const;

// 判断路径是否包含归档
const parseVirtualPath = (path: string): {
  isArchive: boolean;
  archivePath?: string;
  innerDir?: string;
} => { /* ... */ };

// fetchDirectory thunk 修改
export const fetchDirectory = createAsyncThunk(
  'fileManager/fetchDirectory',
  async (path: string) => {
    const vp = parseVirtualPath(path);
    if (vp.isArchive) {
      return invoke<ArchiveEntry[]>('list_archive', {
        archivePath: vp.archivePath,
        innerDir: vp.innerDir ?? '',
      });
    }
    return invoke<DirEntry[]>('list_dir', { path });
  }
);
```

`DirEntry` 和 `ArchiveEntry` 统一映射为前端的 `FileEntry` 类型，
`FilePane` 和 `ResizableTable` 无需任何修改即可渲染归档内容。

#### 2. `ArchiveDialog` 组件

```typescript
// apps/desktop/src/components/ArchiveDialog.tsx

interface ArchiveDialogProps {
  open: boolean;
  files: string[];               // 要打包的文件列表
  onClose: () => void;
  onConfirm: (params: CreateArchiveParams) => void;
}
```

- 归档格式选择下拉菜单。
- 压缩级别选择（快速/标准/最佳）。
- 目标路径输入（默认为当前目录 + 选中文件名 + `.zip`）。

#### 3. 进度面板

复用或扩展已有的文件操作进度组件（如果有），显示归档操作进度。
监听 `archive-progress` Tauri Event，更新进度条和当前文件名。

---

## Implementation Details

### 实施检查清单

1. **Rust: 定义 `VirtualPath` 类型**
   - 实现 `parse()`, `is_archive()`, `display_path()` 方法
   - 添加单元测试覆盖各种路径格式

2. **Rust: 定义 `ArchiveHandler` trait**
   - 统一 `list`, `extract`, `create`, `add` 接口
   - 定义错误类型

3. **Rust: 实现 `ZipHandler`**
   - 使用 `zip` crate
   - 实现列表、提取、创建、追加操作
   - 处理文件名编码（ZIP 的 UTF-8 / CP437 问题）

4. **Rust: 实现 `TarHandler`**
   - 使用 `tar` + `flate2` (gzip) / `bzip2` / `xz2` crate
   - 实现列表和提取（TAR 格式需要顺序读取）
   - 创建 TAR.GZ / TAR.BZ2 / TAR.XZ

5. **Rust: 实现 `SevenZHandler`**
   - 使用 `sevenz-rust` crate（仅读取）
   - 7Z 写入支持视 crate 能力确定

6. **Rust: 实现 `RarHandler`**
   - 使用 `unrar` crate（仅读取 + 提取）
   - RAR 为只读支持，不实现创建

7. **Rust: 创建 `archive_commands.rs`**
   - 实现 `list_archive`, `extract_files`, `create_archive`, `add_to_archive` 命令
   - 进度事件推送
   - 取消机制

8. **Rust: 注册命令到 `mod.rs` 和 `lib.rs`**

9. **前端: 修改 `fileManagerSlice.ts`**
   - 添加 `parseVirtualPath` 工具函数
   - 修改 `fetchDirectory` thunk 支持归档路径
   - 统一 `FileEntry` 类型

10. **前端: 修改 `PathBreadcrumb` 组件**
    - 正确渲染归档路径（归档文件名可用特殊图标标记）

11. **前端: 实现 `ArchiveDialog` 组件**
    - 格式选择、压缩级别、目标路径

12. **前端: 实现归档进度面板**
    - 监听 `archive-progress` 事件
    - 进度条 + 当前文件名 + 取消按钮

13. **单元测试 & 集成测试**

### Rust Cargo 依赖

```toml
[dependencies]
zip = "0.6"              # ZIP 读写
tar = "0.4"              # TAR 读写
flate2 = "1.0"           # Gzip 压缩/解压
bzip2 = "0.4"            # BZip2 压缩/解压
xz2 = "0.1"              # XZ 压缩/解压
sevenz-rust = "0.5"      # 7Z 读取
unrar = "0.5"            # RAR 读取
sha2 = "0.10"            # 哈希计算（校验用）
```

---

## Alternatives Considered

### 方案 A：使用 `libarchive` 统一处理所有格式

通过 Rust binding `compress-tools` 或 `libarchive-rs` 调用 `libarchive` C 库。

- **优点**：一个库统一处理 ZIP/TAR/7Z/RAR 等所有格式，接口一致。
- **缺点**：
  - `libarchive` 是 C 库，需要在所有目标平台预编译或动态链接，增加构建复杂度。
  - Rust binding 质量参差不齐，文档不足。
  - 与 Tauri 的跨平台打包流程集成不便。
- **结论**：不采用。使用纯 Rust crate 组合方案，每种格式使用对应的 Rust 原生 crate，
  避免 FFI 复杂性，构建和分发更简单。

### 方案 B：调用系统 zip/tar 命令行工具

通过 `std::process::Command` 调用系统自带的 `zip`、`tar`、`7z` 命令。

- **优点**：零依赖，利用系统已有工具。
- **缺点**：
  - 不同操作系统的命令参数差异大（macOS/Linux/Windows）。
  - Windows 可能没有预装 `tar` 或 `7z`。
  - 无法获得细粒度进度信息（需解析 stdout）。
  - 错误处理依赖命令行输出解析，不可靠。
- **结论**：不采用。使用 Rust crate 方案，跨平台一致性好，进度控制精确。

### 方案 C：前端 JavaScript 归档处理

使用 `jszip`（npm 包）在前端直接处理 ZIP 文件。

- **优点**：不需要 Rust 后端参与，前端独立完成。
- **缺点**：
  - JavaScript 处理大归档性能极差（需将整个文件读入 WebAssembly/JS 内存）。
  - 仅支持 ZIP 格式，无法扩展到 TAR/7Z/RAR。
  - 无法利用 Rust 的多线程和系统级 IO 性能。
- **结论**：不采用。归档处理是 CPU 和 IO 密集型任务，应在 Rust 后端执行。

---

## Risks and Concerns

1. **VirtualPath 路径解析歧义**
   - 风险：真实文件名恰好包含归档扩展名时可能误判。
     例如 `/home/user/my.zip.backup/file.txt` — 这里 `my.zip.backup` 是一个普通目录。
   - 缓解：在 `VirtualPath::parse` 中先检查路径中每个候选归档文件是否真实存在且确实是归档文件
     （通过检查 magic bytes 而非仅靠扩展名），只有确认为归档时才进入归档路径分支。

2. **ZIP 文件名编码问题**
   - 风险：ZIP 规范历史上不强制 UTF-8 编码，许多 Windows 创建的 ZIP 使用 CP437 或本地编码，
     解压后文件名可能乱码。
   - 缓解：`zip` crate 支持 `name_raw()` 获取原始字节，使用 `encoding_rs` 尝试多种编码解码。
     显示时使用最佳猜测编码，提取时允许用户选择编码。

3. **大归档性能**
   - 风险：列出包含数万文件的归档可能缓慢（特别是 TAR 格式需要顺序扫描）。
   - 缓解：
     - ZIP 有中央目录，列表操作为 O(1) 随机访问。
     - TAR 无索引，首次打开时顺序扫描并缓存目录结构（内存缓存 + 可选磁盘缓存）。
     - 加载时显示"正在读取归档..."提示。

4. **嵌套归档的复杂度**
   - 风险：`.tar.gz` 本身就是嵌套（`.tar` 被 `.gz` 包裹），更复杂的场景如 ZIP 内含 ZIP。
   - 缓解：P0 阶段只处理一级归档。`.tar.gz` 视为整体处理（`flate2` 解压 + `tar` 读取）。
     多级嵌套归档（ZIP 内 ZIP）标记为 P2 功能。

5. **RAR 和 7Z 的 crate 成熟度**
   - 风险：`unrar` 依赖系统库或内置 C 代码，跨平台编译可能出问题。
     `sevenz-rust` 可能不支持所有 7Z 压缩算法。
   - 缓解：RAR 和 7Z 设为"只读"优先级，提取失败时给出清晰错误信息并建议用户使用外部工具。
     在 CI 中对三个平台（macOS/Linux/Windows）进行编译测试。

---

## Testing Strategy

### 单元测试

- **`VirtualPath::parse`**：覆盖正常路径、归档路径、嵌套扩展名、歧义路径、Windows 路径分隔符。
- **各 `ArchiveHandler`**：使用预置测试归档文件（纳入仓库 `test-fixtures/`），
  测试 list / extract / create 的正确性。
- **前端 `parseVirtualPath`**：与 Rust 端 `VirtualPath::parse` 保持一致的解析逻辑测试。
- **前端 `fileManagerSlice`**：测试 `fetchDirectory` 在归档路径下的分发逻辑。

### 集成测试

- **归档浏览**：创建测试 ZIP 文件，双击进入，验证文件列表正确显示。
- **文件提取**：从 ZIP 中选中文件复制到真实目录，验证文件内容一致。
- **归档创建**：选中文件打包为 ZIP，再解包验证内容完整。
- **面包屑导航**：进入归档后点击面包屑各级路径，验证正确跳转。

### 跨平台测试

- 在 macOS、Windows、Linux 上分别测试编译和运行。
- 特别验证 RAR (`unrar` crate) 和 7Z (`sevenz-rust` crate) 在 Windows 上的编译。
- 测试不同编码的 ZIP 文件在各平台上的文件名显示。

---

## Dependencies

| Dependency      | Type     | Notes                                            |
| --------------- | -------- | ------------------------------------------------ |
| `zip`           | Rust     | ZIP 格式读写                                      |
| `tar`           | Rust     | TAR 格式读写                                      |
| `flate2`        | Rust     | Gzip 压缩/解压（用于 .tar.gz）                     |
| `bzip2`         | Rust     | BZip2 压缩/解压（用于 .tar.bz2）                   |
| `xz2`           | Rust     | XZ 压缩/解压（用于 .tar.xz）                       |
| `sevenz-rust`   | Rust     | 7Z 格式读取（只读）                                |
| `unrar`         | Rust     | RAR 格式读取和提取（只读）                          |
| `encoding_rs`   | Rust     | 处理 ZIP 文件名的非 UTF-8 编码                      |
| RFC-001         | RFC      | 文件操作能力（提取/创建归档时的文件复制/移动）         |

### 不需要的外部依赖

- 前端不新增 npm 包，归档所有处理逻辑在 Rust 后端完成。
- 进度展示复用已有或新建的轻量 UI 组件。
