import "@testing-library/jest-dom";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import ConflictDialog from "@goofy/ui/src/ConflictDialog";

describe("ConflictDialog", () => {
    const handlers = {
        onOverwrite: jest.fn(),
        onSkip: jest.fn(),
        onAutoRename: jest.fn(),
        onOverwriteAll: jest.fn(),
        onSkipAll: jest.fn(),
        onAutoRenameAll: jest.fn(),
    };

    const baseProps = {
        sourcePath: "/a/source/readme.md",
        destPath: "/b/target/readme.md",
        sourceSize: 100,
        destSize: 200,
        sourceMtime: 1_700_000_000,
        destMtime: 1_700_000_100,
        ...handlers,
    };

    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("展示冲突说明与双栏路径", () => {
        render(<ConflictDialog {...baseProps} />);
        expect(screen.getByRole("heading", { name: /文件冲突/ })).toBeInTheDocument();
        expect(
            screen.getByText(/目标位置已有同名文件/),
        ).toBeInTheDocument();
        expect(screen.getByText(/源文件/)).toBeInTheDocument();
        expect(screen.getByText(/目标文件/)).toBeInTheDocument();
    });

    it("展示对比摘要（源较新、大小相同）", () => {
        render(
            <ConflictDialog
                {...baseProps}
                sourceMtime={2}
                destMtime={1}
                sourceSize={100}
                destSize={100}
            />,
        );
        expect(screen.getByText("源文件较新")).toBeInTheDocument();
        expect(screen.getByText("大小相同")).toBeInTheDocument();
    });

    it("各操作按钮调用对应回调", () => {
        render(<ConflictDialog {...baseProps} />);

        fireEvent.click(screen.getByRole("button", { name: "覆盖" }));
        expect(handlers.onOverwrite).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole("button", { name: "跳过" }));
        expect(handlers.onSkip).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole("button", { name: "自动重命名" }));
        expect(handlers.onAutoRename).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole("button", { name: "全部覆盖" }));
        expect(handlers.onOverwriteAll).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole("button", { name: "全部跳过" }));
        expect(handlers.onSkipAll).toHaveBeenCalledTimes(1);

        fireEvent.click(
            screen.getByRole("button", { name: "全部自动重命名" }),
        );
        expect(handlers.onAutoRenameAll).toHaveBeenCalledTimes(1);
    });
});
