import type { FileEntry } from "../api/tauri-bridge";
import { parseVirtualPath } from "../api/archive-bridge";
import {
  E2E_ARCHIVE_BAD,
  E2E_ARCHIVE_INNER,
  E2E_ARCHIVE_ROOT,
  E2E_MOCK_ENTRIES,
  mockListVfs,
} from "./archiveVfsMock";

export type E2eInvokeRecord = {
  cmd: string;
  args?: Record<string, unknown>;
};

declare global {
  interface Window {
    __E2E_INVOKE_LOG__?: E2eInvokeRecord[];
  }
}

/** Playwright 断言用：清空 invoke 记录 */
export function clearE2eInvokeLog(): void {
  if (typeof window !== "undefined") {
    window.__E2E_INVOKE_LOG__ = [];
  }
}

/** Playwright 断言用：读取 invoke 记录 */
export function getE2eInvokeLog(): E2eInvokeRecord[] {
  if (typeof window === "undefined") return [];
  return window.__E2E_INVOKE_LOG__ ?? [];
}

function recordE2eInvoke(cmd: string, args?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  const log = window.__E2E_INVOKE_LOG__ ?? [];
  log.push({ cmd, args });
  window.__E2E_INVOKE_LOG__ = log;
}

/** J4/J7：按 sources 动态生成 extract 计划 */
function mockPlanVfsOperation(args?: Record<string, unknown>) {
  const sources = (args?.sources as string[] | undefined) ?? [];
  const dest = String(args?.dest ?? "/mock/home");
  const archiveSources = sources.filter((s) => parseVirtualPath(s).isArchive);

  if (archiveSources.length > 0) {
    const head = parseVirtualPath(archiveSources[0]);
    const innerEntries = archiveSources
      .map((s) => parseVirtualPath(s).innerDir)
      .filter((inner) => inner.length > 0);
    return {
      kind: "extractArchive" as const,
      archive: head.archivePath,
      innerEntries,
      dest,
    };
  }

  if (sources.length && (args?.op === "copy" || args?.op === "move")) {
    return { kind: "fileOps" as const, type: args.op, sources, dest };
  }

  return {
    kind: "unsupported" as const,
    reason: "E2E mock: 非归档操作未模拟",
  };
}

/**
 * Playwright / Vite E2E 用 invoke 替身（无 Tauri 壳）。
 */
export async function e2eInvoke<T>(
  cmd: string,
  args?: Record<string, unknown>
): Promise<T> {
  recordE2eInvoke(cmd, args);
  switch (cmd) {
    case "list_vfs": {
      const path = String(args?.path ?? "/mock/home");
      return mockListVfs(path) as T;
    }
    case "list_dir":
      return E2E_MOCK_ENTRIES as T;
    case "get_vfs_capabilities":
      return {
        list: true,
        read: true,
        write: true,
        delete: true,
        mkdir: true,
        dragSource: true,
        dragTarget: true,
        extractToLocal: false,
      } as T;
    case "get_home_dir":
      return "/mock/home" as T;
    case "list_drives":
      return [] as T;
    case "load_bookmarks":
      return {
        version: 1,
        categories: [
          { id: "default", name: "默认", bookmarks: [], sortOrder: 0 },
        ],
        showBar: false,
      } as T;
    case "load_config":
      return {} as T;
    case "load_user_commands":
      return { commands: [] } as T;
    case "create_dir":
    case "save_config":
    case "save_bookmarks":
      return undefined as T;
    case "delete_files":
      return "e2e-mock-delete-op" as T;
    case "copy_files":
    case "move_files":
      return "e2e-mock-file-op" as T;
    case "plan_vfs_operation":
      return mockPlanVfsOperation(args) as T;
    case "extract_archive":
      return undefined as T;
    default:
      return undefined as T;
  }
}

export const isE2eMockEnabled = (): boolean =>
  import.meta.env.VITE_E2E_MOCK === "true";

export { E2E_ARCHIVE_BAD, E2E_ARCHIVE_INNER, E2E_ARCHIVE_ROOT };
