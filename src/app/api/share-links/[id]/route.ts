import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { shareLinkUpdateSchema } from "@/lib/validators";
import { getShareLinkAccessWhere } from "@/lib/workspaces";

type ShareLinkRouteProps = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: NextRequest, { params }: ShareLinkRouteProps) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const body = await request.json();
    const parsed = shareLinkUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "参数有误");
    }

    const existing = await prisma.shareLink.findFirst({
      where: {
        id,
        ...getShareLinkAccessWhere(user),
      },
      select: {
        id: true,
      },
    });

    if (!existing) {
      return jsonError("分享链接不存在", 404);
    }

    const shareLink = await prisma.shareLink.update({
      where: { id },
      data: {
        label: parsed.data.label?.trim() || null,
        isActive: parsed.data.isActive,
        expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null,
        maxSessions: parsed.data.maxSessions ?? null,
      },
      include: { sessions: true },
    });

    return jsonOk({
      shareLink: {
        id: shareLink.id,
        code: shareLink.code,
        label: shareLink.label,
        isActive: shareLink.isActive,
        expiresAt: shareLink.expiresAt ? shareLink.expiresAt.toISOString().slice(0, 16) : null,
        maxSessions: shareLink.maxSessions,
        sessionsCount: shareLink.sessions.length,
      },
    });
  } catch {
    return jsonError("更新分享链接失败", 500);
  }
}

export async function DELETE(_: NextRequest, { params }: ShareLinkRouteProps) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const shareLink = await prisma.shareLink.findFirst({
      where: {
        id,
        ...getShareLinkAccessWhere(user),
      },
      include: { sessions: true },
    });

    if (!shareLink) {
      return jsonError("分享链接不存在", 404);
    }

    if (shareLink.isActive) {
      return jsonError("请先停用分享链接，再执行删除", 400);
    }

    if (shareLink.sessions.length > 0) {
      return jsonError("该链接下已有访谈记录，不能永久删除。", 400);
    }

    await prisma.shareLink.delete({ where: { id } });
    return jsonOk({ ok: true });
  } catch {
    return jsonError("删除分享链接失败", 500);
  }
}
