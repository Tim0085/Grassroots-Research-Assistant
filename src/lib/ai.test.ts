import { describe, expect, it } from "vitest";
import { parseDoubaoJsonResponse } from "./doubao-json";

describe("parseDoubaoJsonResponse", () => {
  it("parses a plain JSON object", () => {
    const result = parseDoubaoJsonResponse<{ rewrittenQuestion: string }>(
      '{"rewrittenQuestion":"请先介绍一下近况"}',
    );

    expect(result.rewrittenQuestion).toBe("请先介绍一下近况");
  });

  it("parses fenced JSON content", () => {
    const result = parseDoubaoJsonResponse<{ shouldFollowUp: boolean }>(
      '```json\n{"shouldFollowUp":true,"followUpQuestion":"能具体说说吗？"}\n```',
    );

    expect(result.shouldFollowUp).toBe(true);
  });

  it("extracts the first JSON object from mixed text", () => {
    const result = parseDoubaoJsonResponse<{ summary: string }>(
      '好的，下面是结果：\n{"summary":"这是摘要","tags":["民生"]}\n请查收。',
    );

    expect(result.summary).toBe("这是摘要");
  });

  it("throws on invalid non-json content", () => {
    expect(() => parseDoubaoJsonResponse("not-json-response")).toThrow(/Unable to parse Doubao JSON response/);
  });
});
