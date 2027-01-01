---
name: explorasa-layout-management
description: >-
  Goofy desktop shell layout contract — custom title bar, AppShell hierarchy,
  per-pane chrome, theme surface CSS vars. Use when changing App.tsx layout,
  title bar, DeviceBar placement, status bar, or preventing layout regressions.
---

# Goofy Layout Management

## When to use

- Editing `App.tsx`, `AppShell`, `CustomTitleBar`, `FilePane` chrome, or Tauri window title config
- User reports layout regression (missing title bar, status bar, DeviceBar moved, fixed overlays)
- Adding UI to the app shell (must fit the hierarchy below)

## Shell hierarchy (do not reorder without RFC)

```
ThemeSwitcher          ← theme CSS vars only; NO fixed toolbar buttons
└─ AppShell            ← document-flow title bar + flex column
   ├─ CustomTitleBar   ← drag region; TitleBarActions (theme/settings) on the right
   ├─ BookmarkBar      ← optional; layout.showToolbar
   ├─ SplitterLayout   ← relative flex-1 parent; FilePane ×2
   ├─ UserCommandsPanel
   ├─ CommandBar       ← optional; layout.showCommandBar
   └─ transfer status  ← only when activeOps non-empty
```

## Per-pane (`FilePane`) — stays inside each pane

| Block | Control |
|-------|---------|
| DeviceBar | `layout.showDriveButtons` |
| Path breadcrumb | always |
| File table | flex-1 min-h-0 |
| Status bar (items + 新建/删除) | `layout.showStatusBar`; **must** use `shrink-0` |

**Never** move DeviceBar to app level or merge panes into `AppTopChrome` without explicit RFC.

## Custom title bar (Tauri)

| Item | Location |
|------|----------|
| Config | `apps/desktop/src-tauri/tauri.conf.json` — `titleBarStyle: Overlay`, `hiddenTitle: true` |
| Rust | `macos_window.rs` — enforce Overlay + empty native title |
| React | `CustomTitleBar` — **document flow** first row in `AppShell`, not `fixed` |
| Height | `titleBarConstants.ts` → `CUSTOM_TITLE_BAR_HEIGHT_PX` (32) |
| Scroll | `html/body/#root { overflow: hidden }`; `AppShell` resets scroll on mount |

## Theme surfaces (top/bottom must match)

Shell chrome uses CSS classes from `packages/ui/src/styles/theme-surfaces.css`:

| Class | Variables |
|-------|-----------|
| `surface-app` | `--color-bg-primary` |
| `surface-titlebar` | `--color-toolbar-bg`, `--color-border`, `--color-titlebar-text` |
| `surface-panel` | `--color-bg-panel` (DeviceBar, breadcrumb row) |
| `surface-statusbar` | `--color-statusbar-bg` |
| `surface-commandbar` | `--color-bg-secondary` |

**Do not** hardcode `bg-teal-*`, `bg-gray-900`, `dark:bg-*` on shell layers. Dark built-in theme is **Solarized Dark** (`configSlice` `DARK_THEME`).

## Regression checklist (run before marking done)

1. `pnpm --filter @goofy/desktop test`
2. Playwright or Tauri shell: title bar visible at `top: 0`, not scrolled off
3. Theme/settings in title bar right, not `fixed` on pane
4. Both panes show status bar when `showStatusBar` true
5. DeviceBar per pane when `showDriveButtons` true
6. Title bar + command bar + status bar colors follow active theme

## References

- RFC: `.spec/rfc/032-top-header-and-device-bar-layout-refactoring.md`
- Tauri: https://v2.tauri.app/learn/window-customization/
