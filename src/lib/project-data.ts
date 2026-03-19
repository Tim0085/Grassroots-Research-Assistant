import {
  PromptType,
  ProjectStatus,
  QuestionType,
  RespondentFieldType,
  SessionStatus,
  User,
} from "@prisma/client";
import { differenceInMinutes } from "date-fns";
import { prisma } from "@/lib/prisma";
import { average, safeJsonParse } from "@/lib/utils";
import { WorkspaceContext, getProjectAccessWhere } from "@/lib/workspaces";

export async function listProjects(
  user: Pick<User, "id" | "role">,
  workspaceContext: WorkspaceContext,
) {
  if (workspaceContext.mode === "NONE") {
    return [];
  }

  const where =
    workspaceContext.mode === "ALL"
      ? {}
      : {
          workspaceId: workspaceContext.activeWorkspaceId ?? "__no_workspace__",
          ...getProjectAccessWhere(user),
        };

  const projects = await prisma.project.findMany({
    where,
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
          name: true,
        },
      },
      questions: { orderBy: { order: "asc" } },
      respondentFields: { orderBy: { order: "asc" } },
      shareLinks: { orderBy: { createdAt: "desc" } },
      sessions: true,
    },
    orderBy: { updatedAt: "desc" },
  });

  return projects.map((project) => {
    const completed = project.sessions.filter((session) => session.status === SessionStatus.COMPLETED);
    const latestSession = project.sessions
      .slice()
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())[0] ?? null;

    return {
      ...project,
      startedCount: project.sessions.length,
      completedCount: completed.length,
      latestSessionAt: latestSession?.startedAt ?? null,
      activeSessionCount: project.sessions.filter((session) => session.status === SessionStatus.ACTIVE).length,
    };
  });
}

export async function getProjectDetail(user: Pick<User, "id" | "role">, projectId: string) {
  return prisma.project.findFirst({
    where: {
      id: projectId,
      ...getProjectAccessWhere(user),
    },
    include: {
      workspace: true,
      createdBy: true,
      deleteRequestedBy: true,
      questions: { orderBy: { order: "asc" } },
      respondentFields: { orderBy: { order: "asc" } },
      shareLinks: { orderBy: { createdAt: "desc" } },
      sessions: {
        include: {
          turns: {
            include: {
              audioAsset: true,
            },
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
}

export async function getShareLinkByCode(code: string) {
  return prisma.shareLink.findUnique({
    where: { code },
    include: {
      project: {
        include: {
          questions: { orderBy: { order: "asc" } },
          respondentFields: { orderBy: { order: "asc" } },
        },
      },
      sessions: true,
    },
  });
}

export function isShareLinkAvailable(link: {
  isActive: boolean;
  expiresAt: Date | null;
  maxSessions: number | null;
  sessions: Array<{ id: string }>;
  project: { status: ProjectStatus };
}) {
  if (link.project.status !== ProjectStatus.PUBLISHED) return false;
  if (!link.isActive) return false;
  if (link.expiresAt && link.expiresAt.getTime() < Date.now()) return false;
  if (link.maxSessions && link.sessions.length >= link.maxSessions) return false;
  return true;
}

export async function getSessionByToken(publicToken: string) {
  return prisma.interviewSession.findUnique({
    where: { publicToken },
    include: {
      project: {
        include: {
          questions: { orderBy: { order: "asc" } },
          respondentFields: { orderBy: { order: "asc" } },
        },
      },
      shareLink: true,
      turns: {
        include: {
          audioAsset: true,
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
}

export async function getAnalysisData(user: Pick<User, "id" | "role">, projectId: string) {
  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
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
      questions: { orderBy: { order: "asc" } },
      sessions: {
        include: {
          turns: {
            include: {
              audioAsset: true,
            },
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

  if (!project) return null;

  const completedSessions = project.sessions.filter((session) => session.status === SessionStatus.COMPLETED);
  const durations = completedSessions
    .filter((session) => session.endedAt)
    .map((session) => differenceInMinutes(session.endedAt!, session.startedAt));
  const avgTurns = average(completedSessions.map((session) => session.turns.length));

  const sessions = project.sessions.map((session) => ({
    ...session,
    respondentMeta: safeJsonParse<Record<string, string>>(session.respondentMetaJson, {}),
    tags: safeJsonParse<string[]>(session.tagsJson, []),
    questionSummaries: safeJsonParse<Array<{ question: string; summary: string; tags: string[] }>>(
      session.questionSummariesJson,
      [],
    ),
  }));

  const metrics = {
    startedCount: project.sessions.length,
    completedCount: completedSessions.length,
    completionRate: project.sessions.length
      ? Math.round((completedSessions.length / project.sessions.length) * 100)
      : 0,
    averageMinutes: durations.length ? Number(average(durations).toFixed(1)) : 0,
    averageTurns: Number(avgTurns.toFixed(1)),
  };

  return {
    project,
    sessions,
    metrics,
    latestSnapshot: project.analysisSnapshots[0] ?? null,
  };
}

export const respondentFieldTypeOptions: Array<{
  label: string;
  value: RespondentFieldType;
}> = [
  { label: "单行文本", value: RespondentFieldType.TEXT },
  { label: "多行文本", value: RespondentFieldType.TEXTAREA },
  { label: "数字", value: RespondentFieldType.NUMBER },
  { label: "下拉选择", value: RespondentFieldType.SELECT },
];

export const questionTypeOptions: Array<{
  label: string;
  value: QuestionType;
  description: string;
}> = [
  { label: "开放题", value: QuestionType.OPEN, description: "支持文字 / 语音回答，并可自动追问。" },
  { label: "单选题", value: QuestionType.SINGLE, description: "展示选项，提交后直接进入下一题。" },
  { label: "多选题", value: QuestionType.MULTI, description: "支持多项勾选，提交后直接进入下一题。" },
];

export const promptTypeLabel: Record<PromptType, string> = {
  MAIN: "主问题",
  FOLLOWUP: "AI 追问",
};

export const sessionStatusLabel: Record<SessionStatus, string> = {
  ACTIVE: "进行中",
  COMPLETED: "已完成",
  ABANDONED: "已放弃",
};
