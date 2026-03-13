import { describe, expect, it } from "vitest";
import { getNextThemeMode, resolveThemeMode } from "./theme";

describe("theme helpers", () => {
  it("falls back to light when theme is missing", () => {
    expect(resolveThemeMode(null)).toBe("light");
    expect(resolveThemeMode(undefined)).toBe("light");
    expect(resolveThemeMode("sepia")).toBe("light");
  });

  it("keeps valid theme values", () => {
    expect(resolveThemeMode("light")).toBe("light");
    expect(resolveThemeMode("dark")).toBe("dark");
  });

  it("toggles between light and dark", () => {
    expect(getNextThemeMode("light")).toBe("dark");
    expect(getNextThemeMode("dark")).toBe("light");
  });
});
