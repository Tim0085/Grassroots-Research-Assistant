import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { normalizeWorkspaceSelection, setActiveWorkspaceSelection } from "@/lib/workspaces";
import { workspaceActiveSchema } from "@/lib/validators";

export async function POST(request: NextRequest) {
  const user = await requireUser();
  const body = await request.json().catch(() => ({}));
  const parsed = workspaceActiveSchema.safeParse(body);

  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "参数有误");
  }

  const normalized = await normalizeWorkspaceSelection(user, parsed.data.workspaceId);
  if (!normalized) {
    return jsonError("你无权切换到该工作空间。", 400);
  }

  await setActiveWorkspaceSelection(normalized);

  return jsonOk({
    ok: true,
    workspaceId: normalized,
  });
}
