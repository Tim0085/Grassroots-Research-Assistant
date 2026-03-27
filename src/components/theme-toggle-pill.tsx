"use client";

import { MoonStar, SunMedium } from "lucide-react";
import { useMemo, useSyncExternalStore } from "react";
import { DEFAULT_THEME, getNextThemeMode, resolveThemeMode, THEME_STORAGE_KEY, type ThemeMode } from "@/lib/theme";

type ThemeTogglePillProps = {
  compact?: boolean;
  name?: string;
  roleLabel?: string;
};

const THEME_CHANGE_EVENT = "grassroots-theme-change";

function subscribeToTheme(callback: () => void) {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handleThemeChange = () => callback();
  window.addEventListener("storage", handleThemeChange);
  window.addEventListener(THEME_CHANGE_EVENT, handleThemeChange);

  return () => {
    window.removeEventListener("storage", handleThemeChange);
    window.removeEventListener(THEME_CHANGE_EVENT, handleThemeChange);
  };
}

function getThemeSnapshot(): ThemeMode {
  if (typeof document === "undefined") {
    return DEFAULT_THEME;
  }

  return resolveThemeMode(document.documentElement.dataset.theme);
}

export function ThemeTogglePill({ compact = false, name, roleLabel }: ThemeTogglePillProps) {
  const theme = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, () => DEFAULT_THEME);
  const safeName = name ?? "\u4e3b\u9898";
  const safeRoleLabel = roleLabel ?? "\u754c\u9762\u6a21\u5f0f";

  const nextThemeLabel = useMemo(
    () =>
      getNextThemeMode(theme) === "dark"
        ? "\u70b9\u51fb\u5207\u6362\u4e3a\u6df1\u8272\u4e3b\u9898"
        : "\u70b9\u51fb\u5207\u6362\u4e3a\u6d45\u8272\u4e3b\u9898",
    [theme],
  );
  const modeLabel = theme === "light" ? "\u6d45\u8272" : "\u6df1\u8272";
  const Icon = theme === "light" ? SunMedium : MoonStar;

  const toggleTheme = () => {
    const nextTheme = getNextThemeMode(theme);
    document.documentElement.dataset.theme = nextTheme;

    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
    }

    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  };

  if (compact) {
    return (
      <button
        aria-label={nextThemeLabel}
        className="ghost-button theme-toggle-compact"
        onClick={toggleTheme}
        title={nextThemeLabel}
        type="button"
      >
        <Icon aria-hidden="true" size={16} strokeWidth={2.2} />
        <span className="sr-only">{nextThemeLabel}</span>
      </button>
    );
  }

  return (
    <button
      aria-label={nextThemeLabel}
      className="user-pill theme-toggle-pill"
      onClick={toggleTheme}
      title={nextThemeLabel}
      type="button"
    >
      <span aria-hidden="true" className="badge-dot theme-badge">
        <Icon size={14} strokeWidth={2.2} />
      </span>
      <span className="user-pill-copy">
        <strong>{safeName}</strong>
        <small>{`${safeRoleLabel} \u00b7 ${modeLabel}`}</small>
      </span>
    </button>
  );
}
