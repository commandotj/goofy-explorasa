# RFC-024: Native Dialogs & Startup Preferences

**Status:** Implemented

| 字段         | 值                                      |
| ------------ | --------------------------------------- |
| **编号**     | RFC-024                                 |
| **标题**     | Native Dialogs & Startup Preferences    |
| **阶段**     | Phase 6 — TC Parity Closure             |
| **作者**     | Explorasa Core Team                     |
| **创建日期** | 2026-07-24                              |
| **最后更新** | 2026-07-24                              |
| **依赖**     | RFC-014、RFC-012                        |

---

## Summary

关闭 **RFC-014** P1/P2：**Tauri 原生选目录** `defaultPath`、**用户可配置首选启动目录**（覆盖 home）。

---

## 结案与实现对照（2026-07-24）

| RFC 陈述 | 结论 | 证据 |
|----------|------|------|
| P0：File → Open 原生选目录 | ✅ | `useNativeDialogs` + `@tauri-apps/plugin-dialog` |
| P0：`defaultPath = effectiveDir` | ✅ | `dialog-bridge.ts` + `effectiveDir.ts` |
| P0：File → Save 另存为 | ✅ | 焦点窗格首个选中文件 → `save` 对话框 → `copyFiles` |
| P1：启动目录设置 | ✅ | `SettingsDialog` 常规 Tab + `configSlice.startup` |
| P1：与 RFC-002 不冲突 | ✅ | 非空恢复路径优先；启动偏好仅填空标签 |

---

## Goals

### P0

1. 菜单 **打开文件夹**、**另存为** 使用 `tauri-plugin-dialog`，`defaultPath = effectiveDir(焦点窗格, home)`。 — **已交付**
2. 与 RFC-014 `effectiveDir()` 对齐。 — **已交付**

### P1

3. 设置项：**启动时打开目录**（home / 上次路径 / 自定义路径）。 — **已交付**
4. 与 RFC-002 持久化不冲突（自定义仅作空路径 fallback）。 — **已交付**

---

## Implementation Details（检查清单）

- [x] `tauri-plugin-dialog` 依赖与 `dialog:default` capability
- [x] `dialog-bridge.ts`：`openDirectoryDialog` / `saveFileDialog`
- [x] `useNativeDialogs`：菜单 `open` / `save` 接线
- [x] `SettingsDialog` 常规 Tab：启动目录选项
- [x] `startupDir.ts`：`resolveBootstrapPath` + Jest
- [x] `App.tsx` bootstrap 尊重启动偏好与标签恢复

---

## 核心代码索引

`apps/desktop/src/api/dialog-bridge.ts` · `hooks/useNativeDialogs.ts` · `utils/startupDir.ts` · `app/configSlice.ts` · `packages/ui/src/SettingsDialog.tsx`

---

## Dependencies

- RFC-014、RFC-012、`tauri-plugin-dialog`
