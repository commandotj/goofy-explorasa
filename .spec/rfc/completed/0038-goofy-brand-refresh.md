# RFC 0038: Goofy Brand Refresh

**Status:** Implemented

## Summary

Rename the product to Goofy and replace its generic dual-pane identity with a Goofy-inspired desktop visual system. Keep the dual-pane workflow, file operations, keyboard behavior, and information density intact.

## Problem

RFC-035 established the old visible brand and generic dual-pane icon. The owner has since directed that the product name change to Goofy and that the Goofy identity carry through the interface and icon. Current app titles, website copy, icon assets, and blue/teal styling do not express that identity consistently.

## Goals

- Use Goofy as the product name in user-visible app surfaces and current product documentation.
- Establish a coherent Goofy-inspired visual identity using forest green, warm orange, and warm ivory while preserving readable dense file tables.
- Replace the generic two-pane icon across web and Tauri icon assets from one reviewed master.
- Preserve existing navigation, file operations, selection behavior, keyboard shortcuts, settings, and pane layout.
- Keep Goofy character art confined to brand surfaces. Do not decorate file rows or operation feedback.

## Non-goals

- Changing repository slug, Git remote, updater endpoint, or release hosting. Current GitHub locations (`systembugtj/explorasa-react`) remain until a new repository location is confirmed.
- Adding or changing file-management behavior.
- Rewriting historical RFCs and archived design records.

## Design

1. Update the app display name, Tauri `productName`, window title, updater notification title, website title and heading, root README, and active agent documentation to Goofy.
2. Rename internal workspace packages (`@goofy/*`), Rust crates (`goofy`, `crates/goofy-*`), Tauri bundle identifier (`me.systembug.goofy`), DOM events (`goofy:*`), and config/storage identifiers (`goofy-config.json`, `goofy-tabs-v1`, `<config_dir>/goofy`) while adding legacy read fallbacks (`explorasa-config.json`, `explorasa-tabs-v1`, `<config_dir>/explorasa`) so existing user data is preserved.
3. Define the Goofy visual system in `apps/desktop/DESIGN.md`. Apply its light and dark palettes through the existing theme tokens and Tailwind color configuration. Keep the existing pane/table geometry and standard controls.
4. Create one icon brief and a small set of original vector candidates. Review candidates at 512, 64, 32, and 16 pixels, choose the strongest Goofy silhouette, then generate the configured Tauri icon set and web favicon assets from that source.
5. Add the app mark beside the name in the title bar. Keep character details out of task content and status cues.
6. Update affected visible-name assertions and documentation examples. Keep the GitHub repository slug (`systembugtj/explorasa-react`) intact until remote migration.

## Acceptance

- The title bar, native product name, update notifications, website heading, page title, README, and current agent guide identify the product as Goofy.
- No user-visible product surface or current product document uses the superseded display name. Historical RFCs may retain it as history.
- The app icon and favicon come from the same approved master; every configured Tauri asset has the expected dimensions and renders the same mark.
- At 16 px the icon still reads as a Goofy character cue; at 512 px the silhouette and negative-space details remain clean.
- Dark and light app screenshots show the Goofy palette with readable metadata and focus states. Text meets 4.5:1 contrast, large text meets 3:1.
- Tauri build and desktop runtime reach the existing dual-pane screen. Existing file-operation behavior and layout remain unchanged.
- Internal workspace packages (`@goofy/*`), Rust crates (`goofy`, `goofy-*`), bundle identifier (`me.systembug.goofy`), and config/storage keys (`goofy-*` with legacy read fallback) use the Goofy identity, while the GitHub repository slug and updater endpoint host (`systembugtj/explorasa-react`) remain unchanged.
