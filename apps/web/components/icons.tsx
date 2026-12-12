import type { CSSProperties } from "react";

export type IconName =
  | "book"
  | "search"
  | "upload"
  | "arrow"
  | "sun"
  | "moon"
  | "close"
  | "chevron"
  | "plus"
  | "check"
  | "file"
  | "chart"
  | "settings"
  | "logout"
  | "download"
  | "trash"
  | "refresh"
  | "link"
  | "thumb"
  | "dots"
  | "sidebar"
  | "alert"
  | "clock"
  | "layers"
  | "lock"
  | "crop"
  | "text"
  | "page";

const paths: Record<IconName, string> = {
  book: "M3 4h6a3 3 0 0 1 3 3v14a4 4 0 0 0-4-2H3V4Zm18 0h-6a3 3 0 0 0-3 3v14a4 4 0 0 1 4-2h5V4Z",
  search: "M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
  upload: "M12 16V4m-5 5 5-5 5 5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  sun: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  moon: "M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z",
  close: "m6 6 12 12M6 18 18 6",
  chevron: "m9 5 7 7-7 7",
  plus: "M12 5v14M5 12h14",
  check: "m5 12 4.5 4.5L19 7",
  file: "M6 3h8l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm8 0v4h4",
  chart: "M4 4v16h16M8 16v-4m4 4V8m4 8v-6",
  settings:
    "M4 7h10m4 0h2M4 17h4m4 0h8M14 5v4m-6 6v4M16 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm-6 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  logout: "M10 4H5v16h5m4-12 4 4-4 4m-6-4h10",
  download: "M12 4v11m-5-5 5 5 5-5M4 19h16",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6m4-6v6",
  refresh: "M20 5v5h-5M4 19v-5h5m10-4a7 7 0 0 0-12.5-3M5 14a7 7 0 0 0 12.5 3",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  thumb:
    "M7 11v9H4v-9h3Zm0 0 4-7a2 2 0 0 1 2 2.5L12.5 10H18a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 16.8 20H7",
  dots: "M5 12h.01M12 12h.01M19 12h.01",
  sidebar: "M4 5h16v14H4V5Zm5 0v14",
  alert:
    "M12 8v5m0 3h.01M10.3 4.2 2.8 17.5A2 2 0 0 0 4.5 20.5h15a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z",
  clock: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  layers: "m12 4 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5",
  lock: "M6 11h12v9H6v-9Zm2 0V8a4 4 0 1 1 8 0v3",
  crop: "M7 3v14h14M3 7h14v14",
  text: "M5 6h14M5 10h14M5 14h9M5 18h11",
  page: "M6 3h12v18H6V3Zm3 5h6m-6 4h6m-6 4h3",
};

export function Icon({
  name,
  size = 18,
  style,
  className,
}: {
  name: IconName;
  size?: number;
  style?: CSSProperties;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "dots" ? 3 : 1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={style}
      className={className}
    >
      <path d={paths[name]} />
    </svg>
  );
}

/** Brand mark: a source page with one highlighted line — the product in one glyph. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      aria-hidden="true"
      className="logo-mark"
    >
      <rect x="1" y="1" width="26" height="26" rx="7" className="logo-tile" />
      <path
        d="M9 7.5h7l3.5 3.5V20a.5.5 0 0 1-.5.5H9a.5.5 0 0 1-.5-.5V8a.5.5 0 0 1 .5-.5Z"
        className="logo-page"
      />
      <rect
        x="10.5"
        y="13"
        width="7.5"
        height="2.6"
        rx="1"
        className="logo-mark-line"
      />
      <path d="M10.5 18h5" className="logo-rule" />
      <path d="M10.5 10.5h3.5" className="logo-rule" />
    </svg>
  );
}
