import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Menu } from "./menu";

it("supports keyboard navigation, skips disabled actions, and restores trigger focus", () => {
  const select = vi.fn();
  render(
    <Menu
      label="Source actions"
      trigger="Actions"
      items={[
        { label: "Open", onSelect: select },
        { label: "Unavailable", onSelect: select, disabled: true },
        { label: "Delete", onSelect: select },
      ]}
    />,
  );
  const trigger = screen.getByRole("button", { name: "Source actions" });
  fireEvent.keyDown(trigger, { key: "ArrowDown" });
  expect(screen.getByRole("menuitem", { name: "Open" })).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
  expect(screen.getByRole("menuitem", { name: "Delete" })).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: "Home" });
  expect(screen.getByRole("menuitem", { name: "Open" })).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  expect(trigger).toHaveFocus();
  expect(screen.queryByRole("menu")).toBeNull();
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole("menuitem", { name: "Open" }));
  expect(select).toHaveBeenCalledOnce();
  expect(screen.queryByRole("menu")).toBeNull();
});
