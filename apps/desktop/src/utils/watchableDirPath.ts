import { parseVirtualPath } from "../api/archive-bridge";
import { isRemotePath } from "../api/remote-bridge";

/** 路径比较用：统一斜杠、去掉尾部 `/` */
export function normalizeWatchPath(path: string): string {
  const normalized = path.replace(/\\/g, "/").replace(/\/+$/, "");
  return normalized.length > 0 ? normalized : "/";
}

/**
 * 仅本地「当前目录」可 fs-watch；远程、归档内路径返回 null。
 */
export function resolveWatchableDirPath(
  path: string | null | undefined,
): string | null {
  if (!path) return null;
  if (isRemotePath(path)) return null;
  if (parseVirtualPath(path).isArchive) return null;
  return normalizeWatchPath(path);
}
