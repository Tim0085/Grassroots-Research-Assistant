import { UserRole } from "@prisma/client";
import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { normalizeKey } from "@/lib/utils";
import { projectPayloadSchema } from "@/lib/validators";
import { getProjectAccessWhere } from "@/lib/workspaces";

function prepareFields(
  respondentFields: Array<{
    key: string;
    label: string;
    type: "TEXT" | "TEXTAREA" | "NUMBER" | "SELECT";
    required: boolean;
    placeholder?: string | null;
    options: string[];
  }>,
) {
  const seen = new Set<string>();

  return respondentFields.map((field, index) => {
    let key = normalizeKey(field.key || field.label || `field_${index + 1}`) || `field_${index + 1}`;
    while (seen.has(key)) {
      key = `${key}_${index + 1}`;
    }
    seen.add(key);

    return {
      key,
      label: field.label.trim(),
      type: field.type,
      required: field.required,
      placeholder: field.placeholder?.trim() || null,
      optionsJson: JSON.stringify(field.options ?? []),
      order: index,
    };
  });
}

function prepareQuestions(
  questions: Array<{
    text: string;
    questionType: "OPEN" | "SINGLE" | "MULTI";
    aiHint?: string | null;
    imageUrl?: string | null;
    options: string[];
  }>,
) {
  return questions.map((question, index) => ({
    text: question.text.trim(),
    order: index,
    questionType: question.questionType,
    aiHint: question.aiHint?.trim() || null,
    imageUrl: question.imageUrl?.trim() || null,
    optionsJson: JSON.stringify(question.options.filter(Boolean)),
  }));
}

type ProjectRouteProps = {
  params: Promise<{ id: string }>;
};

export async function GET(_: NextRequest, { params }: ProjectRouteProps) {
  const user = await requireUser();
  const { id } = await params;

  const project = await prisma.project.findFirst({
    where: {
      id,
      ...getProjectAccessWhere(user),
    },
    include: {
      workspace: {
        select: {
          id: true,
          name: true,
          archivedAt: true,
        },
      },
      deleteRequestedBy: {
        select: {
          id: true,
          name: true,
        },
      },
      questions: { orderBy: { order: "asc" } },
      respondentFields: { orderBy: { order: "asc" } },
      shareLinks: { orderBy: { createdAt: "desc" } },
      sessions: {
        include: {
          turns: {
            include: { audioAsset: true },
            orderBy: { createdAt: "asc" },
          },
        },
        orderBy: { startedAt: "desc" },
      },
      analysisSnapshots: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  if (!project) {
    return jsonError("项目不存在", 404);
  }

  return jsonOk({ project });
}

export async function PUT(request: NextRequest, { params }: ProjectRouteProps) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const body = await request.json();
    const parsed = projectPayloadSchema.safeParse(body);

    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "参数有误");
    }

    const existing = await prisma.project.findFirst({
      where: {
        id,
        ...getProjectAccessWhere(user),
      },
      select: {
        id: true,
      },
    });

    if (!existing) {
      return jsonError("项目不存在", 404);
    }

    const payload = parsed.data;
    const project = await prisma.project.update({
      where: { id },
      data: {
        name: payload.name,
        objective: payload.objective,
        background: payload.background,
        interviewerPrompt: payload.interviewerPrompt,
        introText: payload.introText,
        consentText: payload.consentText,
        closingText: payload.closingText,
        saveInterviewAudio: payload.saveInterviewAudio,
        status: payload.status,
        maxFollowUpsPerQuestion: payload.maxFollowUpsPerQuestion,
        questions: {
          deleteMany: {},
          create: prepareQuestions(payload.questions),
        },
        respondentFields: {
          deleteMany: {},
          create: prepareFields(payload.respondentFields),
        },
      },
    });

    return jsonOk({ project });
  } catch {
    return jsonError("更新项目失败", 500);
  }
}

export async function PATCH(request: NextRequest, { params }: ProjectRouteProps) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as { action?: string };

    const existing = await prisma.project.findFirst({
      where: {
        id,
        ...getProjectAccessWhere(user),
      },
      select: {
        id: true,
        deleteRequestedAt: true,
        deleteRequestedById: true,
      },
    });

    if (!existing) {
      return jsonError("项目不存在", 404);
    }

    if (!existing.deleteRequestedAt) {
      return jsonError("当前没有待处理的删除申请。", 409);
    }

    if (body.action === "rejectDeleteRequest") {
      if (user.role !== UserRole.ADMIN) {
        return jsonError("只有管理员可以驳回删除申请。", 403);
      }

      await prisma.project.update({
        where: { id },
        data: {
          deleteRequestedAt: null,
          deleteRequestedById: null,
        },
      });

      return jsonOk({ ok: true, action: "rejectDeleteRequest" });
    }

    if (body.action === "withdrawDeleteRequest") {
      if (user.role === UserRole.ADMIN) {
        return jsonError("管理员请使用驳回操作处理删除申请。", 403);
      }

      if (existing.deleteRequestedById !== user.id) {
        return jsonError("只有申请人本人可以撤回删除申请。", 403);
      }

      await prisma.project.update({
        where: { id },
        data: {
          deleteRequestedAt: null,
          deleteRequestedById: null,
        },
      });

      return jsonOk({ ok: true, action: "withdrawDeleteRequest" });
    }

    return jsonError("不支持的操作。", 400);
  } catch {
    return jsonError("更新删除申请状态失败", 500);
  }
}

export async function DELETE(_: NextRequest, { params }: ProjectRouteProps) {
  try {
    const user = await requireUser();
    const { id } = await params;

    const existing = await prisma.project.findFirst({
      where: {
        id,
        ...getProjectAccessWhere(user),
      },
      select: {
        id: true,
        deleteRequestedAt: true,
      },
    });

    if (!existing) {
      return jsonError("项目不存在", 404);
    }

    const activeSessionCount = await prisma.interviewSession.count({
      where: {
        projectId: id,
        status: "ACTIVE",
      },
    });

    if (activeSessionCount > 0) {
      return jsonError("当前还有进行中的访谈，请先结束或中止后再删除。", 409, { activeSessionCount });
    }

    if (user.role === UserRole.ADMIN) {
      await prisma.project.delete({
        where: { id },
      });

      return jsonOk({ ok: true });
    }

    if (existing.deleteRequestedAt) {
      return jsonError("该项目已提交删除申请，等待管理员确认。", 409);
    }

    await prisma.project.update({
      where: { id },
      data: {
        deleteRequestedAt: new Date(),
        deleteRequestedById: user.id,
      },
    });

    return jsonOk({ ok: true, pendingApproval: true }, 202);
  } catch {
    return jsonError("删除项目失败", 500);
  }
}
