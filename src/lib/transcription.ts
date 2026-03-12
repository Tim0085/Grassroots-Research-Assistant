import { IntegrationProvider } from "@prisma/client";
import { getRuntimeIntegrationConfig } from "@/lib/integrations";
import { recognizeTencentSentence } from "@/lib/tencent-speech";

type TranscriptionResult = {
  transcript: string;
  provider: string;
};

export async function transcribeAudio(options: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
}): Promise<TranscriptionResult> {
  const config = await getRuntimeIntegrationConfig(IntegrationProvider.TENCENT_SPEECH);

  if (
    config.provider !== "TENCENT_SPEECH" ||
    !config.isEnabled ||
    !config.secretId ||
    !config.secretKey
  ) {
    throw new Error("腾讯云语音未配置完成，无法进行音频转写。");
  }

  const result = await recognizeTencentSentence({
    secretId: config.secretId,
    secretKey: config.secretKey,
    region: config.region,
    audioBase64: options.buffer.toString("base64"),
    engineModelType: config.asrEngineModel,
  });

  return {
    transcript: result.text || "",
    provider: config.source === "database" ? "tencent-sentence-db" : "tencent-sentence-env",
  };
}
