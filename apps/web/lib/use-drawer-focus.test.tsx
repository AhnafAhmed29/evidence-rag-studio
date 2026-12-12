import { fireEvent, render, screen } from "@testing-library/react";
import { useCallback, useRef, useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { useDrawerFocus } from "./use-drawer-focus";

afterEach(() => vi.unstubAllGlobals());
it("contains keyboard focus in a mobile drawer and restores it on Escape", () => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  function Harness() {
    const ref = useRef<HTMLDivElement>(null);
    const [open, setOpen] = useState(false);
    const close = useCallback(() => setOpen(false), []);
    useDrawerFocus(ref, open, false, close);
    return (
      <div ref={ref}>
        <header className="topbar">
          <button onClick={() => setOpen(true)}>Open library</button>
        </header>
        <div className="studio-body">
          <aside className="library-pane" aria-label="Library">
            <button>First action</button>
            <button>Last action</button>
          </aside>
          <main>Background</main>
        </div>
      </div>
    );
  }
  render(<Harness />);
  const trigger = screen.getByRole("button", { name: "Open library" });
  trigger.focus();
  fireEvent.click(trigger);
  expect(screen.getByRole("dialog", { name: "Library" })).toHaveAttribute(
    "aria-modal",
    "true",
  );
  const first = screen.getByRole("button", { name: "First action" });
  const last = screen.getByRole("button", { name: "Last action" });
  expect(first).toHaveFocus();
  fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
  expect(last).toHaveFocus();
  fireEvent.keyDown(last, { key: "Tab" });
  expect(first).toHaveFocus();
  fireEvent.keyDown(first, { key: "Escape" });
  expect(trigger).toHaveFocus();
  expect(screen.queryByRole("dialog")).toBeNull();
});
