import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { storeQuestionImage } from "@/lib/storage";

export async function POST(request: NextRequest) {
  try {
    await requireUser();
    const formData = await request.formData();
    const image = formData.get("image");

    if (!(image instanceof File)) {
      return jsonError("\u672a\u6536\u5230\u56fe\u7247\u6587\u4ef6\u3002");
    }

    if (!image.type.startsWith("image/")) {
      return jsonError("\u4ec5\u652f\u6301\u4e0a\u4f20\u56fe\u7247\u6587\u4ef6\u3002");
    }

    const stored = await storeQuestionImage(image);
    return jsonOk({ imageUrl: stored.fileUrl, fileName: stored.fileName }, 201);
  } catch {
    return jsonError("\u56fe\u7247\u4e0a\u4f20\u5931\u8d25\uff0c\u8bf7\u7a0d\u540e\u91cd\u8bd5\u3002", 500);
  }
}
