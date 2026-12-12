"use client";
import { useEffect, useSyncExternalStore } from "react";
import { Icon } from "./icons";

const subscribe = (callback: () => void) => {
  window.addEventListener("ers-theme", callback);
  window.addEventListener("storage", callback);
  const preference = window.matchMedia?.("(prefers-color-scheme: dark)");
  preference?.addEventListener?.("change", callback);
  return () => {
    window.removeEventListener("ers-theme", callback);
    window.removeEventListener("storage", callback);
    preference?.removeEventListener?.("change", callback);
  };
};

function snapshot(): "light" | "dark" {
  try {
    const saved = localStorage.getItem("ers-theme");
    if (saved === "dark" || saved === "light") return saved;
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  } catch {
    return "light";
  }
}

export function ThemeControl() {
  const theme = useSyncExternalStore(subscribe, snapshot, () => "light");
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem("ers-theme", next);
    } catch {
      /* Storage can be disabled. */
    }
    document.documentElement.dataset.theme = next;
    window.dispatchEvent(new Event("ers-theme"));
  }
  const label = `Switch to ${theme === "dark" ? "light" : "dark"} mode`;
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={label}
      title={label}
      onClick={toggle}
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} />
    </button>
  );
}
