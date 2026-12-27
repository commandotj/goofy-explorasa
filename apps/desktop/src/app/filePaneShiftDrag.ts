import type { FilePaneDragPayload } from "./filePaneDragDrop";
import {
  commitFilePaneDrop,
  notifyDragHoverPane,
  resolveFilePaneDropTarget,
  resolveFilePaneIndexFromPoint,
} from "./filePaneDropAction";
import { isShiftHeldAtDrop } from "./filePaneDropModifiers";

/**
 * Chrome / WebKit 可能把 Shift + 按下解释为选区扩展，不派发 dragstart。
 * 只跟踪这次按下；一旦原生拖放接手，立即退出，避免重复提交。
 */
export function watchShiftDrag(
  start: React.MouseEvent,
  payload: FilePaneDragPayload,
) {
  const controller = new AbortController();
  const options = { capture: true, signal: controller.signal };
  // 切换焦点会重绘文件名单元格，只有整行卸载才算拖动源消失。
  const { currentTarget: source, clientX: startX, clientY: startY } = start;
  const name = payload.paths[0].split(/[\\/]/).pop();
  const count =
    payload.paths.length > 1 ? ` (+${payload.paths.length - 1})` : "";
  let preview: HTMLElement | undefined;
  const cancel = () => controller.abort();

  controller.signal.addEventListener(
    "abort",
    () => {
      if (!preview) return;
      preview.remove();
      notifyDragHoverPane(null);
    },
    { once: true },
  );
  window.addEventListener("dragstart", cancel, options);
  // 点击未激活的窗格会使另一窗格失焦，只在窗口本身失焦时取消。
  window.addEventListener("blur", cancel, { signal: controller.signal });
  window.addEventListener("pointercancel", cancel, options);
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape") cancel();
    },
    options,
  );

  window.addEventListener(
    "mousemove",
    (event) => {
      if (!(event.buttons & 1) || !source.isConnected) return cancel();
      const { clientX: x, clientY: y } = event;
      if (!preview) {
        if (Math.hypot(x - startX, y - startY) < 5) return;
        preview = document.createElement("div");
        preview.setAttribute("aria-hidden", "true");
        preview.className =
          "pointer-events-none fixed left-0 top-0 z-50 max-w-xs truncate rounded bg-teal-700 px-2 py-1 text-sm text-white shadow";
        document.body.append(preview);
      }
      preview.textContent = `${isShiftHeldAtDrop(event) ? "→" : "+"} ${name}${count}`;
      preview.style.transform = `translate(${x + 12}px, ${y + 12}px)`;
      const pane = resolveFilePaneIndexFromPoint(x, y);
      notifyDragHoverPane(
        pane != null &&
          pane !== payload.sourcePaneIndex &&
          resolveFilePaneDropTarget(pane).enabled
          ? pane
          : null,
      );
    },
    options,
  );

  window.addEventListener(
    "mouseup",
    (event) => {
      if (event.button !== 0) return;
      if (!preview || !source.isConnected) return cancel();
      const pane = resolveFilePaneIndexFromPoint(event.clientX, event.clientY);
      cancel();
      if (pane != null)
        commitFilePaneDrop(payload, pane, isShiftHeldAtDrop(event));
    },
    options,
  );
  return cancel;
}
