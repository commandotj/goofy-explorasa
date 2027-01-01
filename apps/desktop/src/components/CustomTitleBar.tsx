import React, { useCallback } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { APP_DISPLAY_NAME } from "../constants/brand";
import { CUSTOM_TITLE_BAR_HEIGHT_PX } from "./titleBarConstants";
import TitleBarActions, { type TitleBarActionsProps } from "./TitleBarActions";

const isTauriRuntime = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export interface CustomTitleBarProps extends TitleBarActionsProps {}

/**
 * Tauri 自定义标题栏（文档流首行；macOS Overlay 保留交通灯）。
 * @see https://v2.tauri.app/learn/window-customization/
 */
const CustomTitleBar: React.FC<CustomTitleBarProps> = ({
  isDark,
  onThemeToggle,
  onOpenSettings,
}) => {
  const handlePointerDown = useCallback((event: React.PointerEvent<HTMLElement>) => {
    if (!isTauriRuntime() || event.button !== 0) {
      return;
    }

    const target = event.target as HTMLElement;
    if (target.closest(".titlebar-no-drag, button, a, input, select, textarea")) {
      return;
    }

    const appWindow = getCurrentWindow();
    if (event.detail === 2) {
      void appWindow.toggleMaximize();
      return;
    }

    void appWindow.startDragging();
  }, []);

  return (
    <header
      data-testid="custom-title-bar"
      data-tauri-drag-region
      className="custom-title-bar surface-titlebar flex w-full shrink-0 items-center pl-[76px] pr-2 select-none"
      style={{ height: CUSTOM_TITLE_BAR_HEIGHT_PX }}
      onPointerDown={handlePointerDown}
    >
      <span data-tauri-drag-region className="pointer-events-none flex items-center gap-2 text-sm font-semibold">
        <img data-tauri-drag-region src="/icon.svg" alt="" className="h-5 w-5 rounded-[5px]" />
        <span data-tauri-drag-region>{APP_DISPLAY_NAME}</span>
      </span>
      <TitleBarActions
        isDark={isDark}
        onThemeToggle={onThemeToggle}
        onOpenSettings={onOpenSettings}
      />
    </header>
  );
};

export default CustomTitleBar;
