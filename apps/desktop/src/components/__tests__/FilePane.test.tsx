import "@testing-library/jest-dom";
import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { Provider } from "react-redux";
import configureStore from "redux-mock-store";
import { configureStore as configureRealStore } from "@reduxjs/toolkit";
import FilePane from "../FilePane";
import * as redux from "../../app/hooks";
import { fetchDirectoryForTab } from "../../app/tabsSlice";
import type { RootState } from "../../app/store";
import fileManagerReducer from "../../app/fileManagerSlice";
import fileOpsReducer from "../../app/fileOpsSlice";
import searchReducer from "../../app/searchSlice";
import tabsReducer from "../../app/tabsSlice";
import commandBarReducer from "../../app/commandBarSlice";
import bookmarkReducer from "../../app/bookmarkSlice";
import viewerReducer from "../../app/viewerSlice";
import renameReducer from "../../app/renameSlice";
import configReducer from "../../app/configSlice";
import syncReducer from "../../app/syncSlice";
import remoteReducer from "../../app/remoteSlice";
import userCommandsReducer from "../../app/userCommandsSlice";

// Mock rc-util scrollbar size calculation
jest.mock("rc-util/lib/getScrollBarSize", () => ({
    __esModule: true,
    default: () => 0,
    getTargetScrollBarSize: () => ({ width: 0, height: 0 }),
}));

jest.mock("../../app/hooks");

jest.mock("../../app/tabsSlice", () => ({
    ...jest.requireActual("../../app/tabsSlice"),
    fetchDirectoryForTab: jest.fn(() => ({ type: "tabs/fetchDirectoryForTab" })),
}));

/** 与 store.ts 一致，用于生成完整的 RootState 默认值 */
const referenceStore = configureRealStore({
    reducer: {
        fileManager: fileManagerReducer,
        fileOps: fileOpsReducer,
        search: searchReducer,
        tabs: tabsReducer,
        commandBar: commandBarReducer,
        bookmarks: bookmarkReducer,
        viewer: viewerReducer,
        rename: renameReducer,
        config: configReducer,
        sync: syncReducer,
        remote: remoteReducer,
        userCommands: userCommandsReducer,
    },
});

const defaultRootState: RootState = referenceStore.getState();

const paneEntries = [
    { name: "Documents", isDirectory: true },
    {
        name: "file.txt",
        isDirectory: false,
        size: 123456,
    },
];

const paneTabState = {
    tabs: [
        {
            id: "tab-test",
            path: "/Users/test",
            label: "test",
            entries: paneEntries,
            scrollPosition: 0,
            sortColumn: "name",
            sortDirection: "asc" as const,
            selectedItems: [],
            isLocked: false,
        },
    ],
    activeTabIndex: 0,
};

jest.mock("../../hooks/useFileOps", () => ({
    useFileOps: () => ({
        doCopy: jest.fn(),
        doMove: jest.fn(),
        doDelete: jest.fn(),
        doRename: jest.fn(),
        doCreateDir: jest.fn(),
        performFileOpUndo: jest.fn(),
    }),
}));

jest.mock("../../hooks/useKeyboardNav", () => ({
    useKeyboardNav: () => ({
        cursorIndex: null,
        setCursorIndex: jest.fn(),
        isFocused: true,
        quickSearch: { isActive: false, query: "", matchCount: 0 },
        handleKeyDown: jest.fn(),
    }),
}));

jest.mock("../../api/tauri-bridge", () => ({
    listDrives: jest.fn().mockResolvedValue([]),
}));

jest.mock("../../api/archive-bridge", () => ({
    isArchiveFile: jest.fn(() => false),
    parseVirtualPath: jest.fn(() => ({
        isArchive: false,
        archivePath: "",
        innerDir: "",
    })),
    extractArchive: jest.fn(),
    compressFiles: jest.fn(),
}));

jest.mock("../../api/viewer-bridge", () => ({
    openWithDefault: jest.fn(),
}));

jest.mock("../../api/remote-bridge", () => ({
    isRemotePath: jest.fn(() => false),
    parseRemotePath: jest.fn(),
    disconnectRemote: jest.fn().mockResolvedValue(undefined),
    buildRemotePath: jest.fn(),
}));

/**
 * 避免加载 @goofy/ui 入口（含 class 组件 SplitterLayout）在 Jest 下触发 React 双实例问题；
 * ResizableTable 与 path 工具从源码直接引入，与测试环境共用同一套 React。
 */
jest.mock("@goofy/ui", () => {
    const pathModule = jest.requireActual(
        "../../../../../packages/ui/src/path.ts"
    );
    const { ResizableTable } = jest.requireActual(
        "../../../../../packages/ui/src/ResizableTable.tsx"
    );

    const PathBreadcrumb = ({
        path,
        onClick,
    }: {
        path: string;
        onClick?: (index: number, part: string) => void;
    }) => {
        const parts = path.split(/[\\/]/).filter(Boolean);
        return (
            <nav aria-label="Breadcrumb">
                <ol>
                    {parts.map((p: string, i: number) => (
                        <li key={i}>
                            <a
                                href="#"
                                onClick={(e) => {
                                    e.preventDefault();
                                    onClick?.(i, p);
                                }}
                            >
                                {p}
                            </a>
                        </li>
                    ))}
                </ol>
            </nav>
        );
    };

    return {
        __esModule: true,
        ResizableTable,
        joinPath: pathModule.joinPath,
        formatSize: pathModule.formatSize,
        PathBreadcrumb,
        DeviceBar: () => null,
        CreateDirDialog: () => null,
        DeleteConfirmDialog: () => null,
        CompressDialog: () => null,
        RemoteIndicator: () => null,
    };
});

const mockStore = configureStore<RootState>([]);

beforeAll(() => {
    // Mock window.getComputedStyle
    Object.defineProperty(window, "getComputedStyle", {
        value: () => ({
            getPropertyValue: (prop: string) => {
                if (
                    prop === "overflow" ||
                    prop === "overflow-y" ||
                    prop === "overflow-x"
                ) {
                    return "auto";
                }
                return "";
            },
            overflow: "auto",
            overflowY: "auto",
            overflowX: "auto",
            scrollbarWidth: "17px",
            scrollbarHeight: "17px",
        }),
    });

    // Mock window.matchMedia
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        value: jest.fn().mockImplementation((query) => ({
            matches: false,
            media: query,
            onchange: null,
            addListener: jest.fn(),
            removeListener: jest.fn(),
            addEventListener: jest.fn(),
            removeEventListener: jest.fn(),
            dispatchEvent: jest.fn(),
        })),
    });

    // Mock navigator.userAgent
    Object.defineProperty(window.navigator, "userAgent", {
        value: "node.js",
    });

    // Mock offsetHeight/offsetWidth for Ant Design Table
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
        configurable: true,
        value: 100,
    });
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
        configurable: true,
        value: 100,
    });

    // Mock document.documentElement.style
    Object.defineProperty(document.documentElement, "style", {
        value: {
            overflow: "auto",
            overflowY: "auto",
            overflowX: "auto",
        },
    });
});

describe("FilePane", () => {
    let store: ReturnType<typeof mockStore>;
    let dispatch: jest.Mock;

    /** 挂载后刷新 listDrives 的 Promise 微任务，避免 setDevices 触发 act 警告 */
    async function renderFilePane(ui: React.ReactElement) {
        let utils: ReturnType<typeof render>;
        await act(async () => {
            utils = render(ui);
            await Promise.resolve();
        });
        return utils!;
    }

    beforeEach(() => {
        store = mockStore({
            ...defaultRootState,
            tabs: {
                panes: [paneTabState, { ...paneTabState, tabs: [{ ...paneTabState.tabs[0], entries: [] }] }],
                focusedPaneIndex: 0,
            },
        });
        dispatch = jest.fn();
        (redux.useAppDispatch as jest.Mock).mockReturnValue(dispatch);
        (redux.useAppSelector as jest.Mock).mockImplementation((fn) =>
            fn(store.getState())
        );
        (fetchDirectoryForTab as unknown as jest.Mock).mockClear();
    });

    it("renders breadcrumb and table", async () => {
        await renderFilePane(
            <Provider store={store}>
                <FilePane paneIndex={0} />
            </Provider>
        );
        expect(screen.getByText("Users")).toBeInTheDocument();
        expect(screen.getByText("Documents")).toBeInTheDocument();
        expect(screen.getByText("file.txt")).toBeInTheDocument();
        expect(screen.getByText("120.56 KB")).toBeInTheDocument();
    });

    it("dispatches fetchDirectoryForTab when folder is clicked", async () => {
        await renderFilePane(
            <Provider store={store}>
                <FilePane paneIndex={0} />
            </Provider>
        );
        fireEvent.click(screen.getByText("Documents"));
        expect(dispatch).toHaveBeenCalled();
        expect(fetchDirectoryForTab).toHaveBeenCalledWith({
            paneIndex: 0,
            path: "/Users/test/Documents",
        });
    });

    it("does not dispatch fetchDirectoryForTab when file is clicked", async () => {
        await renderFilePane(
            <Provider store={store}>
                <FilePane paneIndex={0} />
            </Provider>
        );
        const fileLink = screen.getByText("file.txt");
        fireEvent.click(fileLink);
        expect(dispatch).not.toHaveBeenCalled();
        expect(fetchDirectoryForTab).not.toHaveBeenCalled();
    });

    it("dispatches fetchDirectoryForTab when breadcrumb is clicked", async () => {
        await renderFilePane(
            <Provider store={store}>
                <FilePane paneIndex={0} />
            </Provider>
        );
        fireEvent.click(screen.getByText("Users"));
        expect(dispatch).toHaveBeenCalled();
        expect(fetchDirectoryForTab).toHaveBeenCalledWith({
            paneIndex: 0,
            path: "/Users",
        });
    });

    it("handles row selection", async () => {
        await renderFilePane(
            <Provider store={store}>
                <FilePane paneIndex={0} />
            </Provider>
        );
        const checkboxes = screen.getAllByRole("checkbox");
        const rowCheckbox = checkboxes[1]; // First checkbox is the header checkbox
        fireEvent.click(rowCheckbox);
        expect(rowCheckbox).toBeChecked();
    });

    it("renders resizable column handles", async () => {
        await renderFilePane(
            <Provider store={store}>
                <FilePane paneIndex={0} />
            </Provider>
        );

        const handles = screen.getAllByLabelText("Resize column");
        expect(handles.length).toBeGreaterThan(0);
    });

    it("supports Ctrl/Cmd 增量多选和取消选择", async () => {
        await renderFilePane(
            <Provider store={store}>
                <FilePane paneIndex={0} />
            </Provider>
        );
        const checkboxes = screen.getAllByRole("checkbox");
        const rowCheckbox1 = checkboxes[1];
        const rowCheckbox2 = checkboxes[2];
        // 先选第一个
        fireEvent.click(rowCheckbox1, { ctrlKey: true });
        expect(rowCheckbox1).toBeChecked();
        // 增量选第二个
        fireEvent.click(rowCheckbox2, { metaKey: true });
        expect(rowCheckbox2).toBeChecked();
        // 再次点击第一个取消
        fireEvent.click(rowCheckbox1, { ctrlKey: true });
        expect(rowCheckbox1).not.toBeChecked();
    });

    it("supports Shift 区间多选", async () => {
        await renderFilePane(
            <Provider store={store}>
                <FilePane paneIndex={0} />
            </Provider>
        );
        const checkboxes = screen.getAllByRole("checkbox");
        const rowCheckbox1 = checkboxes[1];
        const rowCheckbox2 = checkboxes[2];
        // 先选第一个
        fireEvent.click(rowCheckbox1);
        // Shift 选区间
        fireEvent.click(rowCheckbox2, { shiftKey: true });
        expect(rowCheckbox1).toBeChecked();
        expect(rowCheckbox2).toBeChecked();
    });

    it("supports 全选和全不选", async () => {
        await renderFilePane(
            <Provider store={store}>
                <FilePane paneIndex={0} />
            </Provider>
        );
        const checkboxes = screen.getAllByRole("checkbox");
        const selectAll = checkboxes[0];
        const rowCheckbox1 = checkboxes[1];
        const rowCheckbox2 = checkboxes[2];
        // 全选
        fireEvent.click(selectAll);
        expect(rowCheckbox1).toBeChecked();
        expect(rowCheckbox2).toBeChecked();
        // 全不选
        fireEvent.click(selectAll);
        expect(rowCheckbox1).not.toBeChecked();
        expect(rowCheckbox2).not.toBeChecked();
    });

    it("clears selection after items are deleted", async () => {
        const ui = () => (
            <Provider store={store}>
                <FilePane paneIndex={0} />
            </Provider>
        );
        const { rerender } = await renderFilePane(ui());
        fireEvent.click(screen.getAllByRole("checkbox")[1]);

        // "Documents" deleted: the refreshed list shifts file.txt into row 0.
        store = mockStore({
            ...store.getState(),
            tabs: {
                ...store.getState().tabs,
                panes: [
                    {
                        ...paneTabState,
                        tabs: [{ ...paneTabState.tabs[0], entries: [paneEntries[1]] }],
                    },
                    store.getState().tabs.panes[1],
                ],
            },
        });
        rerender(ui());

        expect(screen.getAllByRole("checkbox")[1]).not.toBeChecked();
    });
});
