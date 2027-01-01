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
  hasShiftModifier,
  isShiftHeldAtDrop,
  type DropModifierSource,
} from "./filePaneDropModifiers";

const FILE_PANE_0_TEST_ID = "file-pane-0";
const FILE_PANE_1_TEST_ID = "file-pane-1";
const FILE_PANE_DRAG_HOVER_EVENT = "goofy:file-pane-drag-hover";
const DRAG_SESSION_CLEANUP_MS = 500;
/** dragend 兜底须晚于 drop + mouseup */
const DRAGEND_COMMIT_DEFER_MS = 50;

let html5DropListenersInstalled = false;
let pointerReleaseTrackersInstalled = false;
let pendingDropTargetPane: 0 | 1 | null = null;
/** 本趟拖放 mouseup/pointerup 时 Shift（仅 drop 提交用） */
let pointerReleaseShiftHeld = false;
/** dragover / 拖拽中键盘 Shift 状态（Tauri drag-loop 吞 mouseup 时兜底） */
let dragOverShiftHeld = false;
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

function finalizeSuccessfulDrop(): void {
  cancelDragEndCleanup();
  dropHandled = true;
  pendingDropTargetPane = null;
  clearActiveFilePaneDragSession();
  notifyDragHoverPane(null);
}

function readPointerReleaseShift(event: DropModifierSource): void {
  pointerReleaseShiftHeld = Boolean(
    event.getModifierState?.(SHIFT_MODIFIER_KEY) || event.shiftKey,
  );
}

function resolveMoveOnDrop(event?: DropModifierSource): boolean {
  return isShiftHeldAtDrop(
    event,
    pointerReleaseShiftHeld || dragOverShiftHeld,
  );
}

export function recordFilePaneDragOverModifiers(
  event?: DropModifierSource & { nativeEvent?: DropModifierSource },
): boolean {
  const src = dropModifierSourceFromEvent(event ?? {});
  dragOverShiftHeld = hasShiftModifier(src);
  return isShiftHeldAtDrop(src, pointerReleaseShiftHeld || dragOverShiftHeld);
}

export function resolveFilePaneDropShiftKey(
  event?: DropModifierSource & { nativeEvent?: DropModifierSource },
): boolean {
  return resolveMoveOnDrop(dropModifierSourceFromEvent(event ?? {}));
}

function onPointerReleaseDuringDrag(event: MouseEvent): void {
  if (!getActiveFilePaneDragPayload()) return;
  readPointerReleaseShift(event);
}

function onKeyDownDuringDrag(event: KeyboardEvent): void {
  if (!getActiveFilePaneDragPayload()) return;
  if (event.key === SHIFT_MODIFIER_KEY || hasShiftModifier(event)) {
    dragOverShiftHeld = true;
  }
}

function onKeyUpDuringDrag(event: KeyboardEvent): void {
  if (!getActiveFilePaneDragPayload()) return;
  if (event.key === SHIFT_MODIFIER_KEY) {
    dragOverShiftHeld = false;
    pointerReleaseShiftHeld = false;
  }
}

function ensurePointerReleaseTrackers(): void {
  if (pointerReleaseTrackersInstalled) return;
  pointerReleaseTrackersInstalled = true;
  window.addEventListener("mouseup", onPointerReleaseDuringDrag, true);
  window.addEventListener("pointerup", onPointerReleaseDuringDrag, true);
  window.addEventListener("keydown", onKeyDownDuringDrag, true);
  window.addEventListener("keyup", onKeyUpDuringDrag, true);
}

function tryCommitDropAt(
  targetPane: 0 | 1 | null,
  event?: DropModifierSource,
  dataTransfer: DataTransfer | null = null,
): boolean {
  if (dropHandled || targetPane == null) return false;

  const payload = resolveDropPayload(dataTransfer);
  if (!payload || targetPane === payload.sourcePaneIndex) return false;

  if (commitFilePaneDrop(payload, targetPane, resolveMoveOnDrop(event))) {
    finalizeSuccessfulDrop();
    return true;
  }
  return false;
}

/** 延后一拍：让 mouseup 先写入 Shift，再提交 */
function scheduleTryCommitDropAt(
  targetPane: 0 | 1 | null,
  event?: DropModifierSource,
  dataTransfer: DataTransfer | null = null,
): void {
  if (dropHandled || targetPane == null) return;

  const payload = resolveDropPayload(dataTransfer);
  if (!payload || targetPane === payload.sourcePaneIndex) return;

  dropHandled = true;

  window.setTimeout(() => {
    if (commitFilePaneDrop(payload, targetPane, resolveMoveOnDrop(event))) {
      finalizeSuccessfulDrop();
    } else {
      dropHandled = false;
    }
  }, 0);
}

function notifyDragHoverPane(paneIndex: 0 | 1 | null): void {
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

  const modSrc = dropModifierSourceFromEvent(event);
  if (hasShiftModifier(modSrc)) {
    pointerReleaseShiftHeld = true;
  }

  scheduleTryCommitDropAt(
    paneIndex,
    modSrc,
    event.dataTransfer,
  );
  return true;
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
  const moveHint = recordFilePaneDragOverModifiers(event);
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = moveHint ? "move" : "copy";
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
  const modSrc = dropModifierSourceFromEvent(event);
  if (hasShiftModifier(modSrc)) {
    pointerReleaseShiftHeld = true;
  }
  scheduleTryCommitDropAt(targetPane, modSrc, event.dataTransfer);
}

/** dragstart：不读 Shift，不拦拖放 */
function onHtml5DragStart(): void {
  cancelDragEndCleanup();
  dropHandled = false;
  pointerReleaseShiftHeld = false;
  dragOverShiftHeld = false;
}

function onHtml5DragEnd(event: DragEvent): void {
  const targetPane =
    pendingDropTargetPane ??
    resolveFilePaneIndexFromPoint(event.clientX, event.clientY);
  const endEvent = event;

  cancelDragEndCleanup();

  dragEndCommitTimer = window.setTimeout(() => {
    dragEndCommitTimer = null;
    if (!dropHandled && targetPane != null) {
      tryCommitDropAt(targetPane, endEvent, endEvent.dataTransfer);
    }
  }, DRAGEND_COMMIT_DEFER_MS);

  dragEndCleanupTimer = window.setTimeout(() => {
    dragEndCleanupTimer = null;
    pendingDropTargetPane = null;
    pointerReleaseShiftHeld = false;
    dragOverShiftHeld = false;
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
  ensurePointerReleaseTrackers();

  window.addEventListener("dragstart", onHtml5DragStart, true);
  window.addEventListener("dragover", onHtml5DragOver, true);
  window.addEventListener("drop", onHtml5Drop, true);
  window.addEventListener("dragend", onHtml5DragEnd, true);
}

export function resetFilePaneDropActionState(): void {
  cancelDragEndCleanup();
  pendingDropTargetPane = null;
  pointerReleaseShiftHeld = false;
  dragOverShiftHeld = false;
  dropHandled = false;
  clearActiveFilePaneDragSession();
  notifyDragHoverPane(null);
}

export { FILE_PANE_DRAG_HOVER_EVENT, DRAG_SESSION_CLEANUP_MS, DRAGEND_COMMIT_DEFER_MS };
