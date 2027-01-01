/** 窗格间拖放 MIME（仅 Goofy 内部识别） */
export const FILE_PANE_DRAG_MIME = "application/x-goofy-file-pane-drag";

/** WebView 对自定义 MIME 支持不稳；text/plain 作备用载体 */
export const FILE_PANE_DRAG_PLAIN_PREFIX = "goofy-file-pane:";

/** 同源拖放会话（dragover/drop 阶段 WebView 常读不到 getData） */
let activeDragSerialized: string | null = null;
let activeDragPayload: FilePaneDragPayload | null = null;

export function setActiveFilePaneDragSession(serialized: string | null): void {
  activeDragSerialized = serialized;
}

export function hasActiveFilePaneDragSession(): boolean {
  return activeDragSerialized != null || activeDragPayload != null;
}

export function getActiveFilePaneDragPayload(): FilePaneDragPayload | null {
  return activeDragPayload;
}

export type FilePaneDragPayload = {
  sourcePaneIndex: 0 | 1;
  paths: string[];
};

export type FilePaneDropTarget = {
  paneIndex: 0 | 1;
  /** 目标窗格是否允许接收（本地路径、非归档浏览等） */
  enabled: boolean;
};

export function serializeFilePaneDragPayload(
  payload: FilePaneDragPayload,
): string {
  return JSON.stringify(payload);
}

export function parseFilePaneDragPayload(
  raw: string,
): FilePaneDragPayload | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as FilePaneDragPayload;
    if (parsed.sourcePaneIndex !== 0 && parsed.sourcePaneIndex !== 1) {
      return null;
    }
    if (!Array.isArray(parsed.paths) || parsed.paths.length === 0) {
      return null;
    }
    if (!parsed.paths.every((p) => typeof p === "string" && p.length > 0)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function canAcceptFilePaneDrop(
  payload: FilePaneDragPayload,
  target: FilePaneDropTarget,
): boolean {
  if (!target.enabled) return false;
  if (payload.sourcePaneIndex === target.paneIndex) return false;
  return payload.paths.length > 0;
}

export function dataTransferHasFilePaneDrag(
  dataTransfer: DataTransfer,
): boolean {
  if (hasActiveFilePaneDragSession()) return true;
  return Array.from(dataTransfer.types).includes(FILE_PANE_DRAG_MIME);
}

export function writeFilePaneDragData(
  dataTransfer: DataTransfer,
  payload: FilePaneDragPayload,
): string {
  activeDragPayload = payload;
  const serialized = serializeFilePaneDragPayload(payload);
  setActiveFilePaneDragSession(serialized);
  dataTransfer.setData(FILE_PANE_DRAG_MIME, serialized);
  dataTransfer.setData(
    "text/plain",
    `${FILE_PANE_DRAG_PLAIN_PREFIX}${serialized}`,
  );
  return serialized;
}

export function readFilePaneDragPayloadFromDataTransfer(
  dataTransfer: DataTransfer,
): FilePaneDragPayload | null {
  const fromMime = parseFilePaneDragPayload(
    dataTransfer.getData(FILE_PANE_DRAG_MIME),
  );
  if (fromMime) return fromMime;

  const plain = dataTransfer.getData("text/plain");
  if (plain.startsWith(FILE_PANE_DRAG_PLAIN_PREFIX)) {
    const fromPlain = parseFilePaneDragPayload(
      plain.slice(FILE_PANE_DRAG_PLAIN_PREFIX.length),
    );
    if (fromPlain) return fromPlain;
  }

  if (activeDragSerialized) {
    return parseFilePaneDragPayload(activeDragSerialized);
  }

  return activeDragPayload;
}

export function clearActiveFilePaneDragSession(): void {
  activeDragSerialized = null;
  activeDragPayload = null;
}
