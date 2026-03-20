import { type NextRequest } from "next/server";

function cleanIpCandidate(value: string | null | undefined) {
  const normalized = value?.trim().replace(/^"+|"+$/g, "") ?? "";
  if (!normalized) {
    return null;
  }

  const lower = normalized.toLowerCase();
  if (lower === "unknown" || lower === "null" || lower === "undefined") {
    return null;
  }

  if (normalized.startsWith("[") && normalized.includes("]")) {
    return normalized.slice(1, normalized.indexOf("]")) || null;
  }

  const ipv4WithPort = normalized.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
  if (ipv4WithPort) {
    return ipv4WithPort[1];
  }

  return normalized;
}

function parseForwardedHeader(value: string | null) {
  if (!value) {
    return null;
  }

  const firstEntry = value.split(",")[0]?.trim();
  if (!firstEntry) {
    return null;
  }

  const forwardPart = firstEntry
    .split(";")
    .map((segment) => segment.trim())
    .find((segment) => segment.toLowerCase().startsWith("for="));

  if (!forwardPart) {
    return null;
  }

  const candidate = forwardPart.slice(4).trim();
  return cleanIpCandidate(candidate);
}

export function extractClientIp(request: Pick<NextRequest, "headers">) {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstValue = forwardedFor.split(",")[0]?.trim();
    const normalized = cleanIpCandidate(firstValue);
    if (normalized) {
      return normalized;
    }
  }

  const realIp = cleanIpCandidate(request.headers.get("x-real-ip"));
  if (realIp) {
    return realIp;
  }

  const cloudflareIp = cleanIpCandidate(request.headers.get("cf-connecting-ip"));
  if (cloudflareIp) {
    return cloudflareIp;
  }

  return parseForwardedHeader(request.headers.get("forwarded"));
}

