import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { getSessionAccessWhere } from "@/lib/workspaces";

type SessionRouteProps = {
  params: Promise<{ id: string }>;
};

export async function DELETE(_: NextRequest, { params }: SessionRouteProps) {
  try {
    const user = await requireUser();
    const { id } = await params;

    const existing = await prisma.interviewSession.findFirst({
      where: {
        id,
        ...getSessionAccessWhere(user),
      },
      select: {
        id: true,
      },
    });

    if (!existing) {
      return jsonError("会话不存在", 404);
    }

    await prisma.interviewSession.delete({ where: { id } });
    return jsonOk({ ok: true });
  } catch {
    return jsonError("删除会话失败", 500);
  }
}
