import { PromptType } from "@prisma/client";
import { NextRequest } from "next/server";
import { nanoid } from "nanoid";
import { jsonError, jsonOk } from "@/lib/http";
import { rewriteMainQuestion } from "@/lib/ai";
import { serializeInterviewSessionByToken } from "@/lib/interview-session";
import { createLiveRequestTrace } from "@/lib/live-trace";
import { prisma } from "@/lib/prisma";
import { getShareLinkByCode, isShareLinkAvailable } from "@/lib/project-data";
import { extractClientIp } from "@/lib/request-ip";
import { startSessionSchema } from "@/lib/validators";

export async function POST(request: NextRequest) {
  const trace = createLiveRequestTrace("start");

  try {
    const body = await request.json();
    const parsed = startSessionSchema.safeParse(body);

    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "\u53c2\u6570\u6709\u8bef");
    }

    const shareLink = await trace.measure("shareLinkRead", () => getShareLinkByCode(parsed.data.shareCode));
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

    const firstPrompt = await trace.measure("rewriteFirstQuestion", () =>
      rewriteMainQuestion({
        objective: shareLink.project.objective,
        background: shareLink.project.background,
        interviewerPrompt: shareLink.project.interviewerPrompt,
        originalQuestion: firstQuestion.text,
        questionIndex: firstQuestion.order,
        history: [],
        aiHint: firstQuestion.aiHint,
      }),
    );

    const session = await trace.measure("sessionCreate", () =>
      prisma.interviewSession.create({
        data: {
          projectId: shareLink.projectId,
          shareLinkId: shareLink.id,
          publicToken: nanoid(24),
          respondentName: parsed.data.respondentName?.trim() || null,
          respondentIp: extractClientIp(request),
          respondentMetaJson: JSON.stringify(parsed.data.respondentMeta ?? {}),
          currentQuestionIndex: 0,
          currentPromptText: firstPrompt.rewrittenQuestion,
          currentPromptType: PromptType.MAIN,
        },
      }),
    );

    const serialized = await trace.measure("serializeSession", () => serializeInterviewSessionByToken(session.publicToken));
    if (!serialized) {
      return jsonError("无法开始访谈，请稍后重试。", 500);
    }

    trace.flush({
      status: serialized.status,
      promptType: serialized.currentPromptType,
      provider: firstPrompt.provider,
      rewriteSource: firstPrompt.source,
    });
    return jsonOk({ session: serialized }, 201);
  } catch (error) {
    trace.flush({
      error: error instanceof Error ? error.message : "start_failed",
    });
    return jsonError("\u65e0\u6cd5\u5f00\u59cb\u8bbf\u8c08\uff0c\u8bf7\u7a0d\u540e\u91cd\u8bd5\u3002", 500);
  }
}
