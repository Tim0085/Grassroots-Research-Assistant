import { IntegrationProvider } from "@prisma/client";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
import { maskSecret } from "@/lib/utils";
import { testXfyunIatConnection, type XfyunIatConfig } from "@/lib/xfyun-iat";

const DEFAULT_DOUBAO_BASE_URL = "https://ark.cn-beijing.volces.com/api/v3";
const DEFAULT_XFYUN_WS_URL = "wss://iat-api.xfyun.cn/v2/iat";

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

type XfyunView = {
  provider: "XFYUN_ASR";
  isEnabled: boolean;
  source: ConfigSource;
  updatedAt: string | null;
  updatedByName: string | null;
  wsUrl: string | null;
  appId: string | null;
  maskedApiKey: string;
  maskedApiSecret: string;
};

export type IntegrationSettingsView = DoubaoView | XfyunView;

export type DoubaoRuntimeConfig = {
  provider: "DOUBAO";
  source: ConfigSource;
  isEnabled: boolean;
  baseUrl: string | null;
  modelOrEndpoint: string | null;
  apiKey: string | null;
};

export type XfyunRuntimeConfig = {
  provider: "XFYUN_ASR";
  source: ConfigSource;
  isEnabled: boolean;
  wsUrl: string | null;
  appId: string | null;
  apiKey: string | null;
  apiSecret: string | null;
};

export type RuntimeIntegrationConfig = DoubaoRuntimeConfig | XfyunRuntimeConfig;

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
      provider: "XFYUN_ASR";
      isEnabled: boolean;
      wsUrl?: string | null;
      appId?: string | null;
      apiKey?: string | null;
      apiSecret?: string | null;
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
      provider: "XFYUN_ASR";
      wsUrl?: string | null;
      appId?: string | null;
      apiKey?: string | null;
      apiSecret?: string | null;
    };

const text = {
  envSource: "（来自 .env）",
  notSet: "未设置",
  doubaoMissing: "请先填写豆包的 Base URL、模型/Endpoint 和 API Key。",
  doubaoHttpPrefix: "豆包连接失败，HTTP ",
  doubaoOk: "豆包最小 chat/completions 健康检查成功。",
  xfyunMissing: "请先填写讯飞 IAT 的 WebSocket URL、APPID、APIKey 和 APISecret。",
};

Object.assign(text, {
  envSource: "（来自 .env）",
  notSet: "未设置",
  doubaoMissing: "请先填写豆包的 Base URL、模型 / Endpoint 和 API Key。",
  doubaoHttpPrefix: "豆包连接失败，HTTP ",
  doubaoOk: "豆包对话测试成功。",
  doubaoTimeout: "豆包测试超时，请稍后重试。",
  doubaoReplyPrefix: "测试成功，模型回复：",
  doubaoEmptyReply: "测试成功，但模型没有返回可读内容。",
  xfyunMissing: "请先填写讯飞 IAT 的 WebSocket URL、APPID、API Key 和 API Secret。",
});

function parseXfyunSecretPayload(value: string | null | undefined) {
  if (!value) {
    return { apiKey: null, apiSecret: null };
  }

  try {
    const parsed = JSON.parse(value) as { apiKey?: string | null; apiSecret?: string | null };
    return { apiKey: parsed.apiKey ?? null, apiSecret: parsed.apiSecret ?? null };
  } catch {
    return { apiKey: value, apiSecret: null };
  }
}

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

function getXfyunEnvConfig(): XfyunRuntimeConfig {
  const wsUrl = process.env.XFYUN_IAT_WS_URL ?? process.env.XFYUN_ASR_API_URL ?? DEFAULT_XFYUN_WS_URL;
  const appId = process.env.XFYUN_IAT_APP_ID ?? process.env.XFYUN_APPID ?? null;
  const apiKey = process.env.XFYUN_IAT_API_KEY ?? process.env.XFYUN_ASR_API_KEY ?? null;
  const apiSecret = process.env.XFYUN_IAT_API_SECRET ?? process.env.XFYUN_API_SECRET ?? null;

  return {
    provider: "XFYUN_ASR",
    source: apiKey || apiSecret || appId ? "env" : "none",
    isEnabled: Boolean(wsUrl && appId && apiKey && apiSecret),
    wsUrl,
    appId,
    apiKey,
    apiSecret,
  };
}

export async function getRuntimeIntegrationConfig(provider: IntegrationProvider): Promise<RuntimeIntegrationConfig> {
  const dbConfig = await prisma.integrationConfig.findUnique({ where: { provider } });

  if (provider === IntegrationProvider.DOUBAO) {
    if (dbConfig?.isEnabled) {
      const apiKey = decryptSecret(dbConfig.encryptedSecret);
      if (apiKey && dbConfig.modelOrEndpoint) {
        return {
          provider: "DOUBAO",
          source: "database",
          isEnabled: true,
          baseUrl: dbConfig.baseUrl ?? DEFAULT_DOUBAO_BASE_URL,
          modelOrEndpoint: dbConfig.modelOrEndpoint,
          apiKey,
        };
      }
    }

    return getDoubaoEnvConfig();
  }

  if (dbConfig?.isEnabled) {
    const decrypted = decryptSecret(dbConfig.encryptedSecret);
    const payload = parseXfyunSecretPayload(decrypted);
    if (payload.apiKey && payload.apiSecret && dbConfig.modelOrEndpoint) {
      return {
        provider: "XFYUN_ASR",
        source: "database",
        isEnabled: true,
        wsUrl: dbConfig.baseUrl ?? DEFAULT_XFYUN_WS_URL,
        appId: dbConfig.modelOrEndpoint,
        apiKey: payload.apiKey,
        apiSecret: payload.apiSecret,
      };
    }
  }

  return getXfyunEnvConfig();
}

export async function listIntegrationSettings(): Promise<IntegrationSettingsView[]> {
  const rows = await prisma.integrationConfig.findMany({ include: { updatedBy: true }, orderBy: { provider: "asc" } });
  const rowMap = new Map(rows.map((row) => [row.provider, row]));

  const doubaoRow = rowMap.get(IntegrationProvider.DOUBAO);
  const doubaoRuntime = doubaoRow ? null : getDoubaoEnvConfig();
  const doubaoSecret = decryptSecret(doubaoRow?.encryptedSecret);

  const xfyunRow = rowMap.get(IntegrationProvider.XFYUN_ASR);
  const xfyunRuntime = xfyunRow ? null : getXfyunEnvConfig();
  const xfyunSecrets = parseXfyunSecretPayload(decryptSecret(xfyunRow?.encryptedSecret));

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
      provider: "XFYUN_ASR",
      isEnabled: xfyunRow?.isEnabled ?? xfyunRuntime?.isEnabled ?? false,
      source: xfyunRow ? "database" : xfyunRuntime?.source ?? "none",
      updatedAt: xfyunRow?.updatedAt.toISOString() ?? null,
      updatedByName: xfyunRow?.updatedBy?.name ?? null,
      wsUrl: xfyunRow?.baseUrl ?? xfyunRuntime?.wsUrl ?? DEFAULT_XFYUN_WS_URL,
      appId: xfyunRow?.modelOrEndpoint ?? xfyunRuntime?.appId ?? null,
      maskedApiKey: xfyunRow
        ? maskSecret(xfyunSecrets.apiKey)
        : xfyunRuntime?.apiKey
          ? `${maskSecret(xfyunRuntime.apiKey)}${text.envSource}`
          : text.notSet,
      maskedApiSecret: xfyunRow
        ? maskSecret(xfyunSecrets.apiSecret)
        : xfyunRuntime?.apiSecret
          ? `${maskSecret(xfyunRuntime.apiSecret)}${text.envSource}`
          : text.notSet,
    },
  ];
}

export async function saveIntegrationConfig(input: SaveIntegrationInput) {
  const existing = await prisma.integrationConfig.findUnique({ where: { provider: input.provider as IntegrationProvider } });

  if (input.provider === "DOUBAO") {
    const encryptedSecret = input.apiKey?.trim() ? encryptSecret(input.apiKey.trim()) : existing?.encryptedSecret ?? null;

    return prisma.integrationConfig.upsert({
      where: { provider: IntegrationProvider.DOUBAO },
      create: {
        provider: IntegrationProvider.DOUBAO,
        baseUrl: input.baseUrl?.trim() || DEFAULT_DOUBAO_BASE_URL,
        modelOrEndpoint: input.modelOrEndpoint?.trim() || null,
        encryptedSecret,
        isEnabled: input.isEnabled,
        updatedById: input.updatedById,
      },
      update: {
        baseUrl: input.baseUrl?.trim() || DEFAULT_DOUBAO_BASE_URL,
        modelOrEndpoint: input.modelOrEndpoint?.trim() || null,
        encryptedSecret,
        isEnabled: input.isEnabled,
        updatedById: input.updatedById,
      },
    });
  }

  const currentSecrets = parseXfyunSecretPayload(decryptSecret(existing?.encryptedSecret));
  const mergedSecrets = {
    apiKey: input.apiKey?.trim() || currentSecrets.apiKey || null,
    apiSecret: input.apiSecret?.trim() || currentSecrets.apiSecret || null,
  };
  const encryptedSecret = mergedSecrets.apiKey || mergedSecrets.apiSecret ? encryptSecret(JSON.stringify(mergedSecrets)) : null;

  return prisma.integrationConfig.upsert({
    where: { provider: IntegrationProvider.XFYUN_ASR },
    create: {
      provider: IntegrationProvider.XFYUN_ASR,
      baseUrl: input.wsUrl?.trim() || DEFAULT_XFYUN_WS_URL,
      modelOrEndpoint: input.appId?.trim() || null,
      encryptedSecret,
      isEnabled: input.isEnabled,
      updatedById: input.updatedById,
    },
    update: {
      baseUrl: input.wsUrl?.trim() || DEFAULT_XFYUN_WS_URL,
      modelOrEndpoint: input.appId?.trim() || null,
      encryptedSecret,
      isEnabled: input.isEnabled,
      updatedById: input.updatedById,
    },
  });
}

export async function testIntegrationConnection(input: TestIntegrationInput) {
  if (input.provider === "DOUBAO") {
    const existing = await getRuntimeIntegrationConfig(IntegrationProvider.DOUBAO);
    const baseUrl = input.baseUrl?.trim() || (existing.provider === "DOUBAO" ? existing.baseUrl : null) || DEFAULT_DOUBAO_BASE_URL;
    const modelOrEndpoint = input.modelOrEndpoint?.trim() || (existing.provider === "DOUBAO" ? existing.modelOrEndpoint : null);
    const apiKey = input.apiKey?.trim() || (existing.provider === "DOUBAO" ? existing.apiKey : null);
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
        } catch {
          detail = responseText.trim();
        }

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
        return { ok: true, message: (text as Record<string, string>).doubaoEmptyReply };
      }

      return { ok: true, message: `${(text as Record<string, string>).doubaoReplyPrefix}\n${reply.slice(0, 500)}` };
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") {
        return { ok: false, message: (text as Record<string, string>).doubaoTimeout };
      }

      return { ok: false, message: error instanceof Error ? error.message : (text as Record<string, string>).doubaoTimeout };
    }
  }

  const existing = await getRuntimeIntegrationConfig(IntegrationProvider.XFYUN_ASR);
  const config: XfyunIatConfig = {
    wsUrl: input.wsUrl?.trim() || (existing.provider === "XFYUN_ASR" ? existing.wsUrl : null) || DEFAULT_XFYUN_WS_URL,
    appId: input.appId?.trim() || (existing.provider === "XFYUN_ASR" ? existing.appId : null) || "",
    apiKey: input.apiKey?.trim() || (existing.provider === "XFYUN_ASR" ? existing.apiKey : null) || "",
    apiSecret: input.apiSecret?.trim() || (existing.provider === "XFYUN_ASR" ? existing.apiSecret : null) || "",
  };

  if (!config.wsUrl || !config.appId || !config.apiKey || !config.apiSecret) {
    return { ok: false, message: text.xfyunMissing };
  }

  return testXfyunIatConnection(config);
}
