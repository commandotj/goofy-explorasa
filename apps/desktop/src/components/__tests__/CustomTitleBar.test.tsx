import "@testing-library/jest-dom";
import React from "react";
import { render, screen } from "@testing-library/react";
import CustomTitleBar from "../CustomTitleBar";

describe("CustomTitleBar", () => {
  it("renders approved display name", () => {
    render(
      <CustomTitleBar
        isDark
        onThemeToggle={() => {}}
        onOpenSettings={() => {}}
      />
    );

    expect(screen.getByText("Goofy")).toBeVisible();
  });

  it("exposes data-tauri-drag-region for window dragging", () => {
    render(
      <CustomTitleBar
        isDark
        onThemeToggle={() => {}}
        onOpenSettings={() => {}}
      />
    );
    const bar = screen.getByTestId("custom-title-bar");
    expect(bar).toHaveAttribute("data-tauri-drag-region");
    expect(bar).toHaveClass("custom-title-bar");
  });
});
