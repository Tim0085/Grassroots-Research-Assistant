import path from "node:path";
import { format } from "date-fns";
import { zhCN } from "date-fns/locale";
import { clsx, type ClassValue } from "clsx";

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function formatDateTime(value: Date | string | null | undefined) {
  if (!value) return "-";
  const date = value instanceof Date ? value : new Date(value);
  return format(date, "yyyy-MM-dd HH:mm", { locale: zhCN });
}

export function safeJsonParse<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;

  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function normalizeKey(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_+/g, "_");
}

export function truncate(value: string, length = 120) {
  if (value.length <= length) return value;
  return `${value.slice(0, length)}...`;
}

export function average(numbers: number[]) {
  if (!numbers.length) return 0;
  const total = numbers.reduce((sum, value) => sum + value, 0);
  return total / numbers.length;
}

export function ensureArray<T>(value: T | T[] | null | undefined): T[] {
  if (Array.isArray(value)) return value;
  if (value == null) return [];
  return [value];
}

export function getBaseUrl() {
  return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
}

export function maskSecret(secret: string | null | undefined) {
  if (!secret) return "未设置";
  if (secret.length <= 6) return "*".repeat(secret.length);
  return `${secret.slice(0, 3)}${"*".repeat(Math.max(4, secret.length - 6))}${secret.slice(-3)}`;
}

function resolveDatabaseFilePaths(databaseUrl: string | undefined) {
  const defaultAbsolute = path.join(process.cwd(), "prisma", "dev.db");
  const defaultRelative = "prisma/dev.db";

  if (!databaseUrl?.trim()) {
    return {
      databaseRelative: defaultRelative,
      databaseAbsolute: defaultAbsolute,
    };
  }

  const normalizedUrl = databaseUrl.trim();

  if (!normalizedUrl.startsWith("file:")) {
    return {
      databaseRelative: normalizedUrl,
      databaseAbsolute: normalizedUrl,
    };
  }

  const filePath = normalizedUrl.slice("file:".length);

  if (!filePath) {
    return {
      databaseRelative: defaultRelative,
      databaseAbsolute: defaultAbsolute,
    };
  }

  if (path.isAbsolute(filePath)) {
    return {
      databaseRelative: filePath,
      databaseAbsolute: filePath,
    };
  }

  const absolutePath = path.resolve(process.cwd(), "prisma", filePath);
  const relativePath = path.relative(process.cwd(), absolutePath).replace(/\\/g, "/") || defaultRelative;

  return {
    databaseRelative: relativePath,
    databaseAbsolute: absolutePath,
  };
}

export function getStoragePaths() {
  const databasePaths = resolveDatabaseFilePaths(process.env.DATABASE_URL);

  return {
    databaseRelative: databasePaths.databaseRelative,
    databaseAbsolute: databasePaths.databaseAbsolute,
    audioUploadsRelative: "public/uploads/audio",
    audioUploadsAbsolute: path.join(process.cwd(), "public", "uploads", "audio"),
    questionUploadsRelative: "public/uploads/questions",
    questionUploadsAbsolute: path.join(process.cwd(), "public", "uploads", "questions"),
    browserLocalStorage: "浏览器 localStorage 会保存受访者续答 token，用于刷新后继续当前访谈。",
    browserCookie: "研究员登录态保存在浏览器 Cookie 中。",
    envFileRelative: ".env",
    envFileAbsolute: path.join(process.cwd(), ".env"),
  };
}
