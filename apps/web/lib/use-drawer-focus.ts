"use client";
import { useEffect, type RefObject } from "react";

/** Responsive drawers become keyboard-contained dialogs only while they overlay the workspace. */
export function useDrawerFocus(
  shell: RefObject<HTMLDivElement | null>,
  libraryOpen: boolean,
  sourceOpen: boolean,
  onClose: (panel: "library" | "source") => void,
) {
  useEffect(() => {
    if (!window.matchMedia) return;
    const libraryQuery = window.matchMedia("(max-width: 1023px)");
    const sourceQuery = window.matchMedia("(max-width: 1279px)");
    let release: (() => void) | undefined;
    function activate() {
      release?.();
      release = undefined;
      const root = shell.current;
      const kind =
        libraryOpen && libraryQuery.matches
          ? "library"
          : sourceOpen && sourceQuery.matches
            ? "source"
            : null;
      if (!kind || !root) return;
      const panel = root.querySelector<HTMLElement>(
        kind === "library" ? ".library-pane" : ".evidence-pane",
      );
      if (!panel) return;
      const previous = document.activeElement as HTMLElement | null;
      const oldRole = panel.getAttribute("role");
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-modal", "true");
      const siblings = [
        root.querySelector<HTMLElement>(".topbar"),
        ...Array.from(root.querySelector(".studio-body")?.children ?? []),
      ].filter(
        (element): element is HTMLElement =>
          element instanceof HTMLElement &&
          element !== panel &&
          !element.classList.contains("scrim"),
      );
      const oldInert = siblings.map((element) => element.inert);
      siblings.forEach((element) => {
        element.inert = true;
      });
      const focusable = () =>
        Array.from(
          panel.querySelectorAll<HTMLElement>(
            'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]',
          ),
        ).filter(
          (element) =>
            !element.hidden && getComputedStyle(element).display !== "none",
        );
      if (!panel.contains(document.activeElement)) focusable()[0]?.focus();
      function keyboard(event: KeyboardEvent) {
        if (root?.querySelector("dialog[open]")) return;
        if (event.key === "Escape") {
          event.preventDefault();
          onClose(kind!);
          return;
        }
        if (event.key !== "Tab") return;
        const items = focusable();
        const first = items[0],
          last = items.at(-1);
        if (
          event.shiftKey &&
          (document.activeElement === first ||
            !panel!.contains(document.activeElement))
        ) {
          event.preventDefault();
          last?.focus();
        } else if (
          !event.shiftKey &&
          (document.activeElement === last ||
            !panel!.contains(document.activeElement))
        ) {
          event.preventDefault();
          first?.focus();
        }
      }
      document.addEventListener("keydown", keyboard);
      release = () => {
        document.removeEventListener("keydown", keyboard);
        siblings.forEach((element, index) => {
          element.inert = oldInert[index];
        });
        if (oldRole) panel.setAttribute("role", oldRole);
        else panel.removeAttribute("role");
        panel.removeAttribute("aria-modal");
        if (previous?.isConnected) previous.focus();
      };
    }
    activate();
    libraryQuery.addEventListener("change", activate);
    sourceQuery.addEventListener("change", activate);
    return () => {
      libraryQuery.removeEventListener("change", activate);
      sourceQuery.removeEventListener("change", activate);
      release?.();
    };
  }, [shell, libraryOpen, sourceOpen, onClose]);
}
