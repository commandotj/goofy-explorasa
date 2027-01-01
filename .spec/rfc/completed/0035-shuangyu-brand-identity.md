# RFC-035: Brand Identity: 双域 · Explorasa

**Status:** Implemented

| 字段 | 值 |
| --- | --- |
| **编号** | RFC-035 |
| **标题** | Brand Identity: 双域 · Explorasa |
| **阶段** | Phase 8 — Desktop Identity & Distribution |
| **作者** | Explorasa Core Team |
| **创建日期** | 2026-08-02 |
| **最后更新** | 2026-08-08（图标与用户可见名称完成） |
| **依赖** | RFC-032（标题栏壳）、RFC-033（发布与更新身份） |

---

## Summary

为 Explorasa 桌面双窗格文件管理器建立用户可见品牌 `双域 · Explorasa`，并将当前通用青绿卡片图标替换为已批准的“双域”图标。新图标以两个青绿色工作域和暖黄分界轴表示左右窗格及其边界。

## Context

当前图标在 32px 下仍可辨识，但白色圆角卡片、发光渐变和微小传输箭头更像通用 SaaS 组件，不像高密度、专业的双窗格文件工具。当前可见名称也只显示 `Explorasa`，没有对应产品语义的中文入口。

## Goals

1. 所有用户可见桌面名称显示为 `双域 · Explorasa`。
2. 用单一 SVG 母版派生 Tauri 与 Web 图标，避免跨平台资源漂移。
3. 32px 图标仍能识别为两个工作域和居中分界轴。
4. 不改变已发布的内部应用身份。

## Non-Goals

- 不改 `productName`、bundle ID、pnpm 包名、Rust crate 名、存储键、事件名、CLI 路径或更新端点。
- 不重命名 `/Applications/Explorasa.app`。
- 不修改 RFC-032 已结案的布局结构。
- 不增加动画、辉光、白色卡片或图标内的小型方向箭头。

## Approved Visual Design

### 图标

- 深青黑圆角方形背景。
- 左右两个同尺度青绿色圆角工作域。
- 每个工作域保留三条粗短列表线，作为文件列表语义。
- 中央暖黄色竖轴作为唯一高对比锚点；它表达双窗格分隔器，而非一次性传输动作。
- 图标不依赖文字、阴影或小细节来被识别。

### 名称

用户可见首选名：`双域 · Explorasa`。

英文 `Explorasa` 保留为国际标识；中文 `双域` 为产品入口。配置和运行时的机器可读身份继续为 `Explorasa`。

## Implementation Scope

| 位置 | 变更 |
| --- | --- |
| `apps/desktop/src-tauri/icons/icon.svg` | 双域 SVG 母版与正确 `aria-label` |
| `apps/desktop/src-tauri/icons/**` | 用 `pnpm --filter @explorasa/desktop exec tauri icon` 生成全部平台派生图标 |
| `apps/desktop/public/icon.svg`、`favicon.ico` | 与母版同步 |
| `apps/desktop/index.html` | 浏览器标题改为用户可见名称 |
| `apps/desktop/src/components/CustomTitleBar.tsx` | 标题栏显示名 |
| `apps/desktop/src-tauri/tauri.conf.json` | 窗口标题显示名；`productName` 不变 |
| `apps/desktop/src-tauri/src/menu.rs` | macOS 用户可见应用菜单标题 |
| `apps/desktop/src/app/updater.ts` | 用户可见更新标题 |
| `apps/desktop/e2e/example.spec.ts` | 更新标题断言 |

## Data and Compatibility

`Explorasa` 是内部稳定身份，`双域 · Explorasa` 是显示层文案。显示层不能成为任何存储键、路径、IPC 通道、产品升级标识或发行文件名的输入。该分离避免品牌文本变更破坏已安装用户和自动更新。

## Rollout

1. 先替换 SVG 母版。
2. 用已安装 Tauri CLI 的 `tauri icon` 命令生成 `icons/` 派生图标。
3. 同步 Web 图标和显示文本。
4. 在 32px、256px、浏览器标签与 macOS 菜单中人工检查。
5. 跑桌面 Jest、图标路径存在性检查与 Tauri 构建配置验证。

## Acceptance Criteria

- [x] 所有本 RFC 列出的用户可见名称均为 `双域 · Explorasa`。
- [x] `productName` 与 bundle / CLI 身份仍为 `Explorasa`。
- [x] `tauri icon --help` 验证官方 CLI 可从 SVG 生成各平台资源。
- [x] `tauri.conf.json` 中引用的每个图标文件存在且可读。
- [x] 32px、256px 图标视觉检查通过：双工作域与黄轴可见。
- [x] `pnpm --filter @explorasa/desktop test` 通过。

## Risks and Mitigations

| 风险 | 处理 |
| --- | --- |
| 修改 `productName` 改变应用与更新身份 | 明确禁止；仅改显示层 |
| 手工改 PNG 导致平台图标不一致 | 只维护 SVG 母版，CLI 生成派生图 |
| 双语标题在窄窗口截断 | 复用 RFC-032 标题栏既有截断行为，不缩小文字或改壳布局 |
| macOS 菜单文本与窗口标题漂移 | 同一显示常量或断言覆盖两处 |

## Implementation Checklist

- [x] 确认无用户可见 `Explorasa` 遗漏，区分机器身份文本。
- [x] 实现批准的 SVG 图标母版。
- [x] 生成并检查 Tauri 全平台图标资源。
- [x] 同步 Web SVG 与 favicon。
- [x] 同步浏览器页面标题。
- [x] 同步标题栏、Tauri 窗口、macOS 菜单、更新提示。
- [x] 更新标题断言。
- [x] 运行图标验收命令并在 ROADMAP、TASK_TRACKING、RFC 内同步状态。

## Verification Record

- `pnpm --filter @explorasa/desktop test`: 34 suites / 186 tests passed.
- `pnpm --filter @explorasa/desktop lint`: passed.
- `pnpm --filter @explorasa/desktop run agent:debug rust-test`: 92 Rust tests passed.
- `pnpm --filter @explorasa/desktop run tauri:build`: compiled and created macOS `.app`, `.dmg` and updater archive; signing then stopped because local `TAURI_SIGNING_PRIVATE_KEY` is absent. This is RFC-033 release infrastructure, not RFC-035 scope.
