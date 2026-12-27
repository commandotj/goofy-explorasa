// NOTE: For best results, add the following CSS to your global styles (e.g., index.css):
//
// .resizer {
//   position: absolute;
//   right: 0;
//   top: 0;
//   bottom: 0;
//   width: 6px;
//   background: transparent;
//   cursor: col-resize;
//   user-select: none;
//   touch-action: none;
//   transition: background 0.2s;
//   z-index: 10;
// }
// .resizer:hover,
// .resizer.isResizing {
//   background: #60a5fa; /* Tailwind blue-400 */
// }

import React, { useRef, useEffect, useState, useMemo } from "react";
import {
    useReactTable,
    getCoreRowModel,
    flexRender,
    ColumnDef,
} from "@tanstack/react-table";

interface ResizableTableProps<T extends object> {
    columns: ColumnDef<T, any>[];
    dataSource: T[];
    selectedRowKeys?: React.Key[];
    onRowSelectionChange?: (selected: React.Key[]) => void;
    /** 光标所在行索引（与选择独立，键盘导航用） */
    cursorIndex?: number;
    /** 所属窗格是否拥有焦点（控制光标行可见性） */
    isFocused?: boolean;
    /** 行点击回调（用于点击移动光标） */
    onRowClick?: (index: number) => void;
    /** 窗格间 HTML5 拖放 */
    rowDraggable?: boolean;
    onRowMouseDown?: (index: number, event: React.MouseEvent) => void;
    onRowDragStart?: (index: number, event: React.DragEvent) => void;
    onRowDragEnd?: () => void;
    onDragEnter?: (event: React.DragEvent) => void;
    onDragOver?: (event: React.DragEvent) => void;
    onDrop?: (event: React.DragEvent) => void;
}

function getRowKey<T extends object>(row: T, idx: number): React.Key {
    // 兼容 key 字段不存在的情况
    return (row as any).key ?? idx;
}

export function ResizableTable<T extends object>({
    columns,
    dataSource,
    selectedRowKeys = [],
    onRowSelectionChange,
    cursorIndex,
    isFocused,
    onRowClick,
    rowDraggable = false,
    onRowMouseDown,
    onRowDragStart,
    onRowDragEnd,
    onDragEnter,
    onDragOver,
    onDrop,
}: ResizableTableProps<T>) {
    const [lastSelected, setLastSelected] = useState<number | null>(null);
    // 选中项 state 由父组件控制
    const handleCheckboxChange = (
        idx: number,
        e:
            | React.MouseEvent
            | React.ChangeEvent<HTMLInputElement>
    ) => {
        let newSelected: React.Key[] = [...selectedRowKeys];
        // 兼容 onClick/onChange 事件
        const event = e.nativeEvent as MouseEvent;
        if (event.shiftKey && lastSelected !== null && lastSelected < dataSource.length) {
            // shift 多选：选中区间所有行
            const [start, end] = [lastSelected, idx].sort((a, b) => a - b);
            const range = Array.from(
                { length: end - start + 1 },
                (_, i) => start + i
            );
            const keys = range.map((i) => getRowKey(dataSource[i], i));
            newSelected = Array.from(new Set([...newSelected, ...keys]));
        } else if (event && (event.ctrlKey || event.metaKey)) {
            // ctrl/command 多选：增量选择/取消选择
            const key = getRowKey(dataSource[idx], idx);
            if (newSelected.includes(key)) {
                newSelected = newSelected.filter((k) => k !== key);
            } else {
                newSelected.push(key);
            }
        } else {
            // 单选：只选当前行
            const key = getRowKey(dataSource[idx], idx);
            if (newSelected.includes(key)) {
                newSelected = newSelected.filter((k) => k !== key);
            } else {
                newSelected = [key];
            }
        }
        setLastSelected(idx);
        onRowSelectionChange?.(newSelected);
    };
    // 全选
    const allSelected =
        dataSource.length > 0 &&
        dataSource.every((row, idx) =>
            selectedRowKeys.includes(getRowKey(row, idx))
        );
    const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.checked) {
            onRowSelectionChange?.(
                dataSource.map((row, idx) => getRowKey(row, idx))
            );
        } else {
            onRowSelectionChange?.([]);
        }
    };

    // 新增：checkbox toggle 逻辑
    const toggleRowSelection = (idx: number) => {
        const key = getRowKey(dataSource[idx], idx);
        let newSelected: React.Key[] = [...selectedRowKeys];
        if (newSelected.includes(key)) {
            newSelected = newSelected.filter((k) => k !== key);
        } else {
            newSelected.push(key);
        }
        onRowSelectionChange?.(newSelected);
    };

    const table = useReactTable({
        data: dataSource,
        columns,
        columnResizeMode: "onChange",
        getCoreRowModel: getCoreRowModel(),
        /** 本表未使用分页；显式关闭可避免数据变更时 resetPageIndex 触发额外 setState（测试与性能更稳） */
        manualPagination: true,
        pageCount: -1,
        defaultColumn: {
            minSize: 60,
            maxSize: 800,
        },
    });

    // Compute CSS variables for column sizes
    const columnSizeVars = useMemo(() => {
        const headers = table.getFlatHeaders();
        const colSizes: { [key: string]: number } = {};
        for (let i = 0; i < headers.length; i++) {
            const header = headers[i]!;
            colSizes[`--header-${header.id}-size`] = header.getSize();
            colSizes[`--col-${header.column.id}-size`] =
                header.column.getSize();
        }
        return colSizes;
    }, [table.getState().columnSizingInfo, table.getState().columnSizing]);

    const headerRef = useRef<HTMLDivElement>(null);
    const bodyRef = useRef<HTMLDivElement>(null);

    // 滚动同步：body 横向滚动时 header 跟随
    useEffect(() => {
        const body = bodyRef.current;
        const header = headerRef.current;
        if (!body || !header) return;
        const handleScroll = () => {
            header.scrollLeft = body.scrollLeft;
        };
        body.addEventListener("scroll", handleScroll);
        return () => {
            body.removeEventListener("scroll", handleScroll);
        };
    }, []);

    return (
        <div className="w-full h-full min-w-0 flex flex-col">
            {/* Header 区域，固定高度，不滚动，无滚动条 */}
            <div
                ref={headerRef}
                className="w-full"
                style={{
                    ...columnSizeVars,
                    width: "100%",
                    height: 48, // 固定 header 高度
                    minHeight: 48,
                    zIndex: 10,
                    position: "relative",
                    overflow: "hidden", // 禁止 header 区域出现滚动条
                }}
            >
                <div className="thead">
                    <div className="tr flex">
                        {/* 多选列头 */}
                        <div
                            className="th flex items-center justify-center border-b border-gray-200 dark:border-gray-700 px-2 py-2 select-none"
                            style={{ width: 36, flex: "0 0 36px" }}
                        >
                            <input
                                type="checkbox"
                                checked={allSelected}
                                onChange={handleSelectAll}
                                aria-label="Select all"
                                className="form-checkbox h-4 w-4 text-blue-600 border-gray-300 dark:border-gray-600 dark:bg-gray-800 dark:checked:bg-blue-500 dark:checked:border-blue-500 focus:ring-blue-500 focus:ring-2 transition-colors"
                            />
                        </div>
                        {table.getHeaderGroups()[0].headers.map((header) => (
                            <div
                                key={header.id}
                                className="th group flex items-center font-semibold text-gray-800 dark:text-gray-100 border-b border-gray-200 dark:border-gray-700 px-2 py-2 select-none whitespace-nowrap relative"
                                style={{
                                    flex: `0 0 calc(var(--header-${header.id}-size) * 1px)`,
                                    minWidth:
                                        header.column.columnDef.minSize ?? 60,
                                    maxWidth:
                                        header.column.columnDef.maxSize ?? 800,
                                }}
                            >
                                {header.isPlaceholder
                                    ? null
                                    : flexRender(
                                          header.column.columnDef.header,
                                          header.getContext()
                                      )}
                                {/* Resize handle */}
                                {header.column.getCanResize() && (
                                    <div
                                        onMouseDown={header.getResizeHandler()}
                                        onTouchStart={header.getResizeHandler()}
                                        onDoubleClick={() =>
                                            header.column.resetSize?.()
                                        }
                                        className={
                                            "absolute right-0 top-0 bottom-0 w-2 cursor-col-resize z-10 bg-gray-200/50 dark:bg-gray-700/50 hover:bg-blue-300 dark:hover:bg-blue-800 transition-colors duration-150" +
                                            (header.column.getIsResizing()
                                                ? " bg-blue-400 dark:bg-blue-700"
                                                : "")
                                        }
                                        tabIndex={0}
                                        role="separator"
                                        aria-orientation="vertical"
                                        aria-label="Resize column"
                                        data-resize-handle={true}
                                    />
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            </div>
            {/* Body 区域，独立滚动，支持横向滚动 */}
            <div
                ref={bodyRef}
                className="w-full flex-1 min-h-0 overflow-y-auto overflow-x-auto"
                onDragEnter={onDragEnter}
                onDragOver={onDragOver}
                onDrop={onDrop}
            >
                <div
                    className="w-full border-x border-b rounded-b bg-white dark:bg-gray-900"
                    style={{
                        ...columnSizeVars,
                        width: "100%",
                    }}
                >
                    <div className="tbody">
                        {table.getRowModel().rows.map((row, idx) => {
                            const isSelected = selectedRowKeys.includes(
                                getRowKey(dataSource[idx], idx)
                            );
                            const isCursorRow =
                                isFocused === true && cursorIndex === idx;

                            let rowCls = "tr flex ";
                            if (isCursorRow && isSelected) {
                                rowCls +=
                                    "bg-teal-200 dark:bg-teal-800/50 border-l-4 border-teal-500 dark:border-teal-400 font-semibold";
                            } else if (isCursorRow) {
                                rowCls +=
                                    "bg-teal-100/70 dark:bg-teal-900/40 border-l-4 border-teal-500 dark:border-teal-400";
                            } else if (isSelected) {
                                rowCls +=
                                    "bg-blue-100 dark:bg-blue-900/40 border-l-4 border-blue-400 dark:border-blue-500 font-semibold";
                            } else {
                                rowCls +=
                                    "hover:bg-gray-50 dark:hover:bg-gray-800";
                            }
                            if (rowDraggable) {
                                rowCls += " select-none";
                            }

                            return (
                            <div
                                key={row.id}
                                data-row-index={idx}
                                className={rowCls}
                                draggable={rowDraggable}
                                onMouseDown={(e) => onRowMouseDown?.(idx, e)}
                                onDragStart={(e) => onRowDragStart?.(idx, e)}
                                onDragEnd={onRowDragEnd}
                                onClickCapture={(e) => {
                                    if (!rowDraggable || !e.shiftKey) return;
                                    if ((e.target as Element).closest("input, textarea, button, [contenteditable]")) return;
                                    // Shift 单击才做区间选择，按下时仍允许起拖。
                                    e.stopPropagation();
                                    handleCheckboxChange(idx, e);
                                    onRowClick?.(idx);
                                }}
                                onClick={() => {
                                    if (rowDraggable) setLastSelected(idx);
                                    onRowClick?.(idx);
                                }}
                            >
                                {/* 多选列 */}
                                <div
                                    className="td flex items-center justify-center px-2 py-1 border-b border-gray-200 dark:border-gray-700"
                                    style={{ width: 36, flex: "0 0 36px" }}
                                >
                                    <input
                                        type="checkbox"
                                        checked={selectedRowKeys.includes(
                                            getRowKey(dataSource[idx], idx)
                                        )}
                                        onChange={(e) =>
                                            handleCheckboxChange(idx, e)
                                        }
                                        onClick={(e) => e.stopPropagation()}
                                        aria-label="Select row"
                                        className="form-checkbox h-4 w-4 text-blue-600 border-gray-300 dark:border-gray-600 dark:bg-gray-800 dark:checked:bg-blue-500 dark:checked:border-blue-500 focus:ring-blue-500 focus:ring-2 transition-colors"
                                    />
                                </div>
                                {row.getVisibleCells().map((cell) => (
                                    <div
                                        key={cell.id}
                                        className="td truncate px-2 py-1 border-b border-gray-200 dark:border-gray-700"
                                        style={{
                                            flex: `0 0 calc(var(--col-${cell.column.id}-size) * 1px)`,
                                            minWidth:
                                                cell.column.columnDef.minSize ??
                                                60,
                                            maxWidth:
                                                cell.column.columnDef.maxSize ??
                                                800,
                                        }}
                                    >
                                        {flexRender(
                                            cell.column.columnDef.cell,
                                            cell.getContext()
                                        )}
                                    </div>
                                ))}
                            </div>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
}
