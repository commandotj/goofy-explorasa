import { test, expect } from "@playwright/test";
import {
  crossPaneDrop,
  readInvokeLog,
  resetInvokeLog,
  waitForPaneReady,
} from "./helpers/file-pane-drop";

test.beforeEach(async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await resetInvokeLog(page);
  await waitForPaneReady(page);
});

test("pane drop without shift invokes copy_files", async ({ page }) => {
  await crossPaneDrop(page, { targetPaneIndex: 1, moveOnDrop: false });

  const log = await readInvokeLog(page);
  expect(log.filter((e) => e.cmd === "copy_files").length).toBeGreaterThanOrEqual(
    1,
  );
  expect(log.some((e) => e.cmd === "move_files")).toBe(false);
});

test("pane shift drop invokes move_files", async ({ page }) => {
  await crossPaneDrop(page, { targetPaneIndex: 1, moveOnDrop: true });

  const log = await readInvokeLog(page);
  expect(log.filter((e) => e.cmd === "move_files").length).toBeGreaterThanOrEqual(
    1,
  );
  expect(log.some((e) => e.cmd === "copy_files")).toBe(false);
});

for (const timing of [
  "before", "during", "reverse", "release", "native-release", "cancel", "native-cancel",
] as const) {
  test(`Shift drag: ${timing}`, async ({ page }) => {
    const row = (pane: number) =>
      page.getByTestId(`file-pane-${pane}`).locator('[data-row-index="0"]');
    const start = await row(timing === "reverse" ? 1 : 0).boundingBox();
    const end = await row(timing === "reverse" ? 0 : 1).boundingBox();
    const shiftDuringDrag = timing === "during" || timing.startsWith("native-");
    const release = timing === "release" || timing === "native-release";
    const cancel = timing === "cancel" || timing === "native-cancel";
    if (!start || !end) throw new Error("Missing file row");
    // Use real mouse gestures: dispatching dragstart would hide a blocked drag.
    await page.mouse.move(start.x + 80, start.y + start.height / 2);
    if (!shiftDuringDrag) await page.keyboard.down("Shift");
    await page.mouse.down();
    await page.mouse.move(start.x + 130, start.y + start.height / 2, { steps: 5 });
    if (shiftDuringDrag) await page.keyboard.down("Shift");
    await page.mouse.move(end.x + 60, end.y + end.height / 2, { steps: 8 });
    if (release) await page.keyboard.up("Shift");
    if (cancel) await page.keyboard.press("Escape");
    if (!cancel) await page.mouse.move(end.x + 100, end.y + end.height / 2, { steps: 3 });
    await page.mouse.up();
    if (!release) await page.keyboard.up("Shift");

    const operations = async () => (await readInvokeLog(page))
      .filter(({ cmd }) => cmd === "move_files" || cmd === "copy_files")
      .map(({ cmd }) => cmd);
    if (cancel) {
      // Let the dragend fallback run, then check that a new drag works normally.
      await page.waitForTimeout(100);
      expect(await operations()).toEqual([]);
      await crossPaneDrop(page, { targetPaneIndex: 1, moveOnDrop: false });
      expect(await operations()).toEqual(["copy_files"]);
    } else {
      await expect.poll(operations).toEqual([release ? "copy_files" : "move_files"]);
    }
  });
}

test("Shift clicking a file selects a range without starting a drag", async ({ page }) => {
  const source = page.getByTestId("file-pane-0");
  const rows = source.locator("[data-row-index]");
  await rows.nth(0).click();
  await rows.nth(2).click({ modifiers: ["Shift"] });
  await expect(source.getByLabel("Select row").and(source.locator(":checked"))).toHaveCount(3);
  const ops = (await readInvokeLog(page)).filter(({ cmd }) => cmd === "plan_vfs_operation");
  expect(ops).toHaveLength(0);
});

test("shift click before drag does not force move", async ({ page }) => {
  const row = page
    .getByTestId("file-pane-0")
    .locator('[data-row-index="0"]');
  await page.keyboard.down("Shift");
  await row.click();
  await page.keyboard.up("Shift");

  await crossPaneDrop(page, { targetPaneIndex: 1, moveOnDrop: false });

  const log = await readInvokeLog(page);
  expect(log.some((e) => e.cmd === "copy_files")).toBe(true);
  expect(log.some((e) => e.cmd === "move_files")).toBe(false);
});

test("same-pane drop does not invoke copy or move", async ({ page }) => {
  await crossPaneDrop(page, { targetPaneIndex: 0, moveOnDrop: false });

  const log = await readInvokeLog(page);
  expect(log.some((e) => e.cmd === "copy_files")).toBe(false);
  expect(log.some((e) => e.cmd === "move_files")).toBe(false);
});
