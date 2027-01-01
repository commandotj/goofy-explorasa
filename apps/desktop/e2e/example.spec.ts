import { test, expect } from "@playwright/test";
import { E2E_BASE_URL } from "./constants";

// TODO: 迁移到 Tauri 后需使用 WebDriver 或 tauri-driver 进行 E2E 测试
test.skip("homepage has title", async ({ page }) => {
    await page.goto(E2E_BASE_URL);
    expect(await page.title()).toBe("Goofy");
});
