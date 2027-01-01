import "@testing-library/jest-dom";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import ProgressDialog from "@goofy/ui/src/ProgressDialog";

describe("ProgressDialog", () => {
    const baseProps = {
        currentFile: "/tmp/source/file.txt",
        bytesDone: 512,
        bytesTotal: 2048,
        filesDone: 1,
        filesTotal: 3,
        speedBps: 1024,
        etaSeconds: 90,
        onCancel: jest.fn(),
    };

    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("显示复制标题与文件计数", () => {
        render(<ProgressDialog {...baseProps} type="copy" />);
        expect(screen.getByRole("heading", { name: /正在复制/i })).toBeInTheDocument();
        expect(screen.getByText(/文件 1\/3/)).toBeInTheDocument();
    });

    it("删除操作不展示字节进度条", () => {
        render(<ProgressDialog {...baseProps} type="delete" />);
        expect(screen.getByRole("heading", { name: /正在删除/i })).toBeInTheDocument();
        expect(screen.queryByText(/512 B/)).not.toBeInTheDocument();
    });

    it("点击取消触发 onCancel", () => {
        render(<ProgressDialog {...baseProps} type="move" />);
        fireEvent.click(screen.getByRole("button", { name: "取消" }));
        expect(baseProps.onCancel).toHaveBeenCalledTimes(1);
    });
});
