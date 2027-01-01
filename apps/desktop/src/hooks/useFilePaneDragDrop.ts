import { useCallback, useEffect, useState } from "react";
import {
  FILE_PANE_DRAG_HOVER_EVENT,
  ensureFilePaneHtml5DropListeners,
  handleFilePaneDropEvent,
  recordFilePaneDragOverModifiers,
} from "../app/filePaneDropAction";
import {
  getActiveFilePaneDragPayload,
  writeFilePaneDragData,
} from "../app/filePaneDragDrop";

type UseFilePaneDragDropOptions = {
  paneIndex: 0 | 1;
  dragDropEnabled: boolean;
  getSelectedPaths: (fallbackCursorIndex?: number) => string[];
};

/**
 * 双窗格 HTML5 拖放：draggable 行拖到另一窗格。
 * 默认复制，Shift+放下为移动。
 */
export function useFilePaneDragDrop({
  paneIndex,
  dragDropEnabled,
  getSelectedPaths,
}: UseFilePaneDragDropOptions) {
  const [isDragOver, setIsDragOver] = useState(false);

  useEffect(() => {
    ensureFilePaneHtml5DropListeners();
  }, []);

  useEffect(() => {
    const onHover = (event: Event) => {
      const detail = (event as CustomEvent<{ paneIndex: 0 | 1 | null }>).detail;
      setIsDragOver(detail.paneIndex === paneIndex);
    };
    document.addEventListener(FILE_PANE_DRAG_HOVER_EVENT, onHover);
    return () =>
      document.removeEventListener(FILE_PANE_DRAG_HOVER_EVENT, onHover);
  }, [paneIndex]);

  const handleRowDragStart = useCallback(
    (rowIndex: number, event: React.DragEvent) => {
      if (!dragDropEnabled) {
        event.preventDefault();
        return;
      }

      const paths = getSelectedPaths(rowIndex);
      if (paths.length === 0) {
        event.preventDefault();
        return;
      }

      event.dataTransfer.effectAllowed = "copyMove";
      writeFilePaneDragData(event.dataTransfer, {
        sourcePaneIndex: paneIndex,
        paths,
      });
    },
    [dragDropEnabled, getSelectedPaths, paneIndex],
  );

  const handleRowDragEnd = useCallback(() => {
    setIsDragOver(false);
  }, []);

  const handleDragOver = useCallback((event: React.DragEvent) => {
    if (!getActiveFilePaneDragPayload()) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = recordFilePaneDragOverModifiers(event)
      ? "move"
      : "copy";
  }, []);

  const handleDragEnter = useCallback((event: React.DragEvent) => {
    if (!getActiveFilePaneDragPayload()) return;
    event.preventDefault();
  }, []);

  const handleDrop = useCallback(
    (event: React.DragEvent) => {
      if (handleFilePaneDropEvent(paneIndex, event)) {
        setIsDragOver(false);
      }
    },
    [paneIndex],
  );

  return {
    rowDraggable: dragDropEnabled,
    isDragOver,
    handleRowDragStart,
    handleRowDragEnd,
    handleDragEnter,
    handleDragOver,
    handleDrop,
  };
};
