// eslint-disable-next-line @typescript-eslint/no-require-imports -- Jest 环境显式读取 JSON
const desktopE2ePort = require("../../../config/desktop-e2e-port.json") as {
    port: number;
};

/**
 * Playwright E2E 端口与 Tauri dev（desktop-dev-port.json）隔离。
 * 登记见仓库外 `ws/prj/port.md`。
 */
describe("desktop-e2e-port 配置", () => {
    it("端口为合法 TCP 端口", () => {
        expect(typeof desktopE2ePort.port).toBe("number");
        expect(desktopE2ePort.port).toBeGreaterThan(0);
        expect(desktopE2ePort.port).toBeLessThan(65536);
    });

    it("与 ws/prj/port.md 登记的 Goofy E2E 端口一致", () => {
        expect(desktopE2ePort.port).toBe(4176);
    });

    it("不与桌面 Tauri dev 端口相同", () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const desktopDevPort = require("../../../config/desktop-dev-port.json") as {
            port: number;
        };
        expect(desktopE2ePort.port).not.toBe(desktopDevPort.port);
    });
});
