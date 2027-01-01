import {
  checkForAppUpdates,
  shouldCheckOnStartup,
} from "../updater";
import { UPDATER_CHECK_INTERVAL_MS } from "../../constants/release";

jest.mock("@tauri-apps/plugin-updater", () => ({
  check: jest.fn(),
}));

jest.mock("@tauri-apps/plugin-dialog", () => ({
  ask: jest.fn(),
  message: jest.fn(),
}));

jest.mock("@tauri-apps/plugin-process", () => ({
  relaunch: jest.fn(),
}));

jest.mock("../../api/tauri-runtime", () => ({
  isTauriRuntime: jest.fn(),
}));

import { check } from "@tauri-apps/plugin-updater";
import { ask, message } from "@tauri-apps/plugin-dialog";
import { relaunch } from "@tauri-apps/plugin-process";
import { isTauriRuntime } from "../../api/tauri-runtime";

const mockCheck = check as jest.MockedFunction<typeof check>;
const mockAsk = ask as jest.MockedFunction<typeof ask>;
const mockMessage = message as jest.MockedFunction<typeof message>;
const mockRelaunch = relaunch as jest.MockedFunction<typeof relaunch>;
const mockIsTauriRuntime = isTauriRuntime as jest.MockedFunction<typeof isTauriRuntime>;

describe("shouldCheckOnStartup", () => {
  beforeEach(() => {
    mockIsTauriRuntime.mockReturnValue(true);
  });

  it("returns false when disabled or not in Tauri", () => {
    expect(shouldCheckOnStartup(false, undefined)).toBe(false);
    mockIsTauriRuntime.mockReturnValue(false);
    expect(shouldCheckOnStartup(true, undefined)).toBe(false);
  });

  it("returns true on first check when enabled", () => {
    expect(shouldCheckOnStartup(true, undefined)).toBe(true);
  });

  it("respects 24h interval", () => {
    const now = 1_000_000;
    const recent = now - UPDATER_CHECK_INTERVAL_MS + 1;
    const stale = now - UPDATER_CHECK_INTERVAL_MS;
    expect(shouldCheckOnStartup(true, recent, now)).toBe(false);
    expect(shouldCheckOnStartup(true, stale, now)).toBe(true);
  });
});

describe("checkForAppUpdates", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsTauriRuntime.mockReturnValue(true);
  });

  it("skips outside Tauri runtime", async () => {
    mockIsTauriRuntime.mockReturnValue(false);
    await expect(checkForAppUpdates()).resolves.toEqual({ status: "skipped" });
  });

  it("reports up to date when no update", async () => {
    mockCheck.mockResolvedValue(null);
    const result = await checkForAppUpdates();
    expect(result).toEqual({ status: "up_to_date" });
    expect(mockMessage).toHaveBeenCalled();
  });

  it("installs when user accepts update", async () => {
    const update = {
      version: "9.9.9",
      body: "notes",
      downloadAndInstall: jest.fn().mockResolvedValue(undefined),
    };
    mockCheck.mockResolvedValue(update as never);
    mockAsk.mockResolvedValue(true);

    const result = await checkForAppUpdates();
    expect(result).toEqual({ status: "update_installed" });
    expect(update.downloadAndInstall).toHaveBeenCalled();
    expect(mockRelaunch).toHaveBeenCalled();
  });

  it("uses approved display name in update confirmation", async () => {
    const update = {
      version: "9.9.9",
      body: "notes",
      downloadAndInstall: jest.fn(),
    };
    mockCheck.mockResolvedValue(update as never);
    mockAsk.mockResolvedValue(false);

    await checkForAppUpdates();

    expect(mockAsk).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ title: "Goofy 更新" })
    );
  });

  it("silent mode does not message when up to date", async () => {
    mockCheck.mockResolvedValue(null);
    await checkForAppUpdates({ silent: true });
    expect(mockMessage).not.toHaveBeenCalled();
  });
});
