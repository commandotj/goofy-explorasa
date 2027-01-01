# Goofy

面向重度文件管理用户的跨平台双窗格文件管理器。**Tauri v2 + Vite + React**。

| 区域 | 说明 |
|------|------|
| **`apps/desktop`** | 唯一 Tauri 应用：`src/` React，`src-tauri/` Rust。脚本与 [Tauri + Vite](https://v2.tauri.app/start/create-project/) 一致：`dev`/`build` 给 Vite，`tauri:dev`/`tauri:build` 给 Tauri。 |
| **`packages/ui`** | workspace 共享组件。 |
| **`site/`** | GitHub Pages 文档站（独立 Vite）。 |

边界：**`docs/architecture/monorepo-boundaries.md`**

简体中文 | [English](README.en.md)

## RFC 与协作

- 功能规格：`docs/rfc/`（`NNN-kebab-case-title.md`）；进度见根目录 `ROADMAP.md`
- 进度：`ROADMAP.md` · `TASK_TRACKING.md`
- **AI / Cursor**：[AGENTS.md](AGENTS.md)

## 目录

```
goofy/
├── apps/desktop/       Tauri + Vite + React
├── packages/ui/        共享组件
├── site/               GitHub Pages 站点
├── dev.config.yaml     pangu（pnpm dev）
├── pnpm-workspace.yaml
├── turbo.json
└── package.json
```

## 环境

- Node ≥ 18 · pnpm ≥ 10 · Rust ≥ 1.77 · [Tauri 前置](https://v2.tauri.app/start/prerequisites/)

## 命令

```sh
pnpm install
pnpm dev              # @systembug/pangu：选「桌面」或「站点」
pnpm desktop          # 直接：tauri dev（不经 pangu）
pnpm site:dev         # 仅站点
pnpm site:build       # 构建站点（GH Pages）
pnpm build            # turbo：各包 build（desktop 为 vite build）
pnpm test
pnpm lint
pnpm desktop:build    # tauri build 打桌面安装包
```

**注意**：不要在 `apps/desktop` 里单独跑 `pnpm dev` 当完整桌面——那只启动 **Vite**。完整桌面请 **`pnpm run tauri:dev`** 或仓库根 **`pnpm desktop`** / **`pnpm dev` 选桌面**。

### 测试

- **单元 / 组件（Jest）**：`pnpm --filter @goofy/desktop test`（或根目录 `pnpm test` 经 Turborepo 汇总）。
- **E2E（Playwright，Web 夹具）**：`pnpm --filter @goofy/desktop e2e`（`apps/desktop/e2e/`，需已 `pnpm install` 且浏览器已安装）。
- **RFC-023 Tauri 文件操作回归**：`pnpm --filter @goofy/desktop run e2e:tauri`（Rust `file_ops` / `trash_restore` 单测 + Playwright parity）；CI 见 `.github/workflows/e2e-rfc023.yml`（`workflow_dispatch` / 每周一）。

### 桌面开发端口占用

若出现 `Port 1422 is already in use`：`pnpm dev`（及 `tauri dev` 的 `beforeDevCommand`）会先尝试释放 **`apps/desktop/config/desktop-dev-port.json`** 中配置的端口。若仍失败，请手动结束占用进程（例如 `lsof -i :1422`）。**修改该 JSON 中的端口时**，须同步更新 `apps/desktop/src-tauri/tauri.conf.json` 的 `build.devUrl`。
