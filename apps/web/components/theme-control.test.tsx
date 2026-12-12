import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it } from "vitest";
import { ThemeControl } from "./theme-control";

beforeEach(() => {
  localStorage.clear();
  document.documentElement.dataset.theme = "light";
});

it("changes the document theme, accessible control name, and saved preference", () => {
  render(<ThemeControl />);
  fireEvent.click(screen.getByRole("button", { name: "Switch to dark mode" }));
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(localStorage.getItem("ers-theme")).toBe("dark");
  fireEvent.click(screen.getByRole("button", { name: "Switch to light mode" }));
  expect(document.documentElement.dataset.theme).toBe("light");
});

it("follows theme changes from another tab", () => {
  render(<ThemeControl />);
  act(() => {
    localStorage.setItem("ers-theme", "dark");
    window.dispatchEvent(new Event("storage"));
  });
  expect(
    screen.getByRole("button", { name: "Switch to light mode" }),
  ).toBeInTheDocument();
});
