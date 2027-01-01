# Release & Auto-Update (RFC-033)

桌面端通过 **GitHub Releases** 分发；应用内使用 **Tauri Updater**（Ed25519 签名校验）。

## 一次性：生成签名密钥

```bash
cd apps/desktop
pnpm exec tauri signer generate -w ~/.tauri/goofy.key -p "" -f --ci
```

| 文件 | 用途 |
|------|------|
| `~/.tauri/goofy.key` | **私钥** → GitHub Secret `TAURI_SIGNING_PRIVATE_KEY`（全文） |
| `~/.tauri/goofy.key.pub` | **公钥** → `src-tauri/tauri.conf.json` → `plugins.updater.pubkey` |

> 私钥丢失则已安装用户无法验证后续更新。请离线备份。

## GitHub Secrets（Release 工作流）

| Secret | 说明 |
|--------|------|
| `TAURI_SIGNING_PRIVATE_KEY` | Updater 私钥内容 |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | 私钥密码（无密码可留空） |
| `APPLE_CERTIFICATE` | Base64 `.p12`（macOS 代码签名） |
| `APPLE_CERTIFICATE_PASSWORD` | 证书密码 |
| `APPLE_SIGNING_IDENTITY` | 如 `Developer ID Application: …` |
| `APPLE_ID` | Apple ID（公证） |
| `APPLE_PASSWORD` | App-specific password 或 API key |
| `APPLE_TEAM_ID` | Team ID |

Linux job 仅需 `TAURI_SIGNING_*`。

## 发版

1. 将 `apps/desktop/package.json`、`src-tauri/Cargo.toml`、`tauri.conf.json`、`src/constants/release.ts` 中版本号 bump 为同一 SemVer。
2. 提交并打 tag：

```bash
git tag v2.2.0
git push origin v2.2.0
```

3. `.github/workflows/release.yml` 构建 macOS / Linux 产物并创建 GitHub Release（含 `latest.json`）。
4. 用**上一版本**客户端：设置 → 检查更新，验证安装与重启。

## 本地签名构建（可选）

```bash
export TAURI_SIGNING_PRIVATE_KEY="$(cat ~/.tauri/goofy.key)"
export TAURI_SIGNING_PRIVATE_KEY_PASSWORD=""
pnpm --filter @goofy/desktop run tauri:build
```

产物含 `.sig` 与 updater bundle（macOS `.app.tar.gz`、Linux `.AppImage`）。
