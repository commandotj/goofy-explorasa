import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import UserCommandsPanel from "@goofy/ui/src/UserCommandsPanel";

describe("UserCommandsPanel", () => {
  it("renders saved commands and runs on click", () => {
    const onRun = jest.fn();
    render(
      <UserCommandsPanel
        commands={[
          { id: "1", name: "List", command: "ls", sortOrder: 0 },
        ]}
        isRunning={false}
        onRun={onRun}
        onSaveCommands={jest.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "List" }));
    expect(onRun).toHaveBeenCalledWith("ls");
  });

  it("opens manage dialog", () => {
    render(
      <UserCommandsPanel
        commands={[]}
        isRunning={false}
        onRun={jest.fn()}
        onSaveCommands={jest.fn()}
      />,
    );
    fireEvent.click(screen.getByTestId("user-commands-manage"));
    expect(screen.getByTestId("user-command-new-name")).toBeInTheDocument();
  });
});
