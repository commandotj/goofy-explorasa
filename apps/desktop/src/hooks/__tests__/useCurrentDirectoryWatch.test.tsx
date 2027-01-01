import React from "react";
import { render, act } from "@testing-library/react";
import { useCurrentDirectoryWatch } from "../useCurrentDirectoryWatch";
import {
  onCurrentDirChanged,
  syncCurrentDirWatches,
  type CurrentDirChangedPayload,
} from "../../api/dir-watch-bridge";
import { useAppDispatch } from "../../app/hooks";
import { fetchDirectoryForTab } from "../../app/tabsSlice";

jest.mock("../../api/dir-watch-bridge", () => ({
  syncCurrentDirWatches: jest.fn().mockResolvedValue(undefined),
  onCurrentDirChanged: jest.fn(),
}));

jest.mock("../../api/archive-bridge", () => ({
  parseVirtualPath: jest.fn((p: string) => ({
    isArchive: p.includes(".zip!"),
  })),
}));

jest.mock("../../api/remote-bridge", () => ({
  isRemotePath: jest.fn((p: string) => p.startsWith("remote://")),
}));

jest.mock("../../app/hooks", () => ({
  useAppDispatch: jest.fn(),
}));

jest.mock("../../app/tabsSlice", () => ({
  fetchDirectoryForTab: jest.fn((arg: unknown) => ({
    type: "tabs/fetchDirectoryForTab",
    payload: arg,
  })),
}));

function WatchHarness(props: {
  pane0Path: string | undefined;
  pane1Path: string | undefined;
  fileOpsBusy: boolean;
}) {
  useCurrentDirectoryWatch(props);
  return null;
}

describe("useCurrentDirectoryWatch", () => {
  const mockDispatch = jest.fn();
  let dirChangedCallback: ((payload: CurrentDirChangedPayload) => void) | null =
    null;

  beforeEach(() => {
    jest.clearAllMocks();
    dirChangedCallback = null;
    (useAppDispatch as jest.Mock).mockReturnValue(mockDispatch);
    (onCurrentDirChanged as jest.Mock).mockImplementation(
      async (cb: (payload: CurrentDirChangedPayload) => void) => {
        dirChangedCallback = cb;
        return () => {
          dirChangedCallback = null;
        };
      },
    );
  });

  it("syncs watchable local paths on mount/update and skips remote paths", () => {
    const { rerender } = render(
      <WatchHarness
        pane0Path="/tmp/left/"
        pane1Path="remote://sess/home"
        fileOpsBusy={false}
      />,
    );

    expect(syncCurrentDirWatches).toHaveBeenCalledWith({
      pane0: "/tmp/left",
      pane1: null,
    });

    rerender(
      <WatchHarness
        pane0Path="/tmp/left"
        pane1Path="/tmp/right"
        fileOpsBusy={false}
      />,
    );

    expect(syncCurrentDirWatches).toHaveBeenLastCalledWith({
      pane0: "/tmp/left",
      pane1: "/tmp/right",
    });
  });

  it("dispatches fetchDirectoryForTab for matching pane when fileOpsBusy is false", async () => {
    render(
      <WatchHarness
        pane0Path="/tmp/left"
        pane1Path="/tmp/right"
        fileOpsBusy={false}
      />,
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(dirChangedCallback).not.toBeNull();

    act(() => {
      dirChangedCallback!({ path: "/tmp/left/" });
    });

    expect(fetchDirectoryForTab).toHaveBeenCalledWith({
      paneIndex: 0,
      path: "/tmp/left",
    });
    expect(mockDispatch).toHaveBeenCalledWith({
      type: "tabs/fetchDirectoryForTab",
      payload: { paneIndex: 0, path: "/tmp/left" },
    });
  });

  it("ignores dir-changed events when fileOpsBusy is true", async () => {
    render(
      <WatchHarness
        pane0Path="/tmp/left"
        pane1Path="/tmp/right"
        fileOpsBusy={true}
      />,
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(dirChangedCallback).not.toBeNull();

    act(() => {
      dirChangedCallback!({ path: "/tmp/left" });
    });

    expect(fetchDirectoryForTab).not.toHaveBeenCalled();
    expect(mockDispatch).not.toHaveBeenCalled();
  });
});
