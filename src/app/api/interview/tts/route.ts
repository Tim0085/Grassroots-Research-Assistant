import { IntegrationProvider } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { getRuntimeIntegrationConfig } from "@/lib/integrations";
import { synthesizeTencentSpeech } from "@/lib/tencent-speech";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as { text?: string } | null;
    const text = body?.text?.trim() || "";

    if (!text) {
      return jsonError("缺少要播报的文本");
    }
    if (text.length > 2000) {
      return jsonError("播报文本过长，请缩短后再试");
    }

    const config = await getRuntimeIntegrationConfig(IntegrationProvider.TENCENT_SPEECH);
    if (
      config.provider !== "TENCENT_SPEECH" ||
      !config.isEnabled ||
      !config.secretId ||
      !config.secretKey
    ) {
      return jsonError("腾讯云语音播报尚未配置完成", 400);
    }

    const audioBuffer = await synthesizeTencentSpeech(
      {
        secretId: config.secretId,
        secretKey: config.secretKey,
        region: config.region,
        voiceType: config.ttsVoiceType,
        speed: config.ttsSpeed,
        sampleRate: config.ttsSampleRate,
      },
      text,
    );

    return new NextResponse(audioBuffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/wav",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "语音播报失败", 500);
  }
}
