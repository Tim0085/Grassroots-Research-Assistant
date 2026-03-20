import { describe, expect, it } from "vitest";
import { extractClientIp } from "./request-ip";

function createRequest(headers: Record<string, string>) {
  return {
    headers: new Headers(headers),
  };
}

describe("extractClientIp", () => {
  it("prefers first x-forwarded-for value", () => {
    const request = createRequest({
      "x-forwarded-for": "203.0.113.9, 10.0.0.1",
      "x-real-ip": "198.51.100.4",
    });

    expect(extractClientIp(request)).toBe("203.0.113.9");
  });

  it("falls back to x-real-ip and strips ipv4 port", () => {
    const request = createRequest({
      "x-real-ip": "198.51.100.4:443",
    });

    expect(extractClientIp(request)).toBe("198.51.100.4");
  });

  it("uses cf-connecting-ip when other headers are missing", () => {
    const request = createRequest({
      "cf-connecting-ip": "2001:db8::5",
    });

    expect(extractClientIp(request)).toBe("2001:db8::5");
  });

  it("parses forwarded header", () => {
    const request = createRequest({
      forwarded: 'for="[2001:db8:cafe::17]:4711";proto=https;by=203.0.113.43',
    });

    expect(extractClientIp(request)).toBe("2001:db8:cafe::17");
  });

  it("returns null when headers are empty or invalid", () => {
    const request = createRequest({
      "x-forwarded-for": "unknown",
    });

    expect(extractClientIp(request)).toBeNull();
  });
});
