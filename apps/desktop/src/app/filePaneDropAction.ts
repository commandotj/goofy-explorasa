import { getVfsCapsSync } from "../api/vfs-bridge";
import store from "./store";
import { selectActiveTabPath } from "./tabsSlice";
import {
  type FilePaneDragPayload,
  canAcceptFilePaneDrop,
  clearActiveFilePaneDragSession,
  getActiveFilePaneDragPayload,
  readFilePaneDragPayloadFromDataTransfer,
} from "./filePaneDragDrop";
import { requestFilePaneDropCommit } from "./filePaneDropBridge";
import {
  SHIFT_MODIFIER_KEY,
  dropModifierSourceFromEvent,
  isShiftHeldAtDrop,
  type DropModifierSource,
} from "./filePaneDropModifiers";

const FILE_PANE_0_TEST_ID = "file-pane-0";
const FILE_PANE_1_TEST_ID = "file-pane-1";
const FILE_PANE_DRAG_HOVER_EVENT = "explorasa:file-pane-drag-hover";
const DRAG_SESSION_CLEANUP_MS = 500;
/** dragend 兜底须晚于 drop */
const DRAGEND_COMMIT_DEFER_MS = 50;

let html5DropListenersInstalled = false;
let pendingDropTargetPane: 0 | 1 | null = null;
let latestShift = false;
let dropHandled = false;
let dragEndCommitTimer: any = null;
let dragEndCleanupTimer: any = null;

function cancelDragEndCleanup(): void {
  if (dragEndCommitTimer != null) {
    window.clearTimeout(dragEndCommitTimer);
    dragEndCommitTimer = null;
  }
  if (dragEndCleanupTimer != null) {
    window.clearTimeout(dragEndCleanupTimer);
    dragEndCleanupTimer = null;
  }
}

function trackShift(event: MouseEvent | KeyboardEvent): void {
  if (!getActiveFilePaneDragPayload() || dropHandled) return;
  if ("key" in event && event.key !== SHIFT_MODIFIER_KEY) return;
  latestShift = isShiftHeldAtDrop(event);
}

export function resolveFilePaneDropShiftKey(
  event?: DropModifierSource & { nativeEvent?: DropModifierSource },
): boolean {
  return isShiftHeldAtDrop(dropModifierSourceFromEvent(event ?? {}), latestShift);
}

function tryCommitDropAt(
  targetPane: 0 | 1 | null,
  payload: FilePaneDragPayload | null,
  moveOnDrop: boolean,
): boolean {
  if (dropHandled || targetPane == null || !payload) return false;

  // 先锁住本次提交，避免同步分发事件时重复处理同一趟拖放。
  dropHandled = true;
  if (!commitFilePaneDrop(payload, targetPane, moveOnDrop)) {
    dropHandled = false;
    return false;
  }
  cancelDragEndCleanup();
  pendingDropTargetPane = null;
  latestShift = false;
  clearActiveFilePaneDragSession();
  notifyDragHoverPane(null);
  return true;
}

export function notifyDragHoverPane(paneIndex: 0 | 1 | null): void {
  document.dispatchEvent(
    new CustomEvent(FILE_PANE_DRAG_HOVER_EVENT, {
      detail: { paneIndex },
    }),
  );
}

export function resolveFilePaneIndexFromElement(
  element: Element | null,
): 0 | 1 | null {
  const pane = element?.closest(
    `[data-testid="${FILE_PANE_0_TEST_ID}"], [data-testid="${FILE_PANE_1_TEST_ID}"]`,
  );
  if (!pane) return null;
  return pane.getAttribute("data-testid") === FILE_PANE_1_TEST_ID ? 1 : 0;
}

export function resolveFilePaneIndexFromPoint(
  clientX: number,
  clientY: number,
): 0 | 1 | null {
  const fromStack = document.elementsFromPoint?.(clientX, clientY) ?? [];
  for (const element of fromStack) {
    const pane = resolveFilePaneIndexFromElement(element);
    if (pane != null) return pane;
  }
  return resolveFilePaneIndexFromElement(
    document.elementFromPoint?.(clientX, clientY) ?? null,
  );
}

export function resolveFilePaneDropTarget(paneIndex: 0 | 1): {
  destDir: string;
  enabled: boolean;
} {
  const destDir = selectActiveTabPath(store.getState(), paneIndex) ?? "";
  const caps = getVfsCapsSync(destDir);
  return {
    destDir,
    enabled: Boolean(destDir) && caps.dragTarget,
  };
}

function resolveDropPayload(
  dataTransfer: DataTransfer | null,
): FilePaneDragPayload | null {
  if (dataTransfer) {
    const fromTransfer = readFilePaneDragPayloadFromDataTransfer(dataTransfer);
    if (fromTransfer) return fromTransfer;
  }
  return getActiveFilePaneDragPayload();
}

export function commitFilePaneDrop(
  payload: FilePaneDragPayload,
  targetPaneIndex: 0 | 1,
  moveOnDrop: boolean,
): boolean {
  const target = resolveFilePaneDropTarget(targetPaneIndex);
  if (
    !canAcceptFilePaneDrop(payload, {
      paneIndex: targetPaneIndex,
      enabled: target.enabled,
    })
  ) {
    return false;
  }

  const kind = moveOnDrop ? "move" : "copy";
  requestFilePaneDropCommit({
    paths: payload.paths,
    sourcePaneIndex: payload.sourcePaneIndex,
    kind,
  });
  return true;
}

export function handleFilePaneDropEvent(
  paneIndex: 0 | 1,
  event: Pick<
    DragEvent,
    "dataTransfer" | "shiftKey" | "preventDefault" | "stopPropagation"
  > & { nativeEvent?: DropModifierSource },
): boolean {
  if (dropHandled) return false;

  const payload = resolveDropPayload(event.dataTransfer);
  if (!payload) return false;

  if (payload.sourcePaneIndex === paneIndex) {
    event.preventDefault();
    return false;
  }

  event.preventDefault();
  event.stopPropagation();

  return tryCommitDropAt(paneIndex, payload, resolveFilePaneDropShiftKey(event));
}

function updatePendingDropTarget(clientX: number, clientY: number): void {
  const payload = getActiveFilePaneDragPayload();
  if (!payload) {
    pendingDropTargetPane = null;
    notifyDragHoverPane(null);
    return;
  }

  const pane = resolveFilePaneIndexFromPoint(clientX, clientY);
  if (pane == null || pane === payload.sourcePaneIndex) {
    pendingDropTargetPane = null;
    notifyDragHoverPane(null);
    return;
  }

  const target = resolveFilePaneDropTarget(pane);
  pendingDropTargetPane = target.enabled ? pane : null;
  notifyDragHoverPane(pendingDropTargetPane);
}

function onHtml5DragOver(event: DragEvent): void {
  if (!getActiveFilePaneDragPayload()) return;

  event.preventDefault();
  // 每次都覆盖，包括松开 Shift 后的 false。原生拖动可能吞掉 mouseup。
  trackShift(event);
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = latestShift ? "move" : "copy";
  }

  updatePendingDropTarget(event.clientX, event.clientY);
}

function onHtml5Drop(event: DragEvent): void {
  if (dropHandled) return;

  const payload = resolveDropPayload(event.dataTransfer);
  if (!payload) return;

  const targetPane =
    pendingDropTargetPane ??
    resolveFilePaneIndexFromPoint(event.clientX, event.clientY);
  if (targetPane == null || targetPane === payload.sourcePaneIndex) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  tryCommitDropAt(targetPane, payload, resolveFilePaneDropShiftKey(event));
}

/** dragstart：不读 Shift，不拦拖放 */
function onHtml5DragStart(): void {
  cancelDragEndCleanup();
  dropHandled = false;
  pendingDropTargetPane = null;
  latestShift = false;
}

function onHtml5DragEnd(event: DragEvent): void {
  const targetPane =
    pendingDropTargetPane ??
    resolveFilePaneIndexFromPoint(event.clientX, event.clientY);
  // Esc 取消后 Chrome 给出 none，WebKit 可能给出 all。
  // 没有收到 drop 时，只有明确的复制/移动结果才能触发兜底。
  const effect = event.dataTransfer?.dropEffect;
  cancelDragEndCleanup();

  if (!dropHandled && targetPane != null && (effect === "copy" || effect === "move")) {
    const endShift = resolveFilePaneDropShiftKey(event);
    const payload = getActiveFilePaneDragPayload();
    dragEndCommitTimer = window.setTimeout(() => {
      dragEndCommitTimer = null;
      tryCommitDropAt(targetPane, payload, endShift);
    }, DRAGEND_COMMIT_DEFER_MS);
  }

  dragEndCleanupTimer = window.setTimeout(() => {
    dragEndCleanupTimer = null;
    pendingDropTargetPane = null;
    latestShift = false;
    notifyDragHoverPane(null);
    if (!dropHandled) {
      clearActiveFilePaneDragSession();
    }
    dropHandled = false;
  }, DRAG_SESSION_CLEANUP_MS);
}

export function ensureFilePaneHtml5DropListeners(): void {
  if (html5DropListenersInstalled) return;
  html5DropListenersInstalled = true;
  window.addEventListener("keydown", trackShift, true);
  window.addEventListener("keyup", trackShift, true);
  window.addEventListener("mouseup", trackShift, true);
  window.addEventListener("pointerup", trackShift, true);

  window.addEventListener("dragstart", onHtml5DragStart, true);
  window.addEventListener("dragover", onHtml5DragOver, true);
  window.addEventListener("drop", onHtml5Drop, true);
  window.addEventListener("dragend", onHtml5DragEnd, true);
}

export function resetFilePaneDropActionState(): void {
  cancelDragEndCleanup();
  pendingDropTargetPane = null;
  latestShift = false;
  dropHandled = false;
  clearActiveFilePaneDragSession();
  notifyDragHoverPane(null);
}

export { FILE_PANE_DRAG_HOVER_EVENT, DRAG_SESSION_CLEANUP_MS, DRAGEND_COMMIT_DEFER_MS };
