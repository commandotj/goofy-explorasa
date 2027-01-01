# RFC-017: Search & Duplicate Finder（可执行版）

**Status:** Draft

| 字段         | 值                                      |
| ------------ | --------------------------------------- |
| **编号**     | RFC-017                                 |
| **标题**     | Search & Duplicate Finder               |
| **阶段**     | Phase 6 — TC Parity Closure             |
| **作者**     | Explorasa Core Team                     |
| **创建日期** | 2026-07-24                              |
| **最后更新** | 2026-07-31（可执行细化：切片/门禁/测试计划） |
| **依赖**     | RFC-004、RFC-006、RFC-015、RFC-019（V3 `list_vfs`）、RFC-023（删除撤销） |

---

## Review Gates（G1–G10，唯一清单）

| # | 项 | 来源 | 说明 |
|---|-----|------|------|
| G1 | **Async-first 硬门禁** | 用户要求 | **所有扫描/哈希/搜索操作**在 `spawn_blocking` 后台线程执行，进度经事件流式推送，UI **永不阻塞**；`find_duplicates` / 归档搜索均须支持**取消** |
| G2 | **crate-first** | 架构 | 领域逻辑只在 `explorasa-search`；`search_commands.rs` monolith 业务逻辑迁入或委托，command 层保持薄封装 |
| G3 | **递进哈希算法** | 架构 | 大小分组 → 部分哈希 → 完整哈希；表驱动测试覆盖三阶段 |
| G4 | **取消闭环** | 架构 | 复用 `SearchCancelRegistry` 模式：walk 与哈希循环内检查 flag，取消后发 `finished: true` 终态事件 |
| G5 | **错误模型** | 架构 | 错误 serde 到前端稳定 `code` 字段；E2E 断言 `data-testid` + code |
| G6 | **Test Plan** | Kent | crate 测试 + Jest + E2E；V0 merge 门禁 `cargo test -p explorasa-search` |
| G7 | **E2E 旅程** | 架构 | §User Journeys J1–J5 一一对应 spec |
| G8 | **模板持久化 SSOT** | 架构 | `search-templates.json` 单一 schema（见 §P1-A）；TS/Rust 两端一致测 |
| G9 | **归档搜索走 VFS** | 架构 | P1-B 仅经 `explorasa-vfs` 遍历 `VfsPath::Archive`，**不**在 command 内散落归档路径拼接 |
| G10 | **哈希 crate 选型记录** | Martin | 新增依赖前 spike（≤2 天）：`blake3` vs `sha2`；结论记入 `TASK_TRACKING` § RFC-017 |

**批准流程**

1. 维护者确认 **G1–G10** 写入正文。
2. 状态 → **Approved · 🔨 进行中（V0）**。
3. 顺序：**V0 → V1 → V2 → P1-A → P1-B**（§Delivery Phases）。

---

## Summary

补齐 **RFC-004** 未交付能力：**重复文件查找**（TC 按大小→哈希递进）、**保存搜索模板**、**归档内全文搜索**。**async-first**：所有耗时操作后台执行 + 进度事件 + 取消，UI 永不阻塞（G1）。

### Delivery Phases（唯一阶段表）

| 阶段 | 交付 | UI | 测试门禁 |
|------|------|-----|----------|
| **V0** | `explorasa-search`：`find_duplicates`（size → partial → full hash）、取消、进度回填 | 无 | **J0** `cargo test -p explorasa-search` |
| **V1** | `find_duplicates` / `cancel_find_duplicates` IPC + `duplicate-progress` 事件；`duplicate-bridge.ts` + `duplicateSlice` | 无 | rust-test + Jest 契约 |
| **V2** | `DuplicateFinder` UI（分组展示、保留/删除其余）；删除走 trash 可撤销 | **是** | E2E J1–J3 + Jest |
| **P1-A** | 搜索模板保存/加载（`search-templates.json`） | **是** | Jest + E2E J4 |
| **P1-B** | 归档内搜索（经 `explorasa-vfs` Archive 遍历） | **是** | E2E J5；依赖 RFC-019 |

---

## 现状与问题

| 问题 | 说明 |
|------|------|
| 空 crate | `crates/explorasa-search` 仅占位 `SearchResultEntry`（RFC-015 建壳未承载逻辑） |
| Monolith | `search_commands.rs` 13.1K / 432 行；已含 `spawn_blocking` + 事件 + `SearchCancelRegistry` — **模式可复用**，但领域逻辑未入 crate |
| 无重复查找 | 无 `find_duplicates`、无 `DuplicateFinder` UI |
| 无模板 | 搜索条件不可保存/加载 |
| 无归档搜索 | RFC-019 V3 已提供 `list_vfs` 单层浏览，但搜索仍只覆盖本地 FS |
| 已有基建 | `SearchDialog`（`@explorasa/ui`）+ `search-bridge.ts` + `searchSlice.ts`（Alt+F7 入口）已交付 — 重复查找 UI 复用其对话框/事件模式 |

---

## System View（端到端）

```
┌─────────────────────────────────────────────────────────────┐
│ User（DuplicateFinder 对话框 / 工具栏 / 菜单）                │
└───────────────────────────┬─────────────────────────────────┘
                            ▼
┌─────────────────────────────────────────────────────────────┐
│ DuplicateFinder.tsx + duplicateSlice                         │
│   root: string（焦点窗格路径）· isScanning · scanId           │
│   groups: DuplicateGroup[]（累积）· scannedCount · error     │
└───────────────────────────┬─────────────────────────────────┘
                            ▼
┌─────────────────────────────────────────────────────────────┐
│ duplicate-bridge.ts（invoke / listen 薄封装）                 │
│   findDuplicates(root) → scanId                              │
│   cancelFindDuplicates(scanId)                               │
│   onDuplicateProgress(cb)  ← "duplicate-progress" 事件       │
└───────────────────────────┬─────────────────────────────────┘
                            ▼
┌─────────────────────────────────────────────────────────────┐
│ Tauri IPC（async command，thin）                              │
│   find_duplicates | cancel_find_duplicates                   │
└───────────────────────────┬─────────────────────────────────┘
                            ▼
┌─────────────────────────────────────────────────────────────┐
│ explorasa-search（领域 crate；零 Tauri）                      │
│   find_duplicates(root, cancel_flag, emit)                   │
│   1) walkdir 递归（follow_links=false）                      │
│   2) 按 size 分组（跳过 size=0）                             │
│   3) 组内 partial hash（头 64KB + 尾 64KB）                  │
│   4) 组内 full hash（流式 io::copy 至 hasher）               │
│   5) 组 >1 项 → DuplicateGroup，批量 emit                    │
└─────────────────────────────────────────────────────────────┘
```

**删除路径**（V2）：`DuplicateFinder` 组内「保留」→ 其余 **F8 删除** 走 **RFC-023 `restore_from_trash`**（vault + Ctrl+Z 可撤销），不物理直删。

---

## 现状搜索命令（复用模式）

`search_commands.rs` 已实现的模式，**find_duplicates 直接复用**：

- `SearchCancelRegistry`：`register` / `cancel` / `remove`，`RwLock<HashMap<searchId, AtomicBool>>`
- `search_files`：`spawn_blocking` + 批量（BATCH_SIZE=50）`app.emit("search-progress", ...)` + `finished: true` 终态
- `cancel_search`：置 flag，walk 循环内检查

**V0 迁移目标**：`find_duplicates` 核心入 `explorasa-search`（纯函数 + 回调 trait），`search_commands.rs` 委托调用；现有 `search_files` **不重构**（避免范围蔓延），仅新增命令。

---

## Architecture（实现分层）

### Crate 布局（目标）

```
crates/explorasa-search/
  lib.rs                    # re-export + 核心类型
  find_duplicates.rs        # 主流程（G3 递进哈希）
  hash.rs                   # partial + full hash
  progress.rs               # ProgressSink trait（crate 零 Tauri，事件由 command 层注入）
  error.rs                  # SearchError

apps/desktop/src-tauri/src/commands/
  search_commands.rs        # 现有 search_files 保留 + find_duplicates/cancel（薄封装，委托 crate）

apps/desktop/src/
  api/duplicate-bridge.ts   # V1：invoke + listen
  app/duplicateSlice.ts     # V1：状态
  components/DuplicateFinder.tsx  # V2：UI（@explorasa/ui 或 apps/desktop/src/components）
```

### 核心 API（V0 定稿）

```rust
/// 进度回调 trait —— 领域层不依赖 Tauri，command 层注入实现
pub trait ProgressSink {
    /// 批量推送重复组；finished 标志扫描结束
    fn emit(&self, scan_id: &str, groups: Vec<DuplicateGroup>, scanned_count: u64, finished: bool);
}

pub struct DuplicateItem {
    pub path: String,
    pub name: String,
    pub size: u64,
    pub mtime: u64,
    pub full_hash: String,   // 十六进制
}

pub struct DuplicateGroup {
    pub size: u64,
    pub hash: String,
    pub items: Vec<DuplicateItem>,   // 同 hash 同 size 的文件
}

pub fn find_duplicates(
    root: &Path,
    cancel_flag: Arc<AtomicBool>,
    sink: &dyn ProgressSink,
) -> Result<ScanSummary, SearchError>;

pub struct ScanSummary {
    pub scan_id: String,
    pub groups: usize,
    pub duplicate_files: usize,
    pub total_size: u64,
    pub scanned_count: u64,
}
```

### 递进哈希（G3）

1. **大小分组**：walkdir 递归（`follow_links(false)`），仅普通文件，`size > 0` 纳入；按 `size` 分组，组内 `<2` 项直接丢弃。
2. **部分哈希**：组内 `>1` 项 → 读 **头 64KB + 尾 64KB**（`File::seek` + `read_exact`，不足则整文件）；partial hash 相同的组继续。
3. **完整哈希**：partial 组内 `>1` 项 → 流式 `io::copy` 全量哈希；同 full hash 归为一组。
4. **产出**：`items.len() > 1` 的组 emit（每满 BATCH_SIZE 或组完成即推，最终 `finished: true`）。
5. **取消**：每处理一个文件检查 `cancel_flag`；置位即中断，emit `finished: true`（结果部分可用）。

> 部分哈希 = `blake3::Hasher` 对头部+尾部数据各 update；完整哈希 = 全量 update。`mtime` 记录用于 UI 展示（不做相同性判据）。

### 哈希 crate 选型（G10，V0 前置 spike）

| crate | 优点 | 缺点 |
|-------|------|------|
| `blake3` | 极快（多线程）、API 简洁、MIT | 需新增依赖 |
| `sha2` | 纯 Rust、生态成熟 | 略慢，API 手动 |

**默认建议 `blake3`**；spike 结论（crate 名 + license + 最小性能对照）须记录于 `TASK_TRACKING` § RFC-017 后方可 merge V0。

### 错误模型（G5）

```rust
pub enum SearchError {
    Io(String),            // 读写失败
    PermissionDenied(String),
    InvalidRoot(String),   // root 不存在 / 非目录
    Canceled,              // 用户取消（非错误，正常终态）
    HashError(String),
}
```

serde `code` 字段 → 前端稳定映射：

| `code` | 用户文案方向 | UI |
|--------|--------------|-----|
| `invalidRoot` | 目录不存在 | toast + 停留对话框 |
| `permissionDenied` | 无权限扫描部分条目 | toast + 部分结果仍展示 |
| `canceled` | —（正常） | 无错误提示 |
| `io` | 读取失败 | toast + 详情可展开 |

---

## User Journeys（E2E 规格）

### J1 — 扫描重复文件（进度 + 分组）

| | |
|---|---|
| **前置** | 焦点窗格 `/tmp`；含 `a.txt` 与 `sub/b.txt` 内容相同（各 2KB） |
| **步骤** | Alt+F7 或菜单「查找重复文件」→ 默认 root=焦点路径 → 开始扫描 |
| **期望** | 进度计数递增；完成后显示 1 组 2 项；UI 无卡顿（**G1**：扫描期间可正常操作/可取消） |
| **IPC** | `find_duplicates` → `duplicate-progress` 事件 |
| **E2E** | `duplicate-finder.spec.ts` → `test J1 scan duplicates grouped` |

### J2 — 保留一项，删除其余（trash 可撤销）

| | |
|---|---|
| **前置** | J1 完成，1 组 2 项 |
| **步骤** | 组内勾选保留 `a.txt` → 删除其余（F8 / 按钮） |
| **期望** | `sub/b.txt` 移入 trash；可 Ctrl+Z 撤销恢复（RFC-023）；焦点窗格刷新 |
| **IPC** | `restore_from_trash` 删除路径（RFC-023） |
| **E2E** | `test J2 keep one delete rest`（Tauri 真壳优先） |

### J3 — 取消扫描

| | |
|---|---|
| **前置** | 大目录扫描中 |
| **步骤** | 点「取消」 |
| **期望** | 扫描停止；已累积结果仍展示；无错误弹窗；再次扫描可重来 |
| **IPC** | `cancel_find_duplicates(scanId)` |
| **E2E** | `test J3 cancel scan` |

### J4 — 保存 / 加载搜索模板（P1-A）

| | |
|---|---|
| **前置** | 搜索对话框已设置 pattern + options（root、递归、大小写、正则、内容搜索） |
| **步骤** | 「保存模板」→ 命名 → 下次从列表加载 |
| **期望** | 模板持久化于 `search-templates.json`；重启应用后仍可加载；字段回填正确 |
| **IPC** | `save_search_template` / `list_search_templates` / `delete_search_template` |
| **E2E** | `test J4 save load template` |

### J5 — 归档内搜索（P1-B）

| | |
|---|---|
| **前置** | RFC-019 V3 可用；`/tmp/pkg.zip` 内含 `docs/a.txt`（内容含 "needle"） |
| **步骤** | 搜索对话框 root 指向归档虚拟路径 `/tmp/pkg.zip`；pattern `needle`；内容搜索开 |
| **期望** | 命中 `docs/a.txt`；结果路径为虚拟路径格式；点击可导航进入归档 |
| **IPC** | 复用 `search_files` 或新增 `search_vfs`（G9：仅经 `explorasa-vfs` 遍历） |
| **E2E** | `test J5 archive inner search` |

---

## UI Contract（V2 前端不变量）

### duplicateSlice 状态

| 字段 | 类型 | 说明 |
|------|------|------|
| `dialogOpen` | `boolean` | Alt+F7 / 菜单入口 |
| `isScanning` | `boolean` | 扫描中 |
| `scanId` | `string \| null` | 取消用 |
| `root` | `string` | 默认焦点窗格路径，可改 |
| `groups` | `DuplicateGroup[]` | 累积结果（事件去重 by scanId） |
| `scannedCount` | `number` | 进度 |
| `error` | `string \| null` | code + 文案 |

### DuplicateFinder.tsx 布局

- 顶部：root 输入（默认 `pane0FallbackPath`）+ 「扫描」/「取消」按钮 + 进度
- 中部：分组列表（每组：大小、hash 前缀、N 项）；组内行：名称、路径、mtime、checkbox「保留」
- 底部：统计（组数、可释放字节估算）+ 「删除未保留项」（trash）+ 「关闭」
- 事件过滤：`appendGroups` 仅接受当前 `scanId`（复用 `searchSlice` 的过期事件防护模式）

### 删除路径

- 「删除未保留项」→ 对非保留项调用 **RFC-023 删除**（`trash_restore` 体系），**不**物理直删
- 删除后：焦点窗格 `fetchDirectoryForTab` 刷新；对话框结果保留直至关闭

---

## 测试计划（G6）

### J0 — Crate CI（无 UI）

| | |
|---|---|
| **命令** | `cargo test -p explorasa-search` |
| **CI** | 根 workflow / desktop rust job **须**包含该 crate 测试（V0 merge 门禁） |

### 单元测试（V0）

| 层 | 路径 | 命令 | 覆盖 |
|----|------|------|------|
| **Rust** | `crates/explorasa-search/src/find_duplicates.rs` | `cargo test -p explorasa-search` | 递进哈希三阶段、分组正确性、**G3** |
| **Rust** | `hash.rs` | 同上 | partial/full hash 一致性 |
| **Rust** | 取消 | 同上 | walk 中置 cancel_flag → 中断 + `finished: true` |
| **Jest** | `src/app/__tests__/duplicateSlice.test.ts` | `pnpm --filter @explorasa/desktop test --testPathPattern=duplicate` | reducer：start/append/finish/clear、过期 scanId 忽略 |
| **Jest** | `src/api/__tests__/duplicate-bridge.test.ts` | 同上 | invoke/listen 契约（mock） |

**夹具**：`tempfile::TempDir` + 纯 Rust 造文件（内容相同/不同、空文件、权限拒绝目录）。禁止系统 CLI。

**表驱动用例（G3）**：

| # | 输入 | 期望 |
|---|------|------|
| 1 | 2 文件同 size 同内容 | 1 组 2 项（full hash 命中） |
| 2 | 2 文件同 size 不同内容 | partial hash 阶段即拆开，0 组 |
| 3 | 3 文件同 size，2 同 1 异 | 1 组 2 项 |
| 4 | 空文件 ×2 | **跳过**（size=0），0 组 |
| 5 | 大文件（>128KB）×2 同内容 | 部分哈希同 → full hash 命中，1 组 |
| 6 | 嵌套目录内重复 | walkdir 递归覆盖 |
| 7 | root 不存在 | `InvalidRoot` |
| 8 | 取消 | `Canceled` / 部分组 + `finished: true` |

### 集成 / E2E（V2 后）

| ID | 场景 | 壳 |
|----|------|-----|
| J1 | 扫描分组 + 进度 + 不卡 UI | Playwright fixture（mock IPC） |
| J2 | 保留/删除（trash） | **Tauri 真壳**（RFC-023 `e2e:tauri`） |
| J3 | 取消 | Playwright |
| J4 | 模板持久化 | Playwright（读 `search-templates.json`） |
| J5 | 归档内搜索 | Playwright + Tauri（依赖 RFC-019 fixture） |

**门禁**：V2 merge 须 **J1 + J3** 绿；J2 标 `e2e:tauri` 慢测 RC 前绿；J4/J5（P1）不阻塞 V2。

### 运行全集

```bash
# J0 / V0
cargo test -p explorasa-search

# V1+ IPC（含 Rust 单测）
pnpm --filter @explorasa/desktop run agent:debug rust-test

# Jest
pnpm --filter @explorasa/desktop test --testPathPattern=duplicate

# E2E（V2 后）
pnpm --filter @explorasa/desktop e2e
```

---

## 交付切片与验收（DoD）

### V0 — `explorasa-search` crate（G1/G2/G3/G4/G10）

- ⬜ G10 spike 结论记录于 `TASK_TRACKING`（hash crate + license）
- ⬜ `find_duplicates.rs`：size → partial → full 三阶段（G3）
- ⬜ `ProgressSink` trait + `SearchCancelRegistry` 兼容取消（G1/G4）
- ⬜ 表驱动测试 8 例 + 临时目录夹具
- ⬜ **J0**：`cargo test -p explorasa-search` 全绿
- ⬜ 不新增 Tauri 依赖（G2）

### V1 — IPC + 前端状态（G1/G5）

- ⬜ `find_duplicates(root)` → scanId；`cancel_find_duplicates(scanId)`；`duplicate-progress` 事件
- ⬜ command 层 `spawn_blocking` 委托 crate；错误 serde `code`（G5）
- ⬜ `duplicate-bridge.ts` + `duplicateSlice.ts`（事件过滤 by scanId）
- ⬜ Jest：reducer + bridge 契约测试

### V2 — `DuplicateFinder` UI（G1/G7）

- ⬜ `DuplicateFinder.tsx`：root、扫描/取消、进度、分组列表、保留 checkbox、统计
- ⬜ 入口：Alt+F7 复用或独立快捷键 + 菜单项
- ⬜ 删除未保留项 → RFC-023 trash 路径 + 窗格刷新
- ⬜ Jest 组件测试 + E2E **J1、J3**
- ⬜ **扫描期间 UI 无阻塞（G1 验收：取消按钮即时响应）**

### P1-A — 搜索模板（G8）

- ⬜ `search-templates.json` schema 定稿（name、root、pattern、options JSON）
- ⬜ IPC：`save_search_template` / `list_search_templates` / `delete_search_template`
- ⬜ 搜索对话框「保存/加载」UI；重启后可加载
- ⬜ Jest + E2E J4

### P1-B — 归档内搜索（G9；依赖 RFC-019）

- ⬜ 仅经 `explorasa-vfs` 遍历 `VfsPath::Archive`（递归 `list` + 内容匹配）
- ⬜ 结果路径为虚拟路径格式；点击导航入归档
- ⬜ E2E J5

---

## 风险

| 风险 | 缓解 |
|------|------|
| 大目录全量哈希慢 | 递进哈希（G3）+ 异步 + 取消；partial hash 提前过滤 95%+ 组 |
| UI 阻塞 | **G1 硬门禁**：任何扫描路径禁止同步阻塞；Code Review 门禁 |
| hash crate 引入风险 | G10 spike ≤2 天 + license 记录 |
| 事件风暴 | BATCH_SIZE 批量推送（沿用 50） |
| 归档搜索性能 | P1-B 复用 vfs 递归，限制 content search 大小阈值（沿用 100MB） |
| 与 RFC-019 重复遍历逻辑 | P1-B 仅 vfs 层新增递归搜索 helper，不散落 |

---

## Implementation Checklist（总览）

> 下列为交付检查项；**未 Approved 不 merge**（G5 Checklist 诚实）。

- ⬜ **批准** G1–G10（§Review Gates）
- ⬜ **V0** `explorasa-search` crate（递进哈希 + 取消 + 进度）
- ⬜ **V1** IPC + `duplicate-bridge.ts` + `duplicateSlice`
- ⬜ **V2** `DuplicateFinder` UI + trash 删除 + E2E J1/J3
- ⬜ **P1-A** 搜索模板持久化
- ⬜ **P1-B** 归档内搜索

---

## Dependencies

- RFC-004（现有搜索基线：`search_files` / `cancel_search` / `searchSlice`）
- RFC-015（workspace：`crates/explorasa-search` 已存在）
- RFC-019（**P1-B 前置**：`explorasa-vfs` `VfsPath::Archive` + `list_vfs`）
- RFC-023（V2 删除走 trash 撤销）

---

## References

- 结案基线：`.spec/rfc/completed/004-search-and-filter.md`
- 现有实现：`apps/desktop/src-tauri/src/commands/search_commands.rs`（取消注册表 + 事件模式）
- 前端：`apps/desktop/src/api/search-bridge.ts`、`apps/desktop/src/app/searchSlice.ts`、`@explorasa/ui` `SearchDialog`
- 归档 VFS：`crates/explorasa-vfs/src/list.rs`（`archive_inner` 字段）
