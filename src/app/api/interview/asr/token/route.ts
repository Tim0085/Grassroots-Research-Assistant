import { IntegrationProvider, SessionStatus } from "@prisma/client";
import { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/http";
import { getRuntimeIntegrationConfig } from "@/lib/integrations";
import { prisma } from "@/lib/prisma";
import { buildTencentRealtimeAsrUrl } from "@/lib/tencent-speech";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const sessionToken = request.nextUrl.searchParams.get("sessionToken")?.trim();
    if (!sessionToken) {
      return jsonError("缺少会话标识");
    }

    const session = await prisma.interviewSession.findUnique({
      where: { publicToken: sessionToken },
      select: { id: true, status: true },
    });

    if (!session) {
      return jsonError("会话不存在", 404);
    }
    if (session.status !== SessionStatus.ACTIVE) {
      return jsonError("当前会话已结束，无法继续录音", 400);
    }

    const config = await getRuntimeIntegrationConfig(IntegrationProvider.TENCENT_SPEECH);
    if (
      config.provider !== "TENCENT_SPEECH" ||
      !config.isEnabled ||
      !config.appId ||
      !config.secretId ||
      !config.secretKey
    ) {
      return jsonError("腾讯云实时语音识别尚未配置完成", 400);
    }

    const authorized = buildTencentRealtimeAsrUrl({
      appId: config.appId,
      secretId: config.secretId,
      secretKey: config.secretKey,
      engineModelType: config.asrEngineModel,
      needVad: 1,
    });

    return jsonOk({
      url: authorized.url,
      voiceId: authorized.voiceId,
      sampleRate: 16000,
    });
  } catch {
    return jsonError("无法生成实时识别凭证", 500);
  }
}
