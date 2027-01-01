import {
  applyFilePaneDropCommit,
  requestFilePaneDropCommit,
} from "../filePaneDropBridge";

describe("filePaneDropBridge", () => {
  it("dispatches commit event with source pane for doCopy/doMove", () => {
    const handler = jest.fn();
    window.addEventListener("goofy:file-pane-drop-commit", handler);

    requestFilePaneDropCommit({
      paths: ["/a/x.txt"],
      sourcePaneIndex: 0,
      kind: "copy",
    });

    expect(handler).toHaveBeenCalledTimes(1);
    expect(
      (handler.mock.calls[0][0] as CustomEvent).detail,
    ).toEqual({
      paths: ["/a/x.txt"],
      sourcePaneIndex: 0,
      kind: "copy",
    });

    window.removeEventListener("goofy:file-pane-drop-commit", handler);
  });

  it("applyFilePaneDropCommit routes copy to doCopy not doCopyTo", () => {
    const doCopy = jest.fn();
    const doMove = jest.fn();
    const doCopyTo = jest.fn();

    applyFilePaneDropCommit(
      { paths: ["/a/x.txt"], sourcePaneIndex: 0, kind: "copy" },
      { doCopy, doMove },
    );

    expect(doCopy).toHaveBeenCalledWith(0, ["/a/x.txt"]);
    expect(doMove).not.toHaveBeenCalled();
    expect(doCopyTo).not.toHaveBeenCalled();
  });

  it("applyFilePaneDropCommit routes move to doMove", () => {
    const doMove = jest.fn();
    applyFilePaneDropCommit(
      { paths: ["/b/y.txt"], sourcePaneIndex: 1, kind: "move" },
      { doCopy: jest.fn(), doMove },
    );
    expect(doMove).toHaveBeenCalledWith(1, ["/b/y.txt"]);
  });

  it("applyFilePaneDropCommit ignores empty paths", () => {
    const doCopy = jest.fn();
    applyFilePaneDropCommit(
      { paths: [], sourcePaneIndex: 0, kind: "copy" },
      { doCopy, doMove: jest.fn() },
    );
    expect(doCopy).not.toHaveBeenCalled();
  });
});
