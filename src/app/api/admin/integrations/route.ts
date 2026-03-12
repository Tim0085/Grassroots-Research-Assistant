import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { listIntegrationSettings, saveIntegrationConfig } from "@/lib/integrations";
import { integrationConfigSchema } from "@/lib/validators";

export async function GET() {
  await requireAdmin();
  const integrations = await listIntegrationSettings();
  return jsonOk({ integrations });
}

export async function PUT(request: NextRequest) {
  try {
    const currentUser = await requireAdmin();
    const body = await request.json();
    const parsed = integrationConfigSchema.safeParse(body);

    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "参数有误");
    }

    if (parsed.data.provider === "DOUBAO") {
      await saveIntegrationConfig({
        provider: "DOUBAO",
        isEnabled: parsed.data.isEnabled,
        baseUrl: parsed.data.baseUrl,
        modelOrEndpoint: parsed.data.modelOrEndpoint,
        apiKey: parsed.data.apiKey,
        updatedById: currentUser.id,
      });
    } else {
      await saveIntegrationConfig({
        provider: "TENCENT_SPEECH",
        isEnabled: parsed.data.isEnabled,
        appId: parsed.data.appId,
        secretId: parsed.data.secretId,
        secretKey: parsed.data.secretKey,
        region: parsed.data.region,
        asrEngineModel: parsed.data.asrEngineModel,
        ttsVoiceType: parsed.data.ttsVoiceType ?? null,
        ttsSpeed: parsed.data.ttsSpeed ?? null,
        ttsSampleRate: parsed.data.ttsSampleRate ?? null,
        updatedById: currentUser.id,
      });
    }

    const integrations = await listIntegrationSettings();
    return jsonOk({ integrations });
  } catch {
    return jsonError("保存配置失败", 500);
  }
}
