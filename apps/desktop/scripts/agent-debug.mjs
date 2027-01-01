#!/usr/bin/env node
/**
 * Agent-facing debug helpers — run via `pnpm agent:debug <cmd>` from apps/desktop.
 * Cursor agent should use these instead of asking the user to attach a debugger.
 */
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DESKTOP_ROOT = join(__dirname, "..");
const REPO_ROOT = join(DESKTOP_ROOT, "..", "..");

const { port: DEV_PORT } = JSON.parse(
    readFileSync(join(DESKTOP_ROOT, "config", "desktop-dev-port.json"), "utf8"),
);
const DEV_URL = `http://localhost:${DEV_PORT}`;

const COMMANDS = {
    health: cmdHealth,
    url: cmdUrl,
    "rust-test": cmdRustTest,
    jest: cmdJest,
    "e2e-smoke": cmdE2eSmoke,
    "e2e-file-ops": cmdE2eFileOps,
    vite: cmdVite,
};

const cmd = process.argv[2];
if (!cmd || !COMMANDS[cmd]) {
    console.error(
        `Usage: pnpm agent:debug <${Object.keys(COMMANDS).join("|")}>\n` +
            `  health     — HTTP probe Vite dev server\n` +
            `  url        — print dev URL for Playwright / Chrome MCP\n` +
            `  vite       — foreground Vite (agent backgrounds via Shell block_until_ms:0)\n` +
            `  rust-test  — cargo test (optional: filter arg)\n` +
            `  jest       — Jest unit tests (optional: pattern arg)\n` +
            `  e2e-smoke  — Playwright smoke (starts Vite via playwright webServer)\n` +
            `  e2e-file-ops — F7/F8 + menu-command bridge (VITE_E2E_MOCK)`,
    );
    process.exit(cmd ? 1 : 0);
}

await COMMANDS[cmd]();

async function cmdHealth() {
    try {
        const res = await fetch(DEV_URL, { signal: AbortSignal.timeout(5000) });
        console.log(JSON.stringify({ ok: res.ok, status: res.status, url: DEV_URL }));
        process.exit(res.ok ? 0 : 1);
    } catch (err) {
        console.log(
            JSON.stringify({
                ok: false,
                url: DEV_URL,
                error: err instanceof Error ? err.message : String(err),
            }),
        );
        process.exit(1);
    }
}

function cmdUrl() {
    console.log(DEV_URL);
}

function cmdVite() {
    const child = spawn("pnpm", ["run", "dev"], {
        cwd: DESKTOP_ROOT,
        stdio: "inherit",
        env: { ...process.env, TAURI_ENV_DEBUG: "true" },
    });
    child.on("exit", (code) => process.exit(code ?? 1));
}

async function cmdRustTest() {
    const filter = process.argv[3];
    const args = ["test", "-p", "goofy"];
    if (filter) args.push(filter);
    await run("cargo", args, REPO_ROOT);
}

async function cmdJest() {
    const pattern = process.argv[3];
    const args = ["run", "test"];
    if (pattern) args.push("--", pattern);
    await run("pnpm", args, DESKTOP_ROOT);
}

async function cmdE2eSmoke() {
    await run(
        "pnpm",
        ["exec", "playwright", "test", "e2e/smoke.spec.ts"],
        DESKTOP_ROOT,
        { E2E_TEST: "1" },
    );
}

async function cmdE2eFileOps() {
    await run(
        "pnpm",
        ["exec", "playwright", "test", "e2e/file-ops-keyboard.spec.ts", "e2e/file-pane-menu-command.spec.ts", "e2e/file-pane-toolbar.spec.ts", "e2e/menu-actions.spec.ts", "e2e/file-pane-drop-commit.spec.ts", "e2e/file-pane-drag-drop.spec.ts"],
        DESKTOP_ROOT,
        { E2E_TEST: "1", CI: "1" },
    );
}

function run(command, args, cwd, extraEnv = {}) {
    return new Promise((resolve, reject) => {
        const child = spawn(command, args, {
            cwd,
            stdio: "inherit",
            env: { ...process.env, ...extraEnv },
        });
        child.on("error", reject);
        child.on("exit", (code) =>
            code === 0 ? resolve() : reject(new Error(`${command} exited ${code}`)),
        );
    });
}
