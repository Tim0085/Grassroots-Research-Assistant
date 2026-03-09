import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { testIntegrationConnection } from "@/lib/integrations";
import { integrationTestSchema } from "@/lib/validators";

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();
    const body = await request.json();
    const parsed = integrationTestSchema.safeParse(body);

    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "参数有误");
    }

    const result = await testIntegrationConnection(parsed.data);
    return jsonOk(result);
  } catch {
    return jsonError("测试连接失败", 500);
  }
}
