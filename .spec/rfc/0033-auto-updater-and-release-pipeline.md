# RFC-033: Auto-Updater & GitHub Release Pipeline

**Status:** Approved — in progress

| 字段         | 值                                                |
| ------------ | ------------------------------------------------- |
| **编号**     | RFC-033                                           |
| **标题**     | Auto-Updater & GitHub Release Pipeline            |
| **阶段**     | Phase 8 — Desktop Parity & System Integration     |
| **作者**     | Explorasa Core Team                               |
| **创建日期** | 2026-07-25                                        |
| **最后更新** | 2026-07-25                                        |
| **依赖**     | RFC-015（workspace）、Tauri 2、现有 `tauri:build` |

---

## Summary

为 Explorasa 桌面端建立 **可签名的发布流水线** 与 **应用内自动更新**，首发 **macOS + Linux**，产物与更新清单托管在 **GitHub Releases**。Windows 更新与安装器签名列为 P1，不阻塞 P0 交付。

用户侧：启动或菜单触发检查 → 发现新版本 → 确认 → 下载已签名包 → 安装 → 重启。维护侧：打 tag → CI 构建/签名/公证（macOS）→ 上传 Release 资产 + `latest.json` → 已安装客户端自动拉取。

---

## Goals

### P0 — 发布与更新核心（macOS + Linux）

1. **CI/CD Release 工作流** — `tag v*` 触发多平台构建；产物上传 GitHub Release。
2. **Updater 签名** — Ed25519 密钥对；`TAURI_SIGNING_PRIVATE_KEY` 仅存 GitHub Secrets；`pubkey` 写入 `tauri.conf.json`。
3. **macOS 代码签名 + 公证（Notarization）** — `.app` / `.dmg` 可 Gatekeeper 打开；updater 使用 `.app.tar.gz` + `.sig`。
4. **Linux 首发** — AppImage（`createUpdaterArtifacts: true`）；`linux-x86_64` / `linux-aarch64`（若 runner 可用）。
5. **GitHub Release 分发** — `latest.json` 静态清单；endpoint 指向 `releases/latest/download/latest.json`。
6. **应用内更新 UX** — `tauri-plugin-updater` + 设置/关于页「检查更新」；可选启动后静默检查（默认关或每日一次，可配置）。

### P1 — Windows & 抛光

7. **Windows** — NSIS/MSI 构建 + updater zip 产物；Authenticode 签名（可选证书）。
8. **预发布通道** — `beta` / `latest` 双 endpoint 或 prerelease tag 策略。
9. **Release notes 自动化** — 自 `CHANGELOG` 或 PR 标签生成 `notes` 字段。

### P2 — 运维增强

10. **回滚文档与应急流程** — 坏版本发布新 patch，非降级安装。
11. **更新遥测（本地日志）** — 检查/下载/失败原因写入 app log，不上传云端。

---

## Non-Goals（本 RFC 不做）

- 自建更新服务器（动态 200/204 API）；P0 仅用 GitHub 静态 JSON。
- CrabNebula Cloud / S3 等第三方托管（可后续 RFC 扩展 endpoint）。
- 差分更新（delta patches）。
- Linux 发行版专属仓库（deb/rpm 官方源）；P0 仅 AppImage + 可选 `.deb` 作为**手动安装**资产，非 updater 目标格式。
- 自动静默强制更新（必须用户确认）。

---

## 技术选型

| 组件 | 选择 | 说明 |
|------|------|------|
| 更新插件 | `tauri-plugin-updater` v2 | 官方；签名校验不可关闭 |
| 进程重启 | `tauri-plugin-process` | `relaunch()` 安装后重启 |
| 确认对话框 | `tauri-plugin-dialog` | 已有依赖；更新确认 UI |
| CI 构建 | `tauri-apps/tauri-action` | 生成 bundle + `latest.json` |
| 产物托管 | GitHub Releases | 与 `site` 下载链接一致 |
| Updater 签名 | `tauri signer generate` | minisign Ed25519 |
| macOS 分发签名 | Apple Developer ID + `notarytool` | CI secrets |
| Linux 分发 | AppImage | Tauri updater 原生支持 |

---

## 架构

```
git tag v2.2.0
    │
    ▼
.github/workflows/release.yml
    ├─ job: build-macos (aarch64 + x86_64 matrix 或 universal)
    │     ├─ codesign .app
    │     ├─ notarize + staple
    │     ├─ TAURI_SIGNING_PRIVATE_KEY → .app.tar.gz + .sig
    │     └─ upload: .dmg, .app.tar.gz, .sig
    ├─ job: build-linux (ubuntu-latest)
    │     ├─ AppImage + .sig (createUpdaterArtifacts: true)
    │     └─ upload: .AppImage, optional .deb
    └─ job: publish-manifest
          ├─ tauri-action 聚合 latest.json
          └─ attach to GitHub Release (latest.json)

Explorasa.app (已安装)
    │
    ▼
plugins.updater.endpoints → latest.json (HTTPS)
    ├─ 比对 semver
    ├─ 校验 pubkey + .sig
    ├─ 下载 darwin-*/linux-* url
    └─ install → relaunch
```

---

## 1. CI/CD & 签名（P0 重点）

### 1.1 GitHub Actions 工作流

**触发**：`push` tags `v*`（SemVer）；可选 `workflow_dispatch` 手动发版。

**文件**：`.github/workflows/release.yml`

| Job | Runner | 产出 |
|-----|--------|------|
| `build-macos` | `macos-latest` | `.dmg`、`.app.tar.gz`、`.sig` |
| `build-linux` | `ubuntu-22.04` | `.AppImage`、`.sig`；可选 `.deb` |
| `release` | `ubuntu-latest` | 创建 GitHub Release、上传全部资产、`latest.json` |

**版本同步**：单一来源 `apps/desktop/src-tauri/tauri.conf.json` `version`；CI 用 tag 校验一致（`v` 前缀剥离后比对）。

**依赖步骤**（各 build job 共用模式）：

```yaml
- uses: actions/checkout@v4
- uses: pnpm/action-setup@v4
- uses: actions/setup-node@v4
- uses: dtolnay/rust-toolchain@stable
- run: pnpm install --frozen-lockfile
- run: pnpm --filter @explorasa/desktop run tauri:build
  env:
    TAURI_SIGNING_PRIVATE_KEY: ${{ secrets.TAURI_SIGNING_PRIVATE_KEY }}
    TAURI_SIGNING_PRIVATE_KEY_PASSWORD: ${{ secrets.TAURI_SIGNING_PRIVATE_KEY_PASSWORD }}
    # macOS only:
    APPLE_CERTIFICATE: ${{ secrets.APPLE_CERTIFICATE }}
    APPLE_CERTIFICATE_PASSWORD: ${{ secrets.APPLE_CERTIFICATE_PASSWORD }}
    APPLE_SIGNING_IDENTITY: ${{ secrets.APPLE_SIGNING_IDENTITY }}
    APPLE_ID: ${{ secrets.APPLE_ID }}
    APPLE_PASSWORD: ${{ secrets.APPLE_PASSWORD }}
    APPLE_TEAM_ID: ${{ secrets.APPLE_TEAM_ID }}
```

推荐使用 **`tauri-apps/tauri-action@v0`** 的 `releaseBody`、`releaseDraft`、`includeUpdaterJson` 等参数，减少手写 `latest.json`。

### 1.2 Updater 签名密钥（Ed25519）

**生成**（维护者本地一次）：

```bash
pnpm --filter @explorasa/desktop exec tauri signer generate -w ~/.tauri/explorasa.key
```

| 产物 | 存放 |
|------|------|
| `explorasa.key`（私钥） | GitHub Secret `TAURI_SIGNING_PRIVATE_KEY`（全文或 base64） |
| 私钥密码 | Secret `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`（可为空） |
| `explorasa.key.pub`（公钥） | 提交到 `tauri.conf.json` → `plugins.updater.pubkey` |

**约束**：私钥丢失 = 已安装用户无法验证新更新；须离线备份（1Password / 硬件密钥管理）。

### 1.3 macOS 代码签名与公证

| 步骤 | 说明 |
|------|------|
| Developer ID Application 证书 | 导出 `.p12` → Secret `APPLE_CERTIFICATE` + `APPLE_PASSWORD` |
| `signingIdentity` | Secret `APPLE_SIGNING_IDENTITY`（如 `Developer ID Application: …`） |
| Notarization | App Store Connect API Key 或 app-specific password → `notarytool submit` |
| Staple | `xcrun stapler staple` 到 `.app` / `.dmg` |

Tauri `bundle.macOS` 配置 `signingIdentity`、`entitlements`（若需 hardened runtime 例外）。

**Updater 产物**：构建后 `target/release/bundle/macos/*.app.tar.gz` + `.sig`；**首次安装**仍推荐 `.dmg`；**增量更新**走 tar.gz。

### 1.4 Linux 构建

- `bundle.targets`: `appimage`（P0）；`deb` 可选附加资产。
- `createUpdaterArtifacts: true` → AppImage 直接复用为 updater 包（Tauri 2 默认行为）。
- glibc 兼容：在较老 runner（`ubuntu-20.04` 或 `22.04`）上构建并文档化最低 glibc 版本。

### 1.5 Windows（P1，RFC 内先占位）

- `createUpdaterArtifacts: true` → NSIS `.exe` + `.sig` 或 zip 变体（见 Tauri 文档）。
- Authenticode：`WINDOWS_CERTIFICATE` + `WINDOWS_CERTIFICATE_PASSWORD`。
- `installMode: passive` 默认。

---

## 2. macOS & Linux 优先策略

| 平台 | P0 安装介质 | P0 自动更新 | 架构 |
|------|-------------|-------------|------|
| macOS | `.dmg` | `.app.tar.gz` | `darwin-aarch64`（Apple Silicon）；`darwin-x86_64` 视 matrix |
| Linux | `.AppImage` | 同 AppImage | `linux-x86_64`；`linux-aarch64` 若 CI 支持 |

**验收顺序**：先在本机 `tauri build` + 手动 `latest.json` 测通 macOS → Linux → 再接 CI。

**Windows**：P1；P0 工作流可 `if: false` 跳过或单独 workflow，避免阻塞。

---

## 3. GitHub Release

### 3.1 仓库与 URL 约定

- 仓库：`systembugtj/explorasa-react`（与 `site` 下载链接一致）。
- Release tag：`v{major}.{minor}.{patch}`，与 `tauri.conf.json` version 对齐。
- **Latest 通道**：正式 Release（非 prerelease）附加 `latest.json`。

### 3.2 `latest.json` 格式（静态）

由 `tauri-action` 生成，或 CI 从各 job artifact 拼装：

```json
{
  "version": "2.2.0",
  "notes": "…",
  "pub_date": "2026-07-25T12:00:00Z",
  "platforms": {
    "darwin-aarch64": {
      "url": "https://github.com/systembugtj/explorasa-react/releases/download/v2.2.0/Explorasa_2.2.0_aarch64.app.tar.gz",
      "signature": "<contents of .sig file>"
    },
    "linux-x86_64": {
      "url": "https://github.com/systembugtj/explorasa-react/releases/download/v2.2.0/Explorasa_2.2.0_amd64.AppImage",
      "signature": "<contents of .sig file>"
    }
  }
}
```

### 3.3 客户端 endpoint 配置

```json
{
  "bundle": {
    "createUpdaterArtifacts": true
  },
  "plugins": {
    "updater": {
      "pubkey": "<explorasa.key.pub content>",
      "endpoints": [
        "https://github.com/systembugtj/explorasa-react/releases/latest/download/latest.json"
      ]
    }
  }
}
```

**注意**：`releases/latest` 指向**最新正式 Release**；prerelease 不会成为 `latest`，P1 再定义 beta 通道 URL。

### 3.4 发版清单（维护者）

1. 更新 `CHANGELOG` / Release notes
2. Bump `apps/desktop/package.json` + `src-tauri/Cargo.toml` + `tauri.conf.json` version
3. `git tag vX.Y.Z && git push origin vX.Y.Z`
4. CI 绿 → GitHub Release 页面核对资产与 `latest.json`
5. 旧版客户端手测「检查更新」→ 安装 → 重启验证版本号

---

## 4. 应用内集成

### 4.1 Rust

| 文件 | 变更 |
|------|------|
| `src-tauri/Cargo.toml` | `tauri-plugin-updater`、`tauri-plugin-process`（桌面 target） |
| `src-tauri/src/lib.rs` | 注册 updater / process 插件 |
| `src-tauri/capabilities/*.json` | `updater:default`、`process:allow-restart` 等权限 |

### 4.2 前端

| 文件 | 职责 |
|------|------|
| `src/app/updater.ts` | `check()` → dialog → `downloadAndInstall()` → `relaunch()` |
| `src/api/updater-bridge.ts` | 封装 `@tauri-apps/plugin-updater` |
| 设置 / 关于 UI | 「检查更新」按钮；显示当前版本 |
| `App.tsx` 或 bootstrap | 可选 `checkOnStartup`（读 configSlice） |

### 4.3 配置项（`configSlice`）

```ts
updater: {
  checkOnStartup: boolean;      // default false
  lastCheckTimestamp?: number;
}
```

### 4.4 错误处理

| 场景 | 行为 |
|------|------|
| 无网络 | Toast：检查失败，可重试 |
| 已是最新 | 「当前已是最新版本」 |
| 签名校验失败 | 拒绝安装；日志记录；不上传 |
| 下载中断 | 可重试；不部分安装 |

---

## 5. 安全与合规

- Updater **强制** Ed25519 签名校验；HTTPS endpoint（`dangerousInsecureTransportProtocol` 禁止生产开启）。
- GitHub Secrets 最小权限；私钥与 Apple 证书不进仓库。
- macOS 公证避免「已损坏」误报。
- Release 资产 SHA256 可选写入 Release body 供用户手动校验。

---

## Implementation Checklist

### 密钥与配置

- ⬜ 生成 `tauri signer` 密钥对；公钥入 `tauri.conf.json`
- ⬜ GitHub Secrets：`TAURI_SIGNING_PRIVATE_KEY`、`TAURI_SIGNING_PRIVATE_KEY_PASSWORD`
- ⬜ macOS Secrets：证书、notary 凭据（维护者文档化，不入库）
- ⬜ `bundle.createUpdaterArtifacts: true`
- ⬜ `plugins.updater` endpoints 指向 GitHub Releases

### CI/CD

- ⬜ `.github/workflows/release.yml`（tag 触发）
- ⬜ macOS job：build + sign + notarize + upload
- ⬜ Linux job：AppImage + upload
- ⬜ Release job：`latest.json` + GitHub Release 创建
- ⬜ 版本号 tag 与 `tauri.conf.json` 一致性检查

### 应用

- ⬜ 注册 `tauri-plugin-updater` / `process`
- ⬜ `updater.ts` + 设置页「检查更新」
- ⬜ capabilities 权限
- ⬜ Jest：mock updater bridge 单元测试
- ⬜ 文档：`README` 发版小节

### 验收（P0）

- ⬜ 本地签名构建产出 `.sig` 文件
- ⬜ CI 发测试 tag；Release 含 `latest.json` 与各平台资产
- ⬜ macOS：旧版 → 检查更新 → 安装 → 重启后新版本
- ⬜ Linux：同上（AppImage）
- ⬜ 签名被篡改时更新被拒绝
- ⬜ `pnpm clippy` / `pnpm --filter @explorasa/desktop test` 绿

---

## Dependencies

- Tauri 2.11+、`tauri-apps/tauri-action`
- Apple Developer Program（macOS 签名/公证）
- GitHub Actions 分钟额度（macOS runner）
- 已有：`tauri-plugin-dialog`、RFC-032 AppShell（关于/设置入口）

---

## Risks

| 风险 | 缓解 |
|------|------|
| 私钥泄露 | Secrets + 密钥轮换文档；旧版 pubkey 无法轮换已发客户端 |
| macOS 公证失败 | CI 失败阻断发布；本地 `notarytool log` 排错 |
| Linux glibc 过新 | 固定旧 runner；Release notes 注明环境 |
| GitHub API 限流 | `GITHUB_TOKEN` 默认权限；大文件用 Release assets |
| 用户拒绝更新 | 非强制；保留手动下载 `.dmg`/`.AppImage` |

---

## References

- [Tauri Updater Plugin (v2)](https://v2.tauri.app/plugin/updater/)
- [tauri-apps/tauri-action](https://github.com/tauri-apps/tauri-action)
- [Tauri Code Signing](https://v2.tauri.app/distribute/sign/macos/)
- 站点下载链接：`site/src/App.tsx` → GitHub Releases
