export const THEME_STORAGE_KEY = "grassroots-theme";

export const DEFAULT_THEME = "light" as const;

export const AVAILABLE_THEMES = [DEFAULT_THEME, "dark"] as const;

export type ThemeMode = (typeof AVAILABLE_THEMES)[number];

export function isThemeMode(value: string | null | undefined): value is ThemeMode {
  return value === "light" || value === "dark";
}

export function resolveThemeMode(value: string | null | undefined): ThemeMode {
  return isThemeMode(value) ? value : DEFAULT_THEME;
}

export function getNextThemeMode(theme: ThemeMode): ThemeMode {
  return theme === "light" ? "dark" : "light";
}
