# RFC-035 双域图标资源 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Explorasa app icon with approved 双域 design and regenerate every Tauri icon referenced by configuration.

**Architecture:** `apps/desktop/src-tauri/icons/icon.svg` stays sole authored master. Tauri official CLI derives platform raster assets into same directory. CLI output and a configuration-path check prove resource completeness; visual review covers intended two-pane readability.

**Tech Stack:** SVG, Tauri CLI 2.11.4, Jest 29, TypeScript.

## Global Constraints

- User-visible icon design: dark teal-black ground, two equal teal panes, yellow center axis, three short list lines per pane.
- `productName`, bundle ID, pnpm package name, Rust crate name, storage keys, event names, CLI paths and updater identity remain `Explorasa`.
- Use official `pnpm --filter @explorasa/desktop exec tauri icon`; add no shell wrapper.
- Scope includes approved user-visible display text. `productName` and every machine-readable identity remain unchanged.

---

### Task 1: Approved SVG master

**Files:**
- Modify: `apps/desktop/src-tauri/icons/icon.svg`

**Interfaces:**
- Consumes: approved RFC-035 visual design.
- Produces: sole authored SVG source for all platform icon resources.

- [x] **Step 1: Replace the SVG master**

Replace `icon.svg` with one 1024×1024 SVG containing only background, two pane rectangles, six list lines and a yellow center axis. Set `role="img" aria-label="双域 · Explorasa"`; use exact approved colors asserted above. Do not add transfer arrow, glow, white cards, text or filters.

### Task 2: Derive and review platform icon assets

**Files:**
- Modify: `apps/desktop/src-tauri/icons/**` (Tauri-generated platform resources)
- Modify: `apps/desktop/public/icon.svg`
- Modify: `apps/desktop/public/favicon.ico`

**Interfaces:**
- Consumes: Task 1 master at `apps/desktop/src-tauri/icons/icon.svg`.
- Produces: all `tauri.conf.json` icon paths and browser icon assets matching master.

- [x] **Step 1: Generate Tauri platform resources**

Run:

```bash
pnpm --filter @explorasa/desktop exec tauri icon src-tauri/icons/icon.svg --output src-tauri/icons
```

Expected: regenerated PNG, ICNS, ICO, Android and iOS assets under `src-tauri/icons/`.

- [x] **Step 2: Copy master to Web SVG and regenerate favicon**

Use the generated `src-tauri/icons/icon.ico` as `apps/desktop/public/favicon.ico`; copy the master SVG byte-for-byte to `apps/desktop/public/icon.svg`.

- [x] **Step 3: Verify configured bundle assets exist and are readable**

Run:

```bash
node -e 'const fs=require("fs");const c=require("./apps/desktop/src-tauri/tauri.conf.json");for (const p of c.bundle.icon) fs.accessSync(`./apps/desktop/src-tauri/${p}`, fs.constants.R_OK)'
```

Expected: exit 0; every `tauri.conf.json` bundle icon exists and is readable.

- [x] **Step 4: Inspect small and large output**

Inspect `apps/desktop/src-tauri/icons/32x32.png` and `128x128@2x.png`. Accept only if two teal panes and yellow center axis are distinct at 32px.

### Task 3: RFC state and full verification

**Files:**
- Modify: `.spec/rfc/completed/0035-shuangyu-brand-identity.md`
- Modify: `.spec/TASK_TRACKING.md`
- Modify: `.spec/ROADMAP.md`

**Interfaces:**
- Consumes: Task 1 and Task 2 evidence.
- Produces: RFC tracker records icon work complete while user-visible naming remains pending.

- [x] **Step 1: Mark implementation started before asset edit**

Change RFC-035 and both tracker entries from `⏳ Draft` to `🔨 进行中`; retain title/name checklist items unchecked.

- [x] **Step 2: Mark icon-only checklist items complete after verification**

Check master, generated-assets and icon-validation rows; leave title/menu/updater and name rows unchecked. Do not add a source-text Jest test: it detects intentional SVG edits rather than broken application behavior.

- [x] **Step 3: Run full desktop verification**

Run:

```bash
pnpm --filter @explorasa/desktop test
pnpm --filter @explorasa/desktop lint
git diff --check
```

Expected: all commands exit 0. Report unrelated failure as separate repository health, without marking RFC complete.

- [ ] **Step 4: Commit focused icon milestone**

```bash
git add .spec/ROADMAP.md .spec/TASK_TRACKING.md .spec/rfc/completed/0035-shuangyu-brand-identity.md apps/desktop/src-tauri/icons apps/desktop/public/icon.svg apps/desktop/public/favicon.ico
git commit -m "feat(desktop): add shuangyu app icon"
```

## Plan Self-Review

- Spec coverage: icon master, generated Tauri assets, Web assets, accessibility label, resource completeness, user-visible display text, tracker states and verification have tasks.
- Placeholder scan: no unresolved requirements or omitted commands.
- Consistency: master source, Tauri CLI output directory and Jest path checks all use `apps/desktop/src-tauri/icons`.

### Task 4: User-visible display name

**Files:**
- Create: `apps/desktop/src/constants/brand.ts`
- Modify: `apps/desktop/src/components/CustomTitleBar.tsx`
- Modify: `apps/desktop/src/components/__tests__/CustomTitleBar.test.tsx`
- Modify: `apps/desktop/src/app/updater.ts`
- Modify: `apps/desktop/src/app/__tests__/updater.test.ts`
- Modify: `apps/desktop/index.html`
- Modify: `apps/desktop/src-tauri/tauri.conf.json`
- Modify: `apps/desktop/src-tauri/src/menu.rs`
- Modify: `apps/desktop/e2e/example.spec.ts`
- Modify: `.spec/rfc/completed/0035-shuangyu-brand-identity.md`
- Modify: `.spec/TASK_TRACKING.md`

**Interfaces:**
- Consumes: RFC-035 approved display name `双域 · Explorasa`.
- Produces: shared frontend `APP_DISPLAY_NAME` and exact visible text in static Web, Tauri and macOS menu surfaces.

- [x] **Step 1: Write failing frontend behavior tests**

Add to `CustomTitleBar.test.tsx`:

```tsx
it("renders approved display name", () => {
  render(<CustomTitleBar isDark onThemeToggle={() => {}} onOpenSettings={() => {}} />);
  expect(screen.getByText("双域 · Explorasa")).toBeVisible();
});
```

Add to `updater.test.ts`:

```ts
it("uses approved display name in update confirmation", async () => {
  mockCheck.mockResolvedValue({ version: "9.9.9", body: "notes", downloadAndInstall: jest.fn() } as never);
  mockAsk.mockResolvedValue(false);

  await checkForAppUpdates();

  expect(mockAsk).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
    title: "双域 · Explorasa 更新",
  }));
});
```

- [x] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter @explorasa/desktop test -- --runInBand src/components/__tests__/CustomTitleBar.test.tsx src/app/__tests__/updater.test.ts`

Expected: title-bar test fails because it renders `Explorasa`; updater test fails because it passes `Explorasa 更新`.

- [x] **Step 3: Implement display-name source and consumers**

Create `src/constants/brand.ts`:

```ts
export const APP_DISPLAY_NAME = "双域 · Explorasa" as const;
```

Import that constant into `CustomTitleBar.tsx` and `updater.ts`. Replace frontend visible literals. Replace static `index.html` title, Tauri window title, macOS `SubmenuBuilder` app title and skipped E2E expected page title with `双域 · Explorasa`. Do not edit `productName`, identifier, updater endpoint, Rust crate metadata, CLI path or internal comments.

- [x] **Step 4: Run behavior tests to verify they pass**

Run: `pnpm --filter @explorasa/desktop test -- --runInBand src/components/__tests__/CustomTitleBar.test.tsx src/app/__tests__/updater.test.ts`

Expected: 6 tests pass.

- [x] **Step 5: Run full verification and align RFC**

Run:

```bash
pnpm --filter @explorasa/desktop test
pnpm --filter @explorasa/desktop lint
pnpm --filter @explorasa/desktop exec tauri icon --help
git diff --check
```

Then mark user-visible display-name checklist items complete. Keep RFC-035 `🔨 进行中` until final screenshot / native-shell verification confirms actual OS surfaces.
