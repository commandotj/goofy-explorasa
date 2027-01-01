# Goofy — Agent 与技能说明

## 仓库边界

- **`crates/*`**：Rust 领域业务 Crate（`Cargo.toml` 根工作空间），所有 Backend 逻辑解耦为 Workspace Packages。
- **`apps/desktop`**：Tauri 应用；**`dev`/`build` = Vite**（与 Tauri 模板一致）；**`tauri:dev`/`tauri:build`** = Tauri。
- **`packages/*`**：仅共享组件。
- **`site/`**：GitHub Pages 站点。
- 根目录 **`pnpm dev`**：**`@systembug/pangu`** + **`dev.config.yaml`**；桌面项必须 **`args: [run, tauri:dev]`**，否则会只跑 Vite。

详见 **`docs/architecture/monorepo-boundaries.md`**。

## 测试入口

- 桌面 Jest：`pnpm --filter @goofy/desktop test`
- Playwright（Web 夹具）：`pnpm --filter @goofy/desktop e2e`
- 说明与 Tauri 真壳 E2E 约定：根目录 **`README.md`** / **`README.en.md`**（RFC-013）

## Agent 自主调试（勿推给用户）

规则：**`.cursor/rules/explorasa-agent-debug.mdc`**（`alwaysApply`）

| 命令 | 用途 |
|------|------|
| `pnpm --filter @goofy/desktop run agent:debug health` | 探测 Vite `http://localhost:1422`（Tauri/日常 dev） |
| `pnpm --filter @goofy/desktop e2e` | Playwright mock Vite **`http://localhost:4176`**（与 1422 隔离，见 `ws/prj/port.md`） |
| `pnpm --filter @goofy/desktop run agent:debug rust-test` | Rust `cargo test` |
| `pnpm --filter @goofy/desktop run agent:debug e2e-smoke` | Playwright 冒烟（自动起 Vite） |
| `pnpm --filter @goofy/desktop run e2e:tauri` | RFC-023：Rust 文件操作回归 + Playwright parity |
| `RUST_BACKTRACE=1 pnpm desktop` | 完整 Tauri 壳 + 栈追踪（Shell 后台） |

前端 UI：后台 `pnpm --filter @goofy/desktop dev` → Playwright / Chrome DevTools MCP 打开 dev URL。  
用户 IDE 断点：`.vscode/launch.json`（仅用户明确要求时用）。

## RFC 工作流 Skill

- **管理 / 接话（优先）**：`.cursor/skills/explorasa-rfc-management/SKILL.md`  
  - 用户意图 → 动作顺序；**进度以 `.spec/ROADMAP.md` 为唯一权威**；进行中规格在 `.spec/rfc/NNNN-*.md`（4 位 RFC ID），**已结案**在 `.spec/rfc/completed/`；`TASK_TRACKING` 冲刺台账。
- **规范细则**：`.cursor/skills/explorasa-rfc-workflow/SKILL.md`  
  1. **新建 / 更新 RFC**（`.spec/rfc/NNNN-*.md`，与 **`ROADMAP.md`** 编号/阶段一致；细则见 **`explorasa-rfc-workflow`** 正文）
  2. **何时更新 `ROADMAP.md`**：开工、完工、取消、新增 RFC 时同步进度表
  3. **何时更新 `TASK_TRACKING.md`**：开工时建检查清单，推进时勾选，完工时标 ✅

## RFC 代理 Rule

- **路径**：`.cursor/rules/explorasa-rfc-agent.mdc`（`alwaysApply: false`）
- **触发**：用户在对话中要求做 **RFC 相关**工作（实现某 RFC、写 RFC、更新路线图、更新 TASK_TRACKING 等）
- **行为**：先读 **explorasa-rfc-management** 与 **explorasa-rfc-workflow**，再读相关 RFC 与 `ROADMAP.md`、`TASK_TRACKING.md`，实现或改文档后按 Skill 同步文档。

## 人工选用

在 Cursor 中编辑 `docs/rfc/**` 或提及「按 RFC 开发」时，可手动启用规则 **explorasa-rfc-agent**，或 @ 引用 **`explorasa-rfc-management`** / **`explorasa-rfc-workflow`**（若界面支持）。

**布局壳 / 标题栏 / 防回归**：`.cursor/skills/explorasa-layout-management/SKILL.md`（RFC-032）
