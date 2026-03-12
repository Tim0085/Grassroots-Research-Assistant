import crypto from "node:crypto";

export const DEFAULT_TENCENT_SPEECH_REGION = "ap-shanghai";
export const DEFAULT_TENCENT_ASR_ENGINE_MODEL = "16k_zh";
export const DEFAULT_TENCENT_TTS_VOICE_TYPE = 502001;
export const DEFAULT_TENCENT_TTS_SPEED = 1;
export const DEFAULT_TENCENT_TTS_SAMPLE_RATE = 16000;
export const DEFAULT_TENCENT_TTS_TEST_TEXT = "您好，欢迎参加本次访谈。";

export type TencentSpeechSecretPayload = {
  secretId: string | null;
  secretKey: string | null;
};

export type TencentSpeechExtraConfig = {
  appId: string | null;
  region: string;
  asrEngineModel: string;
  ttsVoiceType: number;
  ttsSpeed: number;
  ttsSampleRate: number;
};

export type TencentSpeechRuntimeConfig = TencentSpeechSecretPayload & TencentSpeechExtraConfig & {
  isEnabled: boolean;
  source: "database" | "env" | "none";
  provider: "TENCENT_SPEECH";
};

type TencentTtsClientConfig = {
  secretId: string;
  secretKey: string;
  region: string;
  voiceType: number;
  speed: number;
  sampleRate: number;
};

type TencentRealtimeAsrInput = {
  appId: string;
  secretId: string;
  secretKey: string;
  engineModelType?: string;
  voiceId?: string;
  expiredInSeconds?: number;
  needVad?: 0 | 1;
  timestamp?: number;
  nonce?: number;
};

type TencentSdkModule = {
  asr: {
    v20190614: {
      Client: new (input: unknown) => {
        SentenceRecognition: (params: unknown) => Promise<{ Result?: string; RequestId?: string }>;
      };
    };
  };
  tts: {
    v20190823: {
      Client: new (input: unknown) => {
        TextToVoice: (params: unknown) => Promise<{ Audio?: string }>;
      };
    };
  };
};

async function loadTencentSdk() {
  return import("tencentcloud-sdk-nodejs") as Promise<TencentSdkModule>;
}

async function loadServerWebSocket() {
  if (typeof WebSocket !== "undefined") {
    return WebSocket;
  }

  return null;
}

export function clampTencentTtsSpeed(value: number) {
  if (!Number.isFinite(value)) {
    return DEFAULT_TENCENT_TTS_SPEED;
  }

  return Math.min(2, Math.max(0.5, value || DEFAULT_TENCENT_TTS_SPEED));
}

export function parseTencentSpeechSecretPayload(value: string | null | undefined): TencentSpeechSecretPayload {
  if (!value) {
    return { secretId: null, secretKey: null };
  }

  try {
    const parsed = JSON.parse(value) as Partial<TencentSpeechSecretPayload>;
    return {
      secretId: parsed.secretId?.trim() || null,
      secretKey: parsed.secretKey?.trim() || null,
    };
  } catch {
    return { secretId: null, secretKey: null };
  }
}

export function parseTencentSpeechExtraConfig(value: string | null | undefined): TencentSpeechExtraConfig {
  if (!value) {
    return {
      appId: null,
      region: DEFAULT_TENCENT_SPEECH_REGION,
      asrEngineModel: DEFAULT_TENCENT_ASR_ENGINE_MODEL,
      ttsVoiceType: DEFAULT_TENCENT_TTS_VOICE_TYPE,
      ttsSpeed: DEFAULT_TENCENT_TTS_SPEED,
      ttsSampleRate: DEFAULT_TENCENT_TTS_SAMPLE_RATE,
    };
  }

  try {
    const parsed = JSON.parse(value) as Partial<TencentSpeechExtraConfig>;
    return {
      appId: parsed.appId?.trim() || null,
      region: parsed.region?.trim() || DEFAULT_TENCENT_SPEECH_REGION,
      asrEngineModel: parsed.asrEngineModel?.trim() || DEFAULT_TENCENT_ASR_ENGINE_MODEL,
      ttsVoiceType: Number(parsed.ttsVoiceType) || DEFAULT_TENCENT_TTS_VOICE_TYPE,
      ttsSpeed: clampTencentTtsSpeed(Number(parsed.ttsSpeed) || DEFAULT_TENCENT_TTS_SPEED),
      ttsSampleRate: Number(parsed.ttsSampleRate) || DEFAULT_TENCENT_TTS_SAMPLE_RATE,
    };
  } catch {
    return {
      appId: null,
      region: DEFAULT_TENCENT_SPEECH_REGION,
      asrEngineModel: DEFAULT_TENCENT_ASR_ENGINE_MODEL,
      ttsVoiceType: DEFAULT_TENCENT_TTS_VOICE_TYPE,
      ttsSpeed: DEFAULT_TENCENT_TTS_SPEED,
      ttsSampleRate: DEFAULT_TENCENT_TTS_SAMPLE_RATE,
    };
  }
}

export function stringifyTencentSpeechExtraConfig(input: Partial<TencentSpeechExtraConfig>) {
  return JSON.stringify({
    appId: input.appId?.trim() || null,
    region: input.region?.trim() || DEFAULT_TENCENT_SPEECH_REGION,
    asrEngineModel: input.asrEngineModel?.trim() || DEFAULT_TENCENT_ASR_ENGINE_MODEL,
    ttsVoiceType: Number(input.ttsVoiceType) || DEFAULT_TENCENT_TTS_VOICE_TYPE,
    ttsSpeed: clampTencentTtsSpeed(Number(input.ttsSpeed) || DEFAULT_TENCENT_TTS_SPEED),
    ttsSampleRate: Number(input.ttsSampleRate) || DEFAULT_TENCENT_TTS_SAMPLE_RATE,
  } satisfies TencentSpeechExtraConfig);
}

export function buildTencentRealtimeAsrUrl(input: TencentRealtimeAsrInput) {
  const timestamp = input.timestamp ?? Math.floor(Date.now() / 1000);
  const expired = timestamp + (input.expiredInSeconds ?? 3600);
  const voiceId = input.voiceId ?? `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const nonce = input.nonce ?? Math.floor(Math.random() * 1_000_000_000);
  const params = new URLSearchParams();

  params.set("secretid", input.secretId);
  params.set("timestamp", String(timestamp));
  params.set("expired", String(expired));
  params.set("nonce", String(nonce));
  params.set("engine_model_type", input.engineModelType?.trim() || DEFAULT_TENCENT_ASR_ENGINE_MODEL);
  params.set("voice_id", voiceId);
  params.set("voice_format", "1");
  params.set("needvad", String(input.needVad ?? 1));
  params.set("filter_dirty", "0");
  params.set("filter_modal", "0");
  params.set("filter_punc", "0");
  params.set("convert_num_mode", "1");
  params.set("word_info", "0");

  const sorted = [...params.entries()].sort((left, right) => left[0].localeCompare(right[0]));
  const query = sorted.map(([key, value]) => `${key}=${value}`).join("&");
  const path = `/asr/v2/${input.appId}`;
  const signSource = `asr.cloud.tencent.com${path}?${query}`;
  const signature = crypto.createHmac("sha1", input.secretKey).update(signSource).digest("base64");

  return {
    url: `wss://asr.cloud.tencent.com${path}?${query}&signature=${encodeURIComponent(signature)}`,
    voiceId,
    timestamp,
    expired,
    nonce,
    signature,
  };
}

export async function testTencentRealtimeAsrHandshake(input: TencentRealtimeAsrInput) {
  const WebSocketImpl = await loadServerWebSocket();
  if (!WebSocketImpl) {
    return {
      ok: true,
      message: "已生成腾讯云实时识别签名参数；当前环境不支持服务端 WebSocket 实连，可在访谈页开始录音进一步验证。",
    };
  }

  const authorized = buildTencentRealtimeAsrUrl(input);

  return new Promise<{ ok: boolean; message: string }>((resolve) => {
    const socket = new WebSocketImpl(authorized.url);
    const timeout = setTimeout(() => {
      try {
        socket.close();
      } catch {}

      resolve({ ok: false, message: "腾讯云实时识别握手超时，请检查 APPID、SecretId、SecretKey 与网络。" });
    }, 8000);

    const finish = (value: { ok: boolean; message: string }) => {
      clearTimeout(timeout);
      resolve(value);
    };

    socket.addEventListener("open", () => {
      try {
        socket.close();
      } catch {}

      finish({ ok: true, message: "腾讯云实时识别 WebSocket 握手成功。" });
    });

    socket.addEventListener("message", (event) => {
      try {
        const payload = JSON.parse(String(event.data)) as { code?: number; message?: string };
        if (payload.code && payload.code !== 0) {
          try {
            socket.close();
          } catch {}

          finish({ ok: false, message: payload.message || `腾讯云实时识别返回错误：${payload.code}` });
        }
      } catch {}
    });

    socket.addEventListener("error", () => {
      finish({ ok: false, message: "腾讯云实时识别连接失败，请检查配置。" });
    });

    socket.addEventListener("close", () => {
      clearTimeout(timeout);
    });
  });
}

export function splitTencentTextIntoChunks(text: string, maxLength = 150) {
  if (text.length <= maxLength) {
    return [text];
  }

  const chunks: string[] = [];
  const sentences = text.match(/[^。！？!?\n]+[。！？!?\n]*/g) || [text];
  let current = "";

  for (const sentence of sentences) {
    if ((current + sentence).length <= maxLength) {
      current += sentence;
      continue;
    }

    if (current) {
      chunks.push(current.trim());
    }

    if (sentence.length > maxLength) {
      for (let index = 0; index < sentence.length; index += maxLength) {
        chunks.push(sentence.slice(index, index + maxLength).trim());
      }
      current = "";
      continue;
    }

    current = sentence;
  }

  if (current) {
    chunks.push(current.trim());
  }

  return chunks.filter(Boolean);
}

function extractAudioData(wavBuffer: Buffer) {
  if (wavBuffer.length < 44) {
    return wavBuffer;
  }

  if (wavBuffer.subarray(0, 4).toString("ascii") === "RIFF") {
    return wavBuffer.subarray(44);
  }

  return wavBuffer;
}

export function createTencentWavHeader(dataLength: number, sampleRate: number, bitsPerSample = 16, channels = 1) {
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * channels * bitsPerSample / 8;
  const blockAlign = channels * bitsPerSample / 8;

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataLength, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataLength, 40);

  return header;
}

export function mergeTencentWavBuffers(buffers: Buffer[], sampleRate: number) {
  const audioData = Buffer.concat(buffers.map(extractAudioData));
  const header = createTencentWavHeader(audioData.length, sampleRate || DEFAULT_TENCENT_TTS_SAMPLE_RATE);
  return Buffer.concat([header, audioData]);
}

function mapTtsSpeedToTencent(speed: number) {
  return Math.min(6, Math.max(-2, Math.round((clampTencentTtsSpeed(speed) - 1) * 4)));
}

async function synthesizeChunk(config: TencentTtsClientConfig, text: string) {
  const tencentcloud = await loadTencentSdk();
  const TtsClient = tencentcloud.tts.v20190823.Client;
  const client = new TtsClient({
    credential: {
      secretId: config.secretId,
      secretKey: config.secretKey,
    },
    region: config.region || DEFAULT_TENCENT_SPEECH_REGION,
    profile: {
      httpProfile: {
        endpoint: "tts.tencentcloudapi.com",
      },
    },
  });

  const response = await client.TextToVoice({
    Text: text,
    VoiceType: config.voiceType,
    Speed: mapTtsSpeedToTencent(config.speed),
    Volume: 5,
    SampleRate: config.sampleRate,
    Codec: "wav",
    SessionId: `tts_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
  });

  if (!response.Audio) {
    throw new Error("腾讯云语音合成未返回音频内容。");
  }

  return Buffer.from(response.Audio, "base64");
}

export async function synthesizeTencentSpeech(config: TencentTtsClientConfig, text: string) {
  const content = text.trim();
  if (!content) {
    throw new Error("缺少要播报的文本内容。");
  }

  const chunks = splitTencentTextIntoChunks(content);
  if (chunks.length === 1) {
    return synthesizeChunk(config, chunks[0]);
  }

  const buffers: Buffer[] = [];
  for (const chunk of chunks) {
    buffers.push(await synthesizeChunk(config, chunk));
  }

  return mergeTencentWavBuffers(buffers, config.sampleRate || DEFAULT_TENCENT_TTS_SAMPLE_RATE);
}

export async function recognizeTencentSentence(input: {
  secretId: string;
  secretKey: string;
  region: string;
  audioBase64: string;
  engineModelType?: string;
}) {
  const tencentcloud = await loadTencentSdk();
  const AsrClient = tencentcloud.asr.v20190614.Client;
  const client = new AsrClient({
    credential: {
      secretId: input.secretId,
      secretKey: input.secretKey,
    },
    region: input.region || DEFAULT_TENCENT_SPEECH_REGION,
    profile: {
      httpProfile: {
        endpoint: "asr.tencentcloudapi.com",
      },
    },
  });

  const response = await client.SentenceRecognition({
    EngSerViceType: input.engineModelType?.trim() || DEFAULT_TENCENT_ASR_ENGINE_MODEL,
    SourceType: 1,
    VoiceFormat: "wav",
    Data: input.audioBase64,
    DataLen: Buffer.from(input.audioBase64, "base64").byteLength,
  });

  return {
    text: response.Result?.trim() || "",
    requestId: response.RequestId,
  };
}
