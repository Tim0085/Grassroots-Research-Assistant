"use client";

import { MoonStar, SunMedium } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { DEFAULT_THEME, getNextThemeMode, resolveThemeMode, THEME_STORAGE_KEY, type ThemeMode } from "@/lib/theme";

type ThemeTogglePillProps = {
  name: string;
  roleLabel: string;
};

export function ThemeTogglePill({ name, roleLabel }: ThemeTogglePillProps) {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof document === "undefined") {
      return DEFAULT_THEME;
    }

    return resolveThemeMode(document.documentElement.dataset.theme);
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;

    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
    }
  }, [theme]);

  const nextThemeLabel = useMemo(
    () =>
      getNextThemeMode(theme) === "dark"
        ? "\u70b9\u51fb\u5207\u6362\u4e3a\u6df1\u8272\u4e3b\u9898"
        : "\u70b9\u51fb\u5207\u6362\u4e3a\u6d45\u8272\u4e3b\u9898",
    [theme],
  );
  const modeLabel = theme === "light" ? "\u6d45\u8272" : "\u6df1\u8272";
  const Icon = theme === "light" ? SunMedium : MoonStar;

  return (
    <button
      aria-label={nextThemeLabel}
      className="user-pill theme-toggle-pill"
      onClick={() => setTheme((currentTheme) => getNextThemeMode(currentTheme))}
      title={nextThemeLabel}
      type="button"
    >
      <span aria-hidden="true" className="badge-dot theme-badge">
        <Icon size={14} strokeWidth={2.2} />
      </span>
      <span className="user-pill-copy">
        <strong>{name}</strong>
        <small>{`${roleLabel} \u00b7 ${modeLabel}`}</small>
      </span>
    </button>
  );
}
