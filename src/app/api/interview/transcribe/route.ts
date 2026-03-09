import { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { storeAudioFile } from "@/lib/storage";
import { transcribeAudio } from "@/lib/transcription";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const audio = formData.get("audio");
    const sessionToken = String(formData.get("sessionToken") ?? "");

    if (!(audio instanceof File)) {
      return jsonError("请先上传录音文件");
    }
    if (!sessionToken) {
      return jsonError("缺少会话标识");
    }

    const session = await prisma.interviewSession.findUnique({
      where: { publicToken: sessionToken },
    });

    if (!session) {
      return jsonError("会话不存在", 404);
    }

    const stored = await storeAudioFile(audio, sessionToken);
    const transcription = await transcribeAudio({
      buffer: stored.buffer,
      fileName: stored.fileName,
      mimeType: audio.type,
    });

    const asset = await prisma.audioAsset.create({
      data: {
        sessionId: session.id,
        filePath: stored.fileUrl,
        mimeType: audio.type || "audio/webm",
        sizeBytes: stored.sizeBytes,
        originalFileName: audio.name,
        transcriptText: transcription.transcript,
        provider: transcription.provider,
      },
    });

    return jsonOk({
      audioAssetId: asset.id,
      transcript: transcription.transcript,
      audioUrl: stored.fileUrl,
    });
  } catch {
    return jsonError("语音转写失败", 500);
  }
}
