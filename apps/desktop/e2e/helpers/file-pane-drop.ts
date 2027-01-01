import { test, expect, type Page } from "@playwright/test";

const DROP_COMMIT_EVENT = "goofy:file-pane-drop-commit";

type E2eInvokeRecord = { cmd: string; args?: Record<string, unknown> };

export async function resetInvokeLog(page: Page) {
  await page.evaluate(() => {
    window.__E2E_INVOKE_LOG__ = [];
  });
}

export async function readInvokeLog(page: Page): Promise<E2eInvokeRecord[]> {
  return page.evaluate(() => window.__E2E_INVOKE_LOG__ ?? []);
}

export async function waitForPaneReady(page: Page) {
  const pane0 = page.getByTestId("file-pane-0");
  const pane1 = page.getByTestId("file-pane-1");
  await expect(pane0).toBeVisible({ timeout: 15_000 });
  await expect(pane1).toBeVisible({ timeout: 15_000 });
  await expect(pane0.locator('[data-row-index="0"]')).toBeVisible({
    timeout: 15_000,
  });
  return { pane0, pane1 };
}

/** Playwright dragTo 或 DOM 事件：跨窗格 HTML5 拖放 */
export async function crossPaneDrop(
  page: Page,
  options: { targetPaneIndex: 0 | 1; moveOnDrop: boolean },
) {
  const { targetPaneIndex, moveOnDrop } = options;
  const sourceRow = page
    .getByTestId("file-pane-0")
    .locator('[data-row-index="0"]');
  const targetPane = page.getByTestId(`file-pane-${targetPaneIndex}`);

  await sourceRow.click();

  if (moveOnDrop && targetPaneIndex !== 0) {
    await page.evaluate(() => {
      const row = document.querySelector(
        '[data-testid="file-pane-0"] [data-row-index="0"]',
      ) as HTMLElement | null;
      const zone = document.querySelector(
        '[data-testid="file-pane-1"] .flex-1.min-h-0.relative',
      ) as HTMLElement | null;
      if (!row || !zone) throw new Error("E2E: drag row or drop zone missing");

      const dataTransfer = new DataTransfer();
      row.dispatchEvent(
        new DragEvent("dragstart", { bubbles: true, cancelable: true, dataTransfer }),
      );
      window.dispatchEvent(
        new MouseEvent("mouseup", { shiftKey: true, bubbles: true, cancelable: true }),
      );
      zone.dispatchEvent(
        new DragEvent("drop", {
          bubbles: true,
          cancelable: true,
          dataTransfer,
          shiftKey: true,
        }),
      );
      row.dispatchEvent(
        new DragEvent("dragend", { bubbles: true, dataTransfer }),
      );
    });
    await page.waitForTimeout(200);
    return;
  }

  await sourceRow.dragTo(targetPane, {
    targetPosition: { x: 40, y: targetPaneIndex === 0 ? 120 : 80 },
  });
  await page.waitForTimeout(200);
}

/** 直接派发 drop commit（测 App 接线，不依赖 HTML5 时序） */
export async function dispatchDropCommit(
  page: Page,
  detail: {
    sourcePaneIndex: 0 | 1;
    paths: string[];
    kind: "copy" | "move";
  },
) {
  await page.evaluate(
    ({ eventName, payload }) => {
      window.dispatchEvent(
        new CustomEvent(eventName, { detail: payload }),
      );
    },
    { eventName: DROP_COMMIT_EVENT, payload: detail },
  );
  await page.waitForTimeout(150);
}
