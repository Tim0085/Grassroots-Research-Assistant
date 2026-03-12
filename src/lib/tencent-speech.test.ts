import { describe, expect, it } from "vitest";
import {
  buildTencentRealtimeAsrUrl,
  createTencentWavHeader,
  mergeTencentWavBuffers,
  parseTencentSpeechExtraConfig,
  parseTencentSpeechSecretPayload,
  splitTencentTextIntoChunks,
  stringifyTencentSpeechExtraConfig,
} from "./tencent-speech";

function createFakeWav(sampleRate: number, pcmBytes: number[]) {
  const data = Buffer.from(pcmBytes);
  const header = createTencentWavHeader(data.length, sampleRate);
  return Buffer.concat([header, data]);
}

describe("buildTencentRealtimeAsrUrl", () => {
  it("includes all required signature parameters", () => {
    const authorized = buildTencentRealtimeAsrUrl({
      appId: "1250000000",
      secretId: "secret-id-demo",
      secretKey: "secret-key-demo",
      engineModelType: "16k_zh",
      voiceId: "voice-demo",
      timestamp: 1_700_000_000,
      expiredInSeconds: 3600,
      nonce: 24680,
    });

    const url = new URL(authorized.url);

    expect(url.pathname).toBe("/asr/v2/1250000000");
    expect(url.searchParams.get("secretid")).toBe("secret-id-demo");
    expect(url.searchParams.get("timestamp")).toBe("1700000000");
    expect(url.searchParams.get("expired")).toBe("1700003600");
    expect(url.searchParams.get("nonce")).toBe("24680");
    expect(url.searchParams.get("engine_model_type")).toBe("16k_zh");
    expect(url.searchParams.get("voice_id")).toBe("voice-demo");
    expect(url.searchParams.get("signature")).toBeTruthy();
  });
});

describe("splitTencentTextIntoChunks", () => {
  it("splits long text into manageable chunks", () => {
    const text = "这是第一句。".repeat(80);
    const chunks = splitTencentTextIntoChunks(text, 60);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 60)).toBe(true);
    expect(chunks.join("")).toContain("这是第一句");
  });
});

describe("mergeTencentWavBuffers", () => {
  it("creates a valid merged wav buffer", () => {
    const left = createFakeWav(16000, [0, 1, 2, 3]);
    const right = createFakeWav(16000, [4, 5, 6, 7, 8, 9]);

    const merged = mergeTencentWavBuffers([left, right], 16000);

    expect(merged.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(merged.subarray(8, 12).toString("ascii")).toBe("WAVE");
    expect(merged.readUInt32LE(40)).toBe(10);
    expect(merged.length).toBe(54);
  });
});

describe("Tencent config helpers", () => {
  it("parses secret payload safely", () => {
    expect(parseTencentSpeechSecretPayload('{"secretId":"id-demo","secretKey":"key-demo"}')).toEqual({
      secretId: "id-demo",
      secretKey: "key-demo",
    });
    expect(parseTencentSpeechSecretPayload("not-json")).toEqual({ secretId: null, secretKey: null });
  });

  it("round-trips extra config with defaults", () => {
    const json = stringifyTencentSpeechExtraConfig({
      appId: "1250000000",
      region: "ap-shanghai",
      asrEngineModel: "16k_zh",
      ttsVoiceType: 502001,
      ttsSpeed: 1.4,
      ttsSampleRate: 16000,
    });

    expect(parseTencentSpeechExtraConfig(json)).toMatchObject({
      appId: "1250000000",
      region: "ap-shanghai",
      asrEngineModel: "16k_zh",
      ttsVoiceType: 502001,
      ttsSampleRate: 16000,
    });
  });
});
