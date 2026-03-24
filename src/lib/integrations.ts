import { IntegrationProvider } from "@prisma/client";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
import { maskSecret } from "@/lib/utils";
import {
  DEFAULT_TENCENT_ASR_ENGINE_MODEL,
  DEFAULT_TENCENT_SPEECH_REGION,
  DEFAULT_TENCENT_TTS_SAMPLE_RATE,
  DEFAULT_TENCENT_TTS_SPEED,
  DEFAULT_TENCENT_TTS_TEST_TEXT,
  DEFAULT_TENCENT_TTS_VOICE_TYPE,
  parseTencentSpeechExtraConfig,
  parseTencentSpeechSecretPayload,
  stringifyTencentSpeechExtraConfig,
  synthesizeTencentSpeech,
  testTencentRealtimeAsrHandshake,
  type TencentSpeechRuntimeConfig,
} from "@/lib/tencent-speech";

const DEFAULT_DOUBAO_BASE_URL = "https://ark.cn-beijing.volces.com/api/v3";
const RUNTIME_CONFIG_CACHE_TTL_MS = 30_000;

const runtimeIntegrationConfigCache = new Map<
  IntegrationProvider,
  {
    expiresAt: number;
    value: RuntimeIntegrationConfig;
  }
>();

type ConfigSource = "database" | "env" | "none";

type DoubaoView = {
  provider: "DOUBAO";
  isEnabled: boolean;
  source: ConfigSource;
  updatedAt: string | null;
  updatedByName: string | null;
  baseUrl: string | null;
  modelOrEndpoint: string | null;
  maskedApiKey: string;
};

type TencentSpeechView = {
  provider: "TENCENT_SPEECH";
  isEnabled: boolean;
  source: ConfigSource;
  updatedAt: string | null;
  updatedByName: string | null;
  appId: string | null;
  region: string;
  asrEngineModel: string;
  ttsVoiceType: number;
  ttsSpeed: number;
  ttsSampleRate: number;
  maskedSecretId: string;
  maskedSecretKey: string;
};

export type IntegrationSettingsView = DoubaoView | TencentSpeechView;

export type DoubaoRuntimeConfig = {
  provider: "DOUBAO";
  source: ConfigSource;
  isEnabled: boolean;
  baseUrl: string | null;
  modelOrEndpoint: string | null;
  apiKey: string | null;
};

export type RuntimeIntegrationConfig = DoubaoRuntimeConfig | TencentSpeechRuntimeConfig;

export function invalidateRuntimeIntegrationConfigCache(provider?: IntegrationProvider) {
  if (!provider) {
    runtimeIntegrationConfigCache.clear();
    return;
  }

  runtimeIntegrationConfigCache.delete(provider);
}

type SaveIntegrationInput =
  | {
      provider: "DOUBAO";
      isEnabled: boolean;
      baseUrl?: string | null;
      modelOrEndpoint?: string | null;
      apiKey?: string | null;
      updatedById: string;
    }
  | {
      provider: "TENCENT_SPEECH";
      isEnabled: boolean;
      appId?: string | null;
      secretId?: string | null;
      secretKey?: string | null;
      region?: string | null;
      asrEngineModel?: string | null;
      ttsVoiceType?: number | null;
      ttsSpeed?: number | null;
      ttsSampleRate?: number | null;
      updatedById: string;
    };

type TestIntegrationInput =
  | {
      provider: "DOUBAO";
      baseUrl?: string | null;
      modelOrEndpoint?: string | null;
      apiKey?: string | null;
      prompt?: string | null;
    }
  | {
      provider: "TENCENT_SPEECH";
      appId?: string | null;
      secretId?: string | null;
      secretKey?: string | null;
      region?: string | null;
      asrEngineModel?: string | null;
      ttsVoiceType?: number | null;
      ttsSpeed?: number | null;
      ttsSampleRate?: number | null;
      testMode?: "asr" | "tts" | null;
      text?: string | null;
    };

const text = {
  envSource: "（来自 .env）",
  notSet: "未设置",
  doubaoMissing: "请先填写豆包的 Base URL、模型 / Endpoint 和 API Key。",
  doubaoHttpPrefix: "豆包连接失败，HTTP ",
  doubaoTimeout: "豆包测试超时，请稍后重试。",
  doubaoReplyPrefix: "测试成功，模型回复：",
  doubaoEmptyReply: "测试成功，但模型没有返回可读内容。",
  tencentAsrMissing: "请先填写腾讯云实时识别所需的 APPID、SecretId 和 SecretKey。",
  tencentTtsMissing: "请先填写腾讯云语音播报所需的 SecretId 和 SecretKey。",
};

function getDoubaoEnvConfig(): DoubaoRuntimeConfig {
  const baseUrl = process.env.DOUBAO_BASE_URL ?? DEFAULT_DOUBAO_BASE_URL;
  const modelOrEndpoint = process.env.DOUBAO_MODEL ?? null;
  const apiKey = process.env.DOUBAO_API_KEY ?? null;

  return {
    provider: "DOUBAO",
    source: apiKey || modelOrEndpoint ? "env" : "none",
    isEnabled: Boolean(apiKey && modelOrEndpoint),
    baseUrl,
    modelOrEndpoint,
    apiKey,
  };
}

function getTencentSpeechEnvConfig(): TencentSpeechRuntimeConfig {
  const appId = process.env.TENCENT_SPEECH_APP_ID?.trim() || null;
  const secretId = process.env.TENCENT_SPEECH_SECRET_ID?.trim() || null;
  const secretKey = process.env.TENCENT_SPEECH_SECRET_KEY?.trim() || null;
  const region = process.env.TENCENT_SPEECH_REGION?.trim() || DEFAULT_TENCENT_SPEECH_REGION;
  const asrEngineModel = process.env.TENCENT_SPEECH_ASR_ENGINE_MODEL?.trim() || DEFAULT_TENCENT_ASR_ENGINE_MODEL;
  const ttsVoiceType = Number(process.env.TENCENT_SPEECH_TTS_VOICE_TYPE) || DEFAULT_TENCENT_TTS_VOICE_TYPE;
  const ttsSpeed = Number(process.env.TENCENT_SPEECH_TTS_SPEED) || DEFAULT_TENCENT_TTS_SPEED;
  const ttsSampleRate = Number(process.env.TENCENT_SPEECH_TTS_SAMPLE_RATE) || DEFAULT_TENCENT_TTS_SAMPLE_RATE;

  return {
    provider: "TENCENT_SPEECH",
    source: appId || secretId || secretKey ? "env" : "none",
    isEnabled: Boolean(appId && secretId && secretKey),
    appId,
    secretId,
    secretKey,
    region,
    asrEngineModel,
    ttsVoiceType,
    ttsSpeed,
    ttsSampleRate,
  };
}

function getStoredDoubaoConfig(dbConfig: {
  baseUrl: string | null;
  modelOrEndpoint: string | null;
  encryptedSecret: string | null;
  isEnabled: boolean;
} | null): DoubaoRuntimeConfig | null {
  if (!dbConfig) {
    return null;
  }

  const apiKey = decryptSecret(dbConfig.encryptedSecret);
  if (!apiKey || !dbConfig.modelOrEndpoint) {
    return null;
  }

  return {
    provider: "DOUBAO",
    source: "database",
    isEnabled: dbConfig.isEnabled,
    baseUrl: dbConfig.baseUrl ?? DEFAULT_DOUBAO_BASE_URL,
    modelOrEndpoint: dbConfig.modelOrEndpoint,
    apiKey,
  };
}

function getStoredTencentSpeechConfig(dbConfig: {
  encryptedSecret: string | null;
  extraJson: string | null;
  isEnabled: boolean;
} | null): TencentSpeechRuntimeConfig | null {
  if (!dbConfig) {
    return null;
  }

  const secrets = parseTencentSpeechSecretPayload(decryptSecret(dbConfig.encryptedSecret));
  const extra = parseTencentSpeechExtraConfig(dbConfig.extraJson);

  if (!secrets.secretId || !secrets.secretKey || !extra.appId) {
    return null;
  }

  return {
    provider: "TENCENT_SPEECH",
    source: "database",
    isEnabled: dbConfig.isEnabled,
    appId: extra.appId,
    secretId: secrets.secretId,
    secretKey: secrets.secretKey,
    region: extra.region,
    asrEngineModel: extra.asrEngineModel,
    ttsVoiceType: extra.ttsVoiceType,
    ttsSpeed: extra.ttsSpeed,
    ttsSampleRate: extra.ttsSampleRate,
  };
}

async function loadRuntimeIntegrationConfig(provider: IntegrationProvider): Promise<RuntimeIntegrationConfig> {
  const dbConfig = await prisma.integrationConfig.findUnique({ where: { provider } });

  if (provider === IntegrationProvider.DOUBAO) {
    const storedConfig = getStoredDoubaoConfig(dbConfig);
    if (dbConfig?.isEnabled && storedConfig) {
      return storedConfig;
    }

    return getDoubaoEnvConfig();
  }

  const storedConfig = getStoredTencentSpeechConfig(dbConfig);
  if (dbConfig?.isEnabled && storedConfig) {
    return storedConfig;
  }

  return getTencentSpeechEnvConfig();
}

export async function getRuntimeIntegrationConfig(provider: IntegrationProvider): Promise<RuntimeIntegrationConfig> {
  const cached = runtimeIntegrationConfigCache.get(provider);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const value = await loadRuntimeIntegrationConfig(provider);
  runtimeIntegrationConfigCache.set(provider, {
    value,
    expiresAt: Date.now() + RUNTIME_CONFIG_CACHE_TTL_MS,
  });

  return value;
}

export async function listIntegrationSettings(): Promise<IntegrationSettingsView[]> {
  const rows = await prisma.integrationConfig.findMany({ include: { updatedBy: true }, orderBy: { provider: "asc" } });
  const rowMap = new Map(rows.map((row) => [row.provider, row]));

  const doubaoRow = rowMap.get(IntegrationProvider.DOUBAO);
  const doubaoRuntime = doubaoRow ? null : getDoubaoEnvConfig();
  const doubaoSecret = decryptSecret(doubaoRow?.encryptedSecret);

  const tencentRow = rowMap.get(IntegrationProvider.TENCENT_SPEECH);
  const tencentRuntime = tencentRow ? null : getTencentSpeechEnvConfig();
  const tencentSecrets = parseTencentSpeechSecretPayload(decryptSecret(tencentRow?.encryptedSecret));
  const tencentExtra = parseTencentSpeechExtraConfig(tencentRow?.extraJson);

  return [
    {
      provider: "DOUBAO",
      isEnabled: doubaoRow?.isEnabled ?? doubaoRuntime?.isEnabled ?? false,
      source: doubaoRow ? "database" : doubaoRuntime?.source ?? "none",
      updatedAt: doubaoRow?.updatedAt.toISOString() ?? null,
      updatedByName: doubaoRow?.updatedBy?.name ?? null,
      baseUrl: doubaoRow?.baseUrl ?? doubaoRuntime?.baseUrl ?? DEFAULT_DOUBAO_BASE_URL,
      modelOrEndpoint: doubaoRow?.modelOrEndpoint ?? doubaoRuntime?.modelOrEndpoint ?? null,
      maskedApiKey: doubaoRow
        ? maskSecret(doubaoSecret)
        : doubaoRuntime?.apiKey
          ? `${maskSecret(doubaoRuntime.apiKey)}${text.envSource}`
          : text.notSet,
    },
    {
      provider: "TENCENT_SPEECH",
      isEnabled: tencentRow?.isEnabled ?? tencentRuntime?.isEnabled ?? false,
      source: tencentRow ? "database" : tencentRuntime?.source ?? "none",
      updatedAt: tencentRow?.updatedAt.toISOString() ?? null,
      updatedByName: tencentRow?.updatedBy?.name ?? null,
      appId: tencentRow ? tencentExtra.appId : tencentRuntime?.appId ?? null,
      region: tencentRow ? tencentExtra.region : tencentRuntime?.region ?? DEFAULT_TENCENT_SPEECH_REGION,
      asrEngineModel: tencentRow ? tencentExtra.asrEngineModel : tencentRuntime?.asrEngineModel ?? DEFAULT_TENCENT_ASR_ENGINE_MODEL,
      ttsVoiceType: tencentRow ? tencentExtra.ttsVoiceType : tencentRuntime?.ttsVoiceType ?? DEFAULT_TENCENT_TTS_VOICE_TYPE,
      ttsSpeed: tencentRow ? tencentExtra.ttsSpeed : tencentRuntime?.ttsSpeed ?? DEFAULT_TENCENT_TTS_SPEED,
      ttsSampleRate: tencentRow ? tencentExtra.ttsSampleRate : tencentRuntime?.ttsSampleRate ?? DEFAULT_TENCENT_TTS_SAMPLE_RATE,
      maskedSecretId: tencentRow
        ? maskSecret(tencentSecrets.secretId)
        : tencentRuntime?.secretId
          ? `${maskSecret(tencentRuntime.secretId)}${text.envSource}`
          : text.notSet,
      maskedSecretKey: tencentRow
        ? maskSecret(tencentSecrets.secretKey)
        : tencentRuntime?.secretKey
          ? `${maskSecret(tencentRuntime.secretKey)}${text.envSource}`
          : text.notSet,
    },
  ];
}

export async function saveIntegrationConfig(input: SaveIntegrationInput) {
  const existing = await prisma.integrationConfig.findUnique({ where: { provider: input.provider as IntegrationProvider } });

  if (input.provider === "DOUBAO") {
    const encryptedSecret = input.apiKey?.trim() ? encryptSecret(input.apiKey.trim()) : existing?.encryptedSecret ?? null;

    const result = await prisma.integrationConfig.upsert({
      where: { provider: IntegrationProvider.DOUBAO },
      create: {
        provider: IntegrationProvider.DOUBAO,
        baseUrl: input.baseUrl?.trim() || DEFAULT_DOUBAO_BASE_URL,
        modelOrEndpoint: input.modelOrEndpoint?.trim() || null,
        encryptedSecret,
        extraJson: null,
        isEnabled: input.isEnabled,
        updatedById: input.updatedById,
      },
      update: {
        baseUrl: input.baseUrl?.trim() || DEFAULT_DOUBAO_BASE_URL,
        modelOrEndpoint: input.modelOrEndpoint?.trim() || null,
        encryptedSecret,
        extraJson: null,
        isEnabled: input.isEnabled,
        updatedById: input.updatedById,
      },
    });

    invalidateRuntimeIntegrationConfigCache(IntegrationProvider.DOUBAO);
    return result;
  }

  const currentSecrets = parseTencentSpeechSecretPayload(decryptSecret(existing?.encryptedSecret));
  const mergedSecrets = {
    secretId: input.secretId?.trim() || currentSecrets.secretId || null,
    secretKey: input.secretKey?.trim() || currentSecrets.secretKey || null,
  };
  const encryptedSecret = mergedSecrets.secretId || mergedSecrets.secretKey
    ? encryptSecret(JSON.stringify(mergedSecrets))
    : null;

  const currentExtra = parseTencentSpeechExtraConfig(existing?.extraJson);
  const extraJson = stringifyTencentSpeechExtraConfig({
    appId: input.appId?.trim() || currentExtra.appId,
    region: input.region?.trim() || currentExtra.region,
    asrEngineModel: input.asrEngineModel?.trim() || currentExtra.asrEngineModel,
    ttsVoiceType: input.ttsVoiceType ?? currentExtra.ttsVoiceType,
    ttsSpeed: input.ttsSpeed ?? currentExtra.ttsSpeed,
    ttsSampleRate: input.ttsSampleRate ?? currentExtra.ttsSampleRate,
  });

  const result = await prisma.integrationConfig.upsert({
    where: { provider: IntegrationProvider.TENCENT_SPEECH },
    create: {
      provider: IntegrationProvider.TENCENT_SPEECH,
      baseUrl: null,
      modelOrEndpoint: null,
      encryptedSecret,
      extraJson,
      isEnabled: input.isEnabled,
      updatedById: input.updatedById,
    },
    update: {
      baseUrl: null,
      modelOrEndpoint: null,
      encryptedSecret,
      extraJson,
      isEnabled: input.isEnabled,
      updatedById: input.updatedById,
    },
  });

  invalidateRuntimeIntegrationConfigCache(IntegrationProvider.TENCENT_SPEECH);
  return result;
}

export async function testIntegrationConnection(input: TestIntegrationInput) {
  if (input.provider === "DOUBAO") {
    const existingRow = await prisma.integrationConfig.findUnique({ where: { provider: IntegrationProvider.DOUBAO } });
    const storedConfig = getStoredDoubaoConfig(existingRow);
    const envConfig = storedConfig ? null : getDoubaoEnvConfig();
    const baseUrl = input.baseUrl?.trim() || storedConfig?.baseUrl || envConfig?.baseUrl || DEFAULT_DOUBAO_BASE_URL;
    const modelOrEndpoint = input.modelOrEndpoint?.trim() || storedConfig?.modelOrEndpoint || envConfig?.modelOrEndpoint;
    const apiKey = input.apiKey?.trim() || storedConfig?.apiKey || envConfig?.apiKey;
    const prompt = input.prompt?.trim() || "你是谁？";

    if (!baseUrl || !modelOrEndpoint || !apiKey) {
      return { ok: false, message: text.doubaoMissing };
    }

    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: modelOrEndpoint,
          max_tokens: 120,
          temperature: 0.2,
          messages: [{ role: "user", content: prompt }],
        }),
        signal: AbortSignal.timeout(12000),
      });

      if (!response.ok) {
        const responseText = await response.text();
        let detail = responseText.trim();

        try {
          const parsed = JSON.parse(responseText) as { error?: { message?: string } };
          detail = parsed.error?.message?.trim() || detail;
        } catch {}

        return { ok: false, message: `${text.doubaoHttpPrefix}${response.status}${detail ? `：${detail}` : ""}` };
      }

      const data = (await response.json()) as {
        choices?: Array<{
          message?: {
            content?: string;
          };
        }>;
      };

      const reply = data.choices?.[0]?.message?.content?.trim();
      if (!reply) {
        return { ok: true, message: text.doubaoEmptyReply };
      }

      return { ok: true, message: `${text.doubaoReplyPrefix}\n${reply.slice(0, 500)}` };
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") {
        return { ok: false, message: text.doubaoTimeout };
      }

      return { ok: false, message: error instanceof Error ? error.message : text.doubaoTimeout };
    }
  }

  const existingRow = await prisma.integrationConfig.findUnique({ where: { provider: IntegrationProvider.TENCENT_SPEECH } });
  const storedConfig = getStoredTencentSpeechConfig(existingRow);
  const envConfig = storedConfig ? null : getTencentSpeechEnvConfig();
  const config = {
    provider: "TENCENT_SPEECH" as const,
    source: storedConfig?.source ?? envConfig?.source ?? "none",
    isEnabled: true,
    appId: input.appId?.trim() || storedConfig?.appId || envConfig?.appId || null,
    secretId: input.secretId?.trim() || storedConfig?.secretId || envConfig?.secretId || null,
    secretKey: input.secretKey?.trim() || storedConfig?.secretKey || envConfig?.secretKey || null,
    region: input.region?.trim() || storedConfig?.region || envConfig?.region || DEFAULT_TENCENT_SPEECH_REGION,
    asrEngineModel: input.asrEngineModel?.trim() || storedConfig?.asrEngineModel || envConfig?.asrEngineModel || DEFAULT_TENCENT_ASR_ENGINE_MODEL,
    ttsVoiceType: Number(input.ttsVoiceType) || storedConfig?.ttsVoiceType || envConfig?.ttsVoiceType || DEFAULT_TENCENT_TTS_VOICE_TYPE,
    ttsSpeed: Number(input.ttsSpeed) || storedConfig?.ttsSpeed || envConfig?.ttsSpeed || DEFAULT_TENCENT_TTS_SPEED,
    ttsSampleRate: Number(input.ttsSampleRate) || storedConfig?.ttsSampleRate || envConfig?.ttsSampleRate || DEFAULT_TENCENT_TTS_SAMPLE_RATE,
  };

  if ((input.testMode ?? "asr") === "tts") {
    if (!config.secretId || !config.secretKey) {
      return { ok: false, message: text.tencentTtsMissing };
    }

    const audioBuffer = await synthesizeTencentSpeech({
      secretId: config.secretId,
      secretKey: config.secretKey,
      region: config.region,
      voiceType: config.ttsVoiceType,
      speed: config.ttsSpeed,
      sampleRate: config.ttsSampleRate,
    }, input.text?.trim() || DEFAULT_TENCENT_TTS_TEST_TEXT);

    return {
      ok: true,
      message: "腾讯云语音播报试听成功。",
      audioBase64: audioBuffer.toString("base64"),
      mimeType: "audio/wav",
    };
  }

  if (!config.appId || !config.secretId || !config.secretKey) {
    return { ok: false, message: text.tencentAsrMissing };
  }

  return testTencentRealtimeAsrHandshake({
    appId: config.appId,
    secretId: config.secretId,
    secretKey: config.secretKey,
    engineModelType: config.asrEngineModel,
  });
}
