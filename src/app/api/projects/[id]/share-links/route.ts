import { NextRequest } from "next/server";
import { nanoid } from "nanoid";
import { ProjectStatus } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { shareLinkCreateSchema } from "@/lib/validators";
import { getProjectAccessWhere } from "@/lib/workspaces";

type ShareLinksRouteProps = {
  params: Promise<{ id: string }>;
};

export async function POST(request: NextRequest, { params }: ShareLinksRouteProps) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const body = await request.json();
    const parsed = shareLinkCreateSchema.safeParse(body);

    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "参数有误");
    }

    const project = await prisma.project.findFirst({
      where: {
        id,
        ...getProjectAccessWhere(user),
      },
    });

    if (!project) {
      return jsonError("项目不存在", 404);
    }
    if (project.status !== ProjectStatus.PUBLISHED) {
      return jsonError("项目发布后才能生成分享链接", 400);
    }

    const shareLink = await prisma.shareLink.create({
      data: {
        projectId: id,
        code: nanoid(12),
        label: parsed.data.label?.trim() || null,
        expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null,
        maxSessions: parsed.data.maxSessions ?? null,
      },
      include: { sessions: true },
    });

    return jsonOk(
      {
        shareLink: {
          id: shareLink.id,
          code: shareLink.code,
          label: shareLink.label,
          isActive: shareLink.isActive,
          expiresAt: shareLink.expiresAt ? shareLink.expiresAt.toISOString().slice(0, 16) : null,
          maxSessions: shareLink.maxSessions,
          sessionsCount: shareLink.sessions.length,
        },
      },
      201,
    );
  } catch {
    return jsonError("创建分享链接失败", 500);
  }
}
