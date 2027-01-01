---
name: Goofy
description: A high-density, dual-pane desktop file manager with a warm forest-and-paper visual system.
colors:
  light-surface-primary: "#fbf8f0"
  light-surface-secondary: "#f0e9da"
  light-surface-panel: "#e8dfcd"
  light-text-primary: "#292b26"
  light-text-secondary: "#55594f"
  light-border: "#b9b19f"
  light-accent: "#a84714"
  light-accent-hover: "#87380f"
  light-selection: "#dbe7d1"
  light-scrollbar: "#a69e8e"
  light-toolbar: "#244737"
  light-statusbar: "#e6ddcc"
  dark-surface-primary: "#1c2822"
  dark-surface-secondary: "#26372d"
  dark-surface-panel: "#2b3d32"
  dark-text-primary: "#f0e8d6"
  dark-text-secondary: "#c0c6b8"
  dark-border: "#536557"
  dark-accent: "#f0a15b"
  dark-accent-hover: "#ffc27b"
  dark-selection: "#405a43"
  dark-scrollbar: "#738375"
  dark-toolbar: "#1a3127"
  dark-statusbar: "#23362b"
typography:
  body:
    fontFamily: '"Avenir Next", "Segoe UI", system-ui, sans-serif'
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: '"Avenir Next", "Segoe UI", system-ui, sans-serif'
    fontSize: "12px"
    fontWeight: 400
  mono:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "12px"
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
  2xl: "16px"
  full: "9999px"
spacing:
  1: "4px"
  2: "8px"
  3: "12px"
  4: "16px"
  6: "24px"
components:
  button-primary:
    backgroundColor: "var(--color-accent)"
    textColor: "var(--color-bg-primary)"
    rounded: "{rounded.sm}"
    padding: "2px 8px"
  button-primary-hover:
    backgroundColor: "var(--color-accent-hover)"
  button-titlebar:
    backgroundColor: "var(--color-toolbar-bg)"
    textColor: "var(--color-titlebar-text)"
    rounded: "{rounded.md}"
    size: "32px"
  input-command:
    backgroundColor: "var(--color-bg-primary)"
    textColor: "var(--color-text-primary)"
    typography: "{typography.mono}"
    rounded: "{rounded.sm}"
    padding: "2px 8px"
  surface-panel:
    backgroundColor: "var(--color-bg-panel)"
    textColor: "var(--color-text-primary)"
  file-table-header:
    height: "48px"
    padding: "8px"
  surface-statusbar:
    backgroundColor: "var(--color-statusbar-bg)"
    textColor: "var(--color-text-secondary)"
    height: "28px"
---

# Design System: Goofy

## Overview

**Creative North Star: "The Two-Pane Flight Deck"**

Goofy gives personal power users two persistent directory panes for inspecting, comparing, and operating on files. Its visual language is a compact desktop work surface: forest-toned chrome surrounds dense file tables, while narrow dividers and column headers keep metadata easy to scan. The high-flying dog is the product signature, carried by the approved app mark and title area rather than repeated through file content.

The built shell has dark Forest and light Paper theme tokens, a configurable file-table layout, and compact local date and time values. Some table backgrounds and selection states still use generic Tailwind colors instead of the shell theme variables, so those states are documented as implementation details rather than a normalized palette rule. Character cues stay outside filenames, metadata, selection state, and operation feedback. The current review images show a 20-row browser mock with archive icons and short local timestamps; they are mock captures, not evidence of native Tauri shell rendering or native title-bar behavior.

**Key Characteristics:**
- Keep both directory panes visible as the core working surface.
- Use forest and paper theme tokens to distinguish shell, panel, and status-bar surfaces.
- Keep file names and metadata dense, plain, and legible.
- Use the approved Goofy dog mark as the product cue; leave file rows and operation feedback literal.

## Colors

The two built-in themes share a forest-and-warm-accent identity while reversing the surface and text contrast for dark and light workspaces.

### Primary
- **Paper-theme Burnt Orange:** The light theme's action accent for links, primary actions, and keyboard focus.
- **Forest-theme Soft Orange:** The dark theme's action accent and its brighter hover state.

### Secondary
- **Forest Green:** The stable brand surface on the toolbar and title bar; deeper forest tones separate dark-theme chrome from the file list.

### Neutral
- **Warm Paper:** The light app surface and lighter paper layers used by bars and panels.
- **Forest Charcoal:** The dark app surface and the elevated forest-green shell layers.
- **Ink and Pale Text:** Primary and secondary text in each theme, paired with the theme-specific border and scrollbar colors.
- **Soft Green Selection:** The theme palette includes a green selection color; the desktop and shared table implementations currently add their own blue/teal row-state treatments, so do not infer one universal selection treatment from this token alone.

**The Quiet Accent Rule.** Keep the orange accent on actions, links, and keyboard focus; use the forest palette for stable shell surfaces and keep file-type colors semantically separate.

## Typography

**Display Font:** None; the interface does not use a display face.
**Body Font:** Avenir Next (with Segoe UI and system UI fallbacks).
**Label/Mono Font:** The same system sans stack for labels; a system monospace stack for command and path-oriented text.

**Character:** The system sans stack keeps navigation and metadata neutral and familiar. Monospace is reserved for command-oriented fields and text where fixed-width characters aid inspection.

### Hierarchy
- **Body** (400, inherited browser size, 1.5 line-height): General interface and file-list text.
- **Title** (600, 14px utility size): Compact product identity in the title area.
- **Label** (regular, 12px utility size): Supporting metadata and compact controls.
- **Command / Path** (regular, 12px utility size, monospace): Command input and path-oriented values.

## Layout

The desktop work surface places two file panes side by side, divided by a visible center boundary. Each pane keeps its path/device controls, sortable and resizable columns, independently scrollable file rows, and a compact status strip close to the content it describes. The title bar, toolbar, status bars, and command bar remain shallow bands around the tables. Column widths and visibility are configurable; the default column preset favors name, size, modification time, and type. The configured default row height is 28px, and users can change it.

**The Pane-First Rule.** Preserve the two-pane file workflow and keep file metadata readable before adding identity decoration or extra display chrome.

## Elevation & Depth

The shell uses tonal surface changes and borders for persistent separation. Shadows are reserved for transient overlays such as menus, progress notices, and dialogs; the file panes themselves remain primarily flat and grid-defined.

## Shapes

File rows and table divisions use a mostly rectangular geometry. Compact controls and command fields use gently rounded corners; dialogs and floating menus use larger radii. Dividers, row borders, and the focused/selected row markers carry structure more often than container shadows. The app mark keeps its rounded-square silhouette.

## Components

### Buttons
- **Shape:** Compact controls use softly rounded corners (4px); the title-bar icon buttons use 6px corners.
- **Primary:** The theme-aware accent action uses the active theme accent with its primary surface as text color; the command action uses compact 8px horizontal and 2px vertical padding.
- **Hover / Focus:** Accent actions shift to the theme hover accent. Global keyboard focus uses a 2px outline with a 2px offset.
- **Title-bar actions:** Icon-only controls occupy a 32px square hit area and use a subtle accent-tinted hover surface.

### Inputs / Fields
- **Style:** Command fields use the pane surface, a 1px theme border, compact 8px horizontal padding, and monospace text.
- **Focus:** The border changes to the active theme accent; keyboard focus also receives the global visible outline.

### Navigation
The title bar carries the Goofy mark and product name on the forest toolbar surface. A compact breadcrumb/device strip sits at the top of each pane and follows the panel surface colors. Navigation stays functional and text-led.

### File Table
The signature component is a dense, selectable, resizable-column table. Column headings stay distinct with borders and weight; filename color rules identify file categories without turning the product palette into metadata decoration. Selection visuals currently differ between the desktop table and the shared table component: the desktop table uses a blue-tinted fill and leading marker, while the shared table uses cursor/selection tint with inset rings. Keep this implementation difference explicit rather than documenting it as one settled component contract.

## Do's and Don'ts

### Do:
- **Do** keep the two file panes and their independent metadata columns legible.
- **Do** use the active theme's surface variables for app chrome, pane headers, and command fields.
- **Do** keep the 2px keyboard-focus outline visible.
- **Do** reserve the dog mark for product identity and keep file metadata literal.

### Don't:
- **Don't** let character cues enter file names, metadata, selection state, or operation feedback.
- **Don't** use file-type colors as substitutes for the forest-and-orange brand palette.
- **Don't** describe browser mock captures as native Tauri shell evidence.
