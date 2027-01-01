import React, { useRef, useState, useEffect } from "react";
import { DesktopIcon, DiscIcon } from "@radix-ui/react-icons";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { computeDeviceBarMaxVisible } from "@goofy/ui/src/deviceBarLayout";

export interface DeviceInfo {
    device: string;
    description: string;
    size: number;
    mountpoints: Array<{ path: string }>;
    isSystem: boolean;
    isRemovable: boolean;
}

interface DeviceBarProps {
    devices: DeviceInfo[];
    currentPath: string;
    onDeviceClick: (mountPath: string) => void;
    /** 右侧工具区预留宽度（RFC-032 HeaderToolbar） */
    reservedEndWidth?: number;
    /** 嵌入 AppTopChrome 时去掉独立边框/背景 */
    embedded?: boolean;
}

export const DeviceBar: React.FC<DeviceBarProps> = ({
    devices,
    currentPath,
    onDeviceClick,
    reservedEndWidth = 0,
    embedded = false,
}) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const allMounts = devices.flatMap((dev) =>
        dev.mountpoints.map((mp) => ({
            ...dev,
            mountPath: mp.path,
        }))
    );
    const [maxVisible, setMaxVisible] = useState<number>(allMounts.length);

    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;

        const update = () => {
            setMaxVisible(
                computeDeviceBarMaxVisible(
                    el.offsetWidth,
                    allMounts.length,
                    reservedEndWidth
                )
            );
        };

        update();
        const observer = new ResizeObserver(update);
        observer.observe(el);
        return () => observer.disconnect();
    }, [allMounts.length, reservedEndWidth]);

    const isActive = (path: string) => currentPath.startsWith(path);
    const visible = allMounts.slice(0, maxVisible);
    const overflow = allMounts.slice(maxVisible);

    const renderBtn = (dev: DeviceInfo & { mountPath: string }) => {
        const Icon = dev.mountPath === "/" ? DesktopIcon : DiscIcon;
        return (
            <button
                key={dev.mountPath}
                className={
                    "flex items-center gap-1 px-2 h-8 rounded text-xs font-medium transition-colors max-w-[110px] truncate justify-center " +
                    (isActive(dev.mountPath)
                        ? "bg-blue-600 text-white shadow"
                        : "bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-blue-100 dark:hover:bg-blue-900")
                }
                title={dev.description || dev.device}
                onClick={() => onDeviceClick(dev.mountPath)}
            >
                <Icon className="w-4 h-4 mr-1 shrink-0" />
                <span className="truncate">{dev.mountPath}</span>
            </button>
        );
    };

    const rootClass = embedded
        ? "flex flex-row gap-2 flex-1 min-w-0 px-2 items-center overflow-x-hidden h-8"
        : "flex flex-row gap-2 px-4 py-1 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 items-center overflow-x-hidden";

    return (
        <div ref={containerRef} className={rootClass} data-testid="device-bar">
            {visible.map(renderBtn)}
            {overflow.length > 0 && (
                <DropdownMenu.Root>
                    <DropdownMenu.Trigger asChild>
                        <button
                            type="button"
                            className="flex items-center justify-center w-8 h-8 rounded bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 text-lg font-bold shrink-0"
                        >
                            …
                        </button>
                    </DropdownMenu.Trigger>
                    <DropdownMenu.Portal>
                        <DropdownMenu.Content
                            side="bottom"
                            align="start"
                            sideOffset={4}
                            className="z-50 min-w-[160px] max-w-xs max-h-60 overflow-y-auto bg-white dark:bg-gray-800 rounded shadow-lg p-1 border border-gray-200 dark:border-gray-700"
                            style={{
                                maxHeight: 240,
                                overflowY: "auto",
                                maxWidth: 320,
                                zIndex: 9999,
                            }}
                        >
                            {overflow.map((dev) => (
                                <DropdownMenu.Item
                                    key={dev.mountPath}
                                    className={
                                        "flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition-colors max-w-[140px] truncate cursor-pointer select-none " +
                                        (isActive(dev.mountPath)
                                            ? "bg-blue-600 text-white shadow"
                                            : "hover:bg-blue-100 dark:hover:bg-blue-900 text-gray-700 dark:text-gray-200")
                                    }
                                    onSelect={() =>
                                        onDeviceClick(dev.mountPath)
                                    }
                                    title={dev.description || dev.device}
                                >
                                    {dev.mountPath === "/" ? (
                                        <DesktopIcon className="w-4 h-4 mr-1 shrink-0" />
                                    ) : (
                                        <DiscIcon className="w-4 h-4 mr-1 shrink-0" />
                                    )}
                                    <span className="truncate">
                                        {dev.mountPath}
                                    </span>
                                </DropdownMenu.Item>
                            ))}
                        </DropdownMenu.Content>
                    </DropdownMenu.Portal>
                </DropdownMenu.Root>
            )}
        </div>
    );
};

export default DeviceBar;
