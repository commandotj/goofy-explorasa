import { test, expect } from "@playwright/test";

/**
 * macOS Tauri 上 F7/F8 常进不了 WebView；真实路径是菜单 accelerator → menu-action → triggerFilePaneCommand。
 * 本用例模拟该链路末端，确保对话框会弹出（不依赖裸 F 键）。
 */
test("file-pane command bridge opens create-dir dialog", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });

  await page.evaluate(() => {
    window.dispatchEvent(
      new CustomEvent("goofy:file-pane-command", {
        detail: { paneIndex: 0, command: "create-dir", useTrash: true },
      })
    );
  });

  await expect(page.getByTestId("create-dir-dialog")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "📁 新建文件夹" })
  ).toBeVisible();
});

test("file-pane command bridge opens delete confirm when row selected", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "networkidle" });

  const pane = page.getByTestId("file-pane-0");
  await expect(pane).toBeVisible({ timeout: 15_000 });
  await expect(pane.locator('[data-row-index="0"]')).toBeVisible({
    timeout: 15_000,
  });
  await pane.locator('[data-row-index="0"]').click();

  await page.evaluate(() => {
    window.dispatchEvent(
      new CustomEvent("goofy:file-pane-command", {
        detail: { paneIndex: 0, command: "delete", useTrash: true },
      })
    );
  });

  const dialog = page.getByTestId("delete-confirm-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "移到回收站" })).toBeVisible();
});
