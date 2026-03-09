import { IntegrationProvider } from "@prisma/client";
import { getRuntimeIntegrationConfig } from "@/lib/integrations";
import { normalizeAudioToPcm, transcribeWithXfyunIat } from "@/lib/xfyun-iat";

type TranscriptionResult = {
  transcript: string;
  provider: string;
};

function buildMockTranscript(fileName: string) {
  return `已收到录音文件 ${fileName}，当前未启用讯飞 IAT，因此返回本地演示用占位转写。`;
}

export async function transcribeAudio(options: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
}): Promise<TranscriptionResult> {
  const config = await getRuntimeIntegrationConfig(IntegrationProvider.XFYUN_ASR);

  if (
    config.provider !== "XFYUN_ASR" ||
    !config.isEnabled ||
    !config.wsUrl ||
    !config.appId ||
    !config.apiKey ||
    !config.apiSecret
  ) {
    return {
      transcript: buildMockTranscript(options.fileName),
      provider: "mock-xfyun",
    };
  }

  try {
    const pcmBuffer = normalizeAudioToPcm(options.buffer, options.mimeType);
    const transcript = await transcribeWithXfyunIat(
      {
        wsUrl: config.wsUrl,
        appId: config.appId,
        apiKey: config.apiKey,
        apiSecret: config.apiSecret,
      },
      pcmBuffer,
    );

    return {
      transcript: transcript || "讯飞 IAT 未返回可识别文本。",
      provider: config.source === "database" ? "xfyun-iat-db" : "xfyun-iat-env",
    };
  } catch {
    return {
      transcript: buildMockTranscript(options.fileName),
      provider: "mock-xfyun-fallback",
    };
  }
}