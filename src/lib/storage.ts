import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { nanoid } from "nanoid";

const AUDIO_DIR = path.join(process.cwd(), "public", "uploads", "audio");
const QUESTION_DIR = path.join(process.cwd(), "public", "uploads", "questions");

function getExtension(mimeType: string, fileName: string) {
  const byMime: Record<string, string> = {
    "audio/webm": "webm",
    "audio/wav": "wav",
    "audio/mpeg": "mp3",
    "audio/mp4": "m4a",
    "audio/ogg": "ogg",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
  };

  if (byMime[mimeType]) return byMime[mimeType];

  const extension = fileName.split(".").pop();
  return extension && extension.length < 8 ? extension : "bin";
}

export async function storeAudioFile(file: File, sessionToken: string) {
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const extension = getExtension(file.type, file.name);
  const fileName = `${sessionToken}-${Date.now()}-${nanoid(6)}.${extension}`;
  const relativePath = path.join("public", "uploads", "audio", fileName);
  const fileUrl = `/uploads/audio/${fileName}`;
  const absolutePath = path.join(process.cwd(), relativePath);

  await mkdir(AUDIO_DIR, { recursive: true });
  await writeFile(absolutePath, buffer);

  return {
    buffer,
    relativePath,
    fileUrl,
    fileName,
    sizeBytes: buffer.byteLength,
  };
}

export async function storeQuestionImage(file: File) {
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const extension = getExtension(file.type, file.name);
  const fileName = `question-${Date.now()}-${nanoid(6)}.${extension}`;
  const relativePath = path.join("public", "uploads", "questions", fileName);
  const fileUrl = `/uploads/questions/${fileName}`;
  const absolutePath = path.join(process.cwd(), relativePath);

  await mkdir(QUESTION_DIR, { recursive: true });
  await writeFile(absolutePath, buffer);

  return {
    fileUrl,
    fileName,
    sizeBytes: buffer.byteLength,
  };
}