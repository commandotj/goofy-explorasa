# RFC-021: FTP/SFTP Advanced

**Status:** Draft

| 字段         | 值                                      |
| ------------ | --------------------------------------- |
| **编号**     | RFC-021                                 |
| **标题**     | FTP/SFTP Advanced                       |
| **阶段**     | Phase 7 — Advanced TC                   |
| **作者**     | Explorasa Core Team                     |
| **创建日期** | 2026-07-24                              |
| **最后更新** | 2026-07-24                              |
| **依赖**     | RFC-011、RFC-013、RFC-015               |

---

## Summary

将远程客户端从「能连能传」提升到 TC 级：**FTPS**、**FXP**、**断点续传**、**被动/主动模式**、**HTTP/SOCKS 代理**、**连接管理器持久化**、**目录列表缓存**。

---

## Goals

### P0

1. **FTPS**（显式/隐式 TLS）协议选项。
2. **连接配置持久化**（加密存储密码/密钥路径）；连接管理器 UI 增删改。

### P1

3. **断点续传**（下载/上传）。
4. **FXP**（远程 → 远程直传）。
5. **被动/主动 FTP** 切换；**SOCKS/HTTP 代理**。

### P2

6. **FTP 密码管理器**（独立 vault 或系统钥匙串）；**后台下载队列**与 RFC-013 传输队列统一。

---

## Implementation Details（检查清单）

- ⬜ `crates/explorasa-remote`：FTPS 与 resume 抽象
- ⬜ `remoteSlice` + 连接配置 JSON
- ⬜ 远程列表缓存 TTL 策略
- ⬜ 集成测试（mock 服务器或 docker fixture）

---

## Dependencies

- RFC-011、RFC-013、RFC-015、`crates/explorasa-remote`
