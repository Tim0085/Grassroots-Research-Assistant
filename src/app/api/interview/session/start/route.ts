import { PromptType } from "@prisma/client";
import { NextRequest } from "next/server";
import { nanoid } from "nanoid";
import { jsonError, jsonOk } from "@/lib/http";
import { rewriteMainQuestion } from "@/lib/ai";
import { serializeInterviewSessionByToken } from "@/lib/interview-session";
import { prisma } from "@/lib/prisma";
import { getShareLinkByCode, isShareLinkAvailable } from "@/lib/project-data";
import { extractClientIp } from "@/lib/request-ip";
import { startSessionSchema } from "@/lib/validators";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = startSessionSchema.safeParse(body);

    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "\u53c2\u6570\u6709\u8bef");
    }

    const shareLink = await getShareLinkByCode(parsed.data.shareCode);
    if (!shareLink) {
      return jsonError("\u5206\u4eab\u94fe\u63a5\u4e0d\u5b58\u5728", 404);
    }
    if (!isShareLinkAvailable(shareLink)) {
      return jsonError("\u5f53\u524d\u5206\u4eab\u94fe\u63a5\u4e0d\u53ef\u7528", 400);
    }

    const firstQuestion = shareLink.project.questions[0];
    if (!firstQuestion) {
      return jsonError("\u9879\u76ee\u5c1a\u672a\u914d\u7f6e\u4e3b\u95ee\u9898\uff0c\u6682\u65f6\u65e0\u6cd5\u5f00\u59cb\u8bbf\u8c08\u3002", 400);
    }

    const firstPromptText = await rewriteMainQuestion({
      objective: shareLink.project.objective,
      background: shareLink.project.background,
      interviewerPrompt: shareLink.project.interviewerPrompt,
      originalQuestion: firstQuestion.text,
      questionIndex: firstQuestion.order,
      history: [],
    });

    const session = await prisma.interviewSession.create({
      data: {
        projectId: shareLink.projectId,
        shareLinkId: shareLink.id,
        publicToken: nanoid(24),
        respondentName: parsed.data.respondentName?.trim() || null,
        respondentIp: extractClientIp(request),
        respondentMetaJson: JSON.stringify(parsed.data.respondentMeta ?? {}),
        currentQuestionIndex: 0,
        currentPromptText: firstPromptText,
        currentPromptType: PromptType.MAIN,
      },
    });

    const serialized = await serializeInterviewSessionByToken(session.publicToken);
    return jsonOk({ session: serialized }, 201);
  } catch {
    return jsonError("\u65e0\u6cd5\u5f00\u59cb\u8bbf\u8c08\uff0c\u8bf7\u7a0d\u540e\u91cd\u8bd5\u3002", 500);
  }
}
