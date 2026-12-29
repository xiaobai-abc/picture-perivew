export type Theme = "light" | "dark" | "system";

export const THEME_KEY = "pp-theme";

export function storedTheme(): Theme {
  if (typeof window === "undefined") return "system";
  const v = window.localStorage.getItem(THEME_KEY);
  return v === "light" || v === "dark" || v === "system" ? v : "system";
}

export function applyTheme(t: Theme) {
  const root = document.documentElement;
  root.classList.add("theme-transition");
  window.setTimeout(() => root.classList.remove("theme-transition"), 450);
  const dark = t === "dark" || (t === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  root.classList.toggle("dark", dark);
}

/** layout 内联脚本用：首帧前定暗色，避免闪白（与此处逻辑保持一致） */
export const THEME_INIT_SCRIPT = `(() => { try {
  const t = localStorage.getItem('${THEME_KEY}') || 'system';
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
} catch {} })()`;
