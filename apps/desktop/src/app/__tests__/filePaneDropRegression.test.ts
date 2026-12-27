/**
 * 窗格拖放回归测试 — 锁住已知事故：
 * - dropHandled 导致第二次 drop 静默失败
 * - 须走 doCopy/doMove（sourcePaneIndex），非 doCopyTo(destDir)
 * - tauri.conf dragDropEnabled: false
 *
 * 若改 filePaneDropAction / filePaneDropBridge / App 订阅逻辑，先跑本文件。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { writeFilePaneDragData } from "../filePaneDragDrop";
import {
  FILE_PANE_DROP_COMMIT_EVENT,
  applyFilePaneDropCommit,
  type FilePaneDropCommitDetail,
} from "../filePaneDropBridge";
import {
  DRAG_SESSION_CLEANUP_MS,
  DRAGEND_COMMIT_DEFER_MS,
  commitFilePaneDrop,
  ensureFilePaneHtml5DropListeners,
  handleFilePaneDropEvent,
  resetFilePaneDropActionState,
  resolveFilePaneDropTarget,
  resolveFilePaneDropShiftKey,
} from "../filePaneDropAction";

/** App.tsx 使用 applyFilePaneDropCommit；本测试镜像该契约 */
function installAppDropCommitListener(handlers: {
  doCopy: (pane: 0 | 1, paths: string[]) => void;
  doMove: (pane: 0 | 1, paths: string[]) => void;
}): () => void {
  const onDropCommit = (event: Event) => {
    applyFilePaneDropCommit(
      (event as CustomEvent<FilePaneDropCommitDetail>).detail,
      handlers,
    );
  };
  window.addEventListener(FILE_PANE_DROP_COMMIT_EVENT, onDropCommit);
  return () =>
    window.removeEventListener(FILE_PANE_DROP_COMMIT_EVENT, onDropCommit);
}

function makeDropEvent(shiftKey = false) {
  return {
    dataTransfer: { getData: () => "", types: [] } as unknown as DataTransfer,
    shiftKey,
    preventDefault: jest.fn(),
    stopPropagation: jest.fn(),
    getModifierState: jest.fn((key: string) => key === "Shift" ? shiftKey : false),
  } as unknown as DragEvent;
}

function seedDrag(payload: FilePaneDragPayload = {
  sourcePaneIndex: 0,
  paths: ["/src/a.txt"],
}) {
  writeFilePaneDragData(
    {
      types: [],
      setData: () => {},
      getData: () => "",
    } as unknown as DataTransfer,
    payload,
  );
}

type FilePaneDragPayload = {
  sourcePaneIndex: 0 | 1;
  paths: string[];
};

jest.mock("../../api/archive-bridge", () => ({
  parseVirtualPath: jest.fn(() => ({ isArchive: false })),
}));

jest.mock("../../api/remote-bridge", () => ({
  isRemotePath: jest.fn(() => false),
}));

jest.mock("../../api/vfs-bridge", () => {
  const actual = jest.requireActual("../../api/vfs-bridge");
  return {
    ...actual,
    getVfsCapsSync: jest.fn(actual.getVfsCapsSync),
  };
});

jest.mock("../store", () => {
  const { configureStore } = jest.requireActual("@reduxjs/toolkit");
  const tabsReducer = jest.requireActual("../tabsSlice").default;
  const testStore = configureStore({ reducer: { tabs: tabsReducer } });
  testStore.dispatch({
    type: "tabs/restoreTabs",
    payload: {
      leftPaneTabs: [
        {
          id: "l",
          path: "/src",
          label: "src",
          entries: [],
          scrollPosition: 0,
          sortColumn: "name",
          sortDirection: "asc",
          selectedItems: [],
          isLocked: false,
        },
      ],
      leftPaneActiveIndex: 0,
      rightPaneTabs: [
        {
          id: "r",
          path: "/dest",
          label: "dest",
          entries: [],
          scrollPosition: 0,
          sortColumn: "name",
          sortDirection: "asc",
          selectedItems: [],
          isLocked: false,
        },
      ],
      rightPaneActiveIndex: 0,
    },
  });
  return { __esModule: true, default: testStore };
});

describe("filePaneDrop regression", () => {
  beforeEach(() => {
    jest.useRealTimers();
    resetFilePaneDropActionState();
    ensureFilePaneHtml5DropListeners();
    document.body.innerHTML = "";
  });

  afterEach(() => {
    jest.useRealTimers();
    resetFilePaneDropActionState();
  });

  describe("tauri platform contract", () => {
    it("requires dragDropEnabled false in tauri.conf.json", () => {
      const confPath = join(
        __dirname,
        "../../../src-tauri/tauri.conf.json",
      );
      const conf = JSON.parse(readFileSync(confPath, "utf8")) as {
        app: { windows: Array<{ dragDropEnabled?: boolean }> };
      };
      expect(conf.app.windows[0]?.dragDropEnabled).toBe(false);
    });
  });

  describe("F5/F6 parity (doCopy/doMove, not doCopyTo)", () => {
    it.each([
      { shifts: [true], move: true },
      { shifts: [true, false], move: false },
    ])("uses the latest dragover when drop loses Shift: $shifts", ({ shifts, move }) => {
      const doCopy = jest.fn();
      const doMove = jest.fn();
      const uninstall = installAppDropCommitListener({ doCopy, doMove });
      try {
        seedDrag();
        for (const shiftKey of shifts) {
          window.dispatchEvent(new MouseEvent("dragover", { shiftKey }));
        }
        // WebView 不一定发送 mouseup，drop 上的修饰键也可能为空。
        expect(handleFilePaneDropEvent(1, makeDropEvent(false))).toBe(true);
        expect(move ? doMove : doCopy).toHaveBeenCalledWith(0, ["/src/a.txt"]);
        expect(move ? doCopy : doMove).not.toHaveBeenCalled();
      } finally {
        uninstall();
      }
    });

    it("honors a Shift release after the last dragover", () => {
      seedDrag();
      window.dispatchEvent(new MouseEvent("dragover", { shiftKey: true }));
      expect(resolveFilePaneDropShiftKey(makeDropEvent(false))).toBe(true);
      window.dispatchEvent(new KeyboardEvent("keyup", { key: "Shift" }));
      expect(resolveFilePaneDropShiftKey(makeDropEvent(false))).toBe(false);
    });

    it("does not commit again from a synchronous drop listener", () => {
      seedDrag();
      const nested = jest.fn();
      const onCommit = () => {
        nested(handleFilePaneDropEvent(1, makeDropEvent()));
      };
      const uninstall = installAppDropCommitListener({ doCopy: onCommit, doMove: onCommit });
      try {
        expect(handleFilePaneDropEvent(1, makeDropEvent())).toBe(true);
        expect(nested).toHaveBeenCalledTimes(1);
        expect(nested).toHaveBeenCalledWith(false);
      } finally {
        uninstall();
      }
    });

    it("end-to-end: drop commit calls doCopy(sourcePane, paths)", () => {
      const doCopy = jest.fn();
      const doMove = jest.fn();
      const doCopyTo = jest.fn();
      const uninstall = installAppDropCommitListener({
        doCopy,
        doMove,
      });

      commitFilePaneDrop(
        { sourcePaneIndex: 0, paths: ["/src/a.txt"] },
        1,
        false,
      );

      expect(doCopy).toHaveBeenCalledWith(0, ["/src/a.txt"]);
      expect(doMove).not.toHaveBeenCalled();
      expect(doCopyTo).not.toHaveBeenCalled();

      uninstall();
    });

    it("shift+drop commits kind move for doMove", () => {
      const doMove = jest.fn();
      const uninstall = installAppDropCommitListener({
        doCopy: jest.fn(),
        doMove,
      });

      commitFilePaneDrop(
        { sourcePaneIndex: 1, paths: ["/dest/b.txt"] },
        0,
        true,
      );

      expect(doMove).toHaveBeenCalledWith(1, ["/dest/b.txt"]);
      uninstall();
    });

    it("REGRESSION: drag-then-shift at drop (mouseup) → move", async () => {
      const doCopy = jest.fn();
      const doMove = jest.fn();
      const uninstall = installAppDropCommitListener({ doCopy, doMove });

      ensureFilePaneHtml5DropListeners();
      seedDrag();
      window.dispatchEvent(
        new MouseEvent("mouseup", { shiftKey: true, bubbles: true }),
      );

      expect(handleFilePaneDropEvent(1, makeDropEvent(false))).toBe(true);
      await new Promise((r) => setTimeout(r, 0));

      expect(doMove).toHaveBeenCalledWith(0, ["/src/a.txt"]);
      expect(doCopy).not.toHaveBeenCalled();

      uninstall();
      resetFilePaneDropActionState();
    });

    it("REGRESSION: drop with getModifierState Shift → move", async () => {
      const doCopy = jest.fn();
      const doMove = jest.fn();
      const uninstall = installAppDropCommitListener({ doCopy, doMove });

      seedDrag();
      const dropEvent = makeDropEvent(false);
      dropEvent.getModifierState = jest.fn((key: string) => key === "Shift");

      expect(handleFilePaneDropEvent(1, dropEvent)).toBe(true);
      await new Promise((r) => setTimeout(r, 0));

      expect(doMove).toHaveBeenCalledWith(0, ["/src/a.txt"]);
      expect(doCopy).not.toHaveBeenCalled();

      uninstall();
    });

    it("REGRESSION: mouseup with Shift before drop → move", async () => {
      const doCopy = jest.fn();
      const doMove = jest.fn();
      const uninstall = installAppDropCommitListener({ doCopy, doMove });

      ensureFilePaneHtml5DropListeners();
      seedDrag();

      window.dispatchEvent(
        new MouseEvent("mouseup", {
          shiftKey: true,
          bubbles: true,
          cancelable: true,
        }),
      );

      expect(handleFilePaneDropEvent(1, makeDropEvent(false))).toBe(true);

      await new Promise((r) => setTimeout(r, 0));

      expect(doMove).toHaveBeenCalledWith(0, ["/src/a.txt"]);
      expect(doCopy).not.toHaveBeenCalled();

      uninstall();
      resetFilePaneDropActionState();
    });

    it("REGRESSION: deferred dragend lets drop read shift first", async () => {
      jest.useFakeTimers();
      const doCopy = jest.fn();
      const doMove = jest.fn();
      const uninstall = installAppDropCommitListener({ doCopy, doMove });

      ensureFilePaneHtml5DropListeners();
      seedDrag();
      window.dispatchEvent(new Event("dragend", { bubbles: true }));
      window.dispatchEvent(
        new MouseEvent("mouseup", { shiftKey: true, bubbles: true }),
      );
      expect(handleFilePaneDropEvent(1, makeDropEvent(false))).toBe(true);

      await jest.advanceTimersByTimeAsync(0);
      await jest.advanceTimersByTimeAsync(DRAGEND_COMMIT_DEFER_MS);

      expect(doMove).toHaveBeenCalledTimes(1);
      expect(doCopy).not.toHaveBeenCalled();

      jest.useRealTimers();
      uninstall();
      resetFilePaneDropActionState();
    });

    it("REGRESSION: shift held at dragstart but drop without shift → copy", async () => {
      const doCopy = jest.fn();
      const doMove = jest.fn();
      const uninstall = installAppDropCommitListener({ doCopy, doMove });

      ensureFilePaneHtml5DropListeners();
      window.dispatchEvent(new Event("dragstart", { bubbles: true }));
      seedDrag();

      expect(handleFilePaneDropEvent(1, makeDropEvent(false))).toBe(true);
      await new Promise((r) => setTimeout(r, 0));

      expect(doCopy).toHaveBeenCalledWith(0, ["/src/a.txt"]);
      expect(doMove).not.toHaveBeenCalled();

      uninstall();
      resetFilePaneDropActionState();
    });

    it("REGRESSION: dropHandled blocks same-tick re-entry", () => {
      seedDrag();
      expect(handleFilePaneDropEvent(1, makeDropEvent())).toBe(true);
      expect(handleFilePaneDropEvent(1, makeDropEvent())).toBe(false);
    });
  });

  describe("dropHandled lifecycle (second-drop bug)", () => {
    it("REGRESSION: second drop blocked if dropHandled not cleared", async () => {
      seedDrag();
      expect(handleFilePaneDropEvent(1, makeDropEvent())).toBe(true);
      await new Promise((r) => setTimeout(r, 0));

      seedDrag();
      expect(handleFilePaneDropEvent(1, makeDropEvent())).toBe(false);
    });

    it("dragstart between drops allows second commit", async () => {
      seedDrag();
      expect(handleFilePaneDropEvent(1, makeDropEvent())).toBe(true);
      await new Promise((r) => setTimeout(r, 0));

      window.dispatchEvent(new Event("dragstart", { bubbles: true }));

      seedDrag();
      expect(handleFilePaneDropEvent(1, makeDropEvent())).toBe(true);
    });

    it("dragend cleanup timer resets dropHandled without dragstart", async () => {
      jest.useFakeTimers();
      seedDrag();
      expect(handleFilePaneDropEvent(1, makeDropEvent())).toBe(true);
      await jest.advanceTimersByTimeAsync(0);

      window.dispatchEvent(new Event("dragend", { bubbles: true }));

      seedDrag();
      expect(handleFilePaneDropEvent(1, makeDropEvent())).toBe(false);

      await jest.advanceTimersByTimeAsync(DRAG_SESSION_CLEANUP_MS);

      seedDrag();
      expect(handleFilePaneDropEvent(1, makeDropEvent())).toBe(true);

      jest.useRealTimers();
    });
    it("duplicate file: two drops with dragstart invoke doCopy twice (conflict path)", () => {
      const doCopy = jest.fn();
      const uninstall = installAppDropCommitListener({
        doCopy,
        doMove: jest.fn(),
      });

      const dropOnce = () => {
        window.dispatchEvent(new Event("dragstart", { bubbles: true }));
        seedDrag();
        commitFilePaneDrop(
          { sourcePaneIndex: 0, paths: ["/src/a.txt"] },
          1,
          false,
        );
        resetFilePaneDropActionState();
        ensureFilePaneHtml5DropListeners();
      };

      dropOnce();
      dropOnce();

      expect(doCopy).toHaveBeenCalledTimes(2);
      expect(doCopy).toHaveBeenNthCalledWith(1, 0, ["/src/a.txt"]);
      expect(doCopy).toHaveBeenNthCalledWith(2, 0, ["/src/a.txt"]);

      uninstall();
    });
  });

  describe("disabled targets", () => {
    it("resolveFilePaneDropTarget rejects archive inner path", () => {
      const { getVfsCapsSync } = jest.requireMock("../../api/vfs-bridge") as {
        getVfsCapsSync: jest.Mock;
      };
      getVfsCapsSync.mockReturnValueOnce({
        list: true,
        read: true,
        write: false,
        delete: false,
        mkdir: false,
        dragSource: false,
        dragTarget: false,
        extractToLocal: true,
      });
      expect(resolveFilePaneDropTarget(1).enabled).toBe(false);
    });

    it("commitFilePaneDrop returns false when target disabled", () => {
      const { getVfsCapsSync } = jest.requireMock("../../api/vfs-bridge") as {
        getVfsCapsSync: jest.Mock;
      };
      getVfsCapsSync.mockReturnValueOnce({
        list: true,
        read: true,
        write: false,
        delete: false,
        mkdir: false,
        dragSource: false,
        dragTarget: false,
        extractToLocal: true,
      });
      expect(
        commitFilePaneDrop(
          { sourcePaneIndex: 0, paths: ["/src/a.txt"] },
          1,
          false,
        ),
      ).toBe(false);
    });
  });

  describe("reject invalid drops", () => {
    it("rejects same-pane drop", () => {
      seedDrag();
      const event = makeDropEvent();
      expect(handleFilePaneDropEvent(0, event)).toBe(false);
      expect(event.preventDefault).toHaveBeenCalled();
    });

    it("commitFilePaneDrop returns false for same-pane target", () => {
      expect(
        commitFilePaneDrop(
          { sourcePaneIndex: 0, paths: ["/src/a.txt"] },
          0,
          false,
        ),
      ).toBe(false);
    });
  });
});
