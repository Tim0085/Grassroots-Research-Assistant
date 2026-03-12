import { PromptType, SessionStatus } from "@prisma/client";
import { NextRequest } from "next/server";
import { decideFollowUp, rewriteMainQuestion, summarizeSession } from "@/lib/ai";
import { jsonError, jsonOk } from "@/lib/http";
import { advanceInterview } from "@/lib/interview-engine";
import { serializeInterviewSessionByToken } from "@/lib/interview-session";
import { prisma } from "@/lib/prisma";
import { submitTurnSchema } from "@/lib/validators";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = submitTurnSchema.safeParse(body);

    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "参数有误");
    }

    const session = await prisma.interviewSession.findUnique({
      where: { publicToken: parsed.data.sessionToken },
      include: {
        project: {
          include: {
            questions: { orderBy: { order: "asc" } },
          },
        },
        turns: { orderBy: { createdAt: "asc" } },
      },
    });

    if (!session) {
      return jsonError("会话不存在", 404);
    }
    if (session.status !== SessionStatus.ACTIVE) {
      return jsonError("当前会话已结束", 400);
    }

    if (parsed.data.audioAssetId) {
      const asset = await prisma.audioAsset.findUnique({
        where: { id: parsed.data.audioAssetId },
      });
      if (!asset || asset.sessionId !== session.id) {
        return jsonError("语音文件无效", 400);
      }
    }

    const currentQuestion = session.project.questions[session.currentQuestionIndex];
    if (!currentQuestion) {
      return jsonError("当前问题不存在", 400);
    }

    const answerText =
      currentQuestion.questionType === "OPEN"
        ? parsed.data.answerText?.trim() ?? ""
        : parsed.data.selectedOptions.join("、").trim();

    if (!answerText) {
      return jsonError("回答不能为空");
    }

    const newTurn = await prisma.interviewTurn.create({
      data: {
        sessionId: session.id,
        questionIndex: session.currentQuestionIndex,
        askedPrompt: session.currentPromptText,
        promptType: session.currentPromptType,
        answerText,
        audioAssetId: currentQuestion.questionType === "OPEN" ? parsed.data.audioAssetId ?? null : null,
      },
    });

    const turnsForCurrentQuestion = [...session.turns, newTurn]
      .filter((turn) => turn.questionIndex === session.currentQuestionIndex)
      .map((turn) => ({
        askedPrompt: turn.askedPrompt,
        answerText: turn.answerText,
      }));

    const canAskAnotherFollowUp =
      currentQuestion.questionType === "OPEN" &&
      session.project.maxFollowUpsPerQuestion > session.currentFollowUpCount;

    const decision = canAskAnotherFollowUp
      ? await decideFollowUp({
          objective: session.project.objective,
          background: session.project.background,
          currentQuestion: currentQuestion.text,
          history: turnsForCurrentQuestion,
          maxFollowUps: session.project.maxFollowUpsPerQuestion,
          interviewerPrompt: session.project.interviewerPrompt,
          aiHint: currentQuestion.aiHint,
        })
      : {
          shouldFollowUp: false,
          followUpQuestion: null,
          summary: answerText,
          tags: currentQuestion.questionType === "OPEN" ? [] : parsed.data.selectedOptions,
          reason: currentQuestion.questionType === "OPEN"
            ? "当前题目已达到追问上限，直接进入下一题。"
            : "选项题默认不触发 AI 追问。",
        };

    const nextStep = advanceInterview({
      currentQuestionIndex: session.currentQuestionIndex,
      currentFollowUpCount: session.currentFollowUpCount,
      maxFollowUps: session.project.maxFollowUpsPerQuestion,
      questions: session.project.questions.map((question) => question.text),
      decision,
    });

    await prisma.interviewTurn.update({
      where: { id: newTurn.id },
      data: {
        aiDecisionJson: JSON.stringify(decision),
      },
    });

    if (nextStep.completed) {
      const allTurns = [...session.turns, newTurn];
      const analysis = await summarizeSession({
        objective: session.project.objective,
        background: session.project.background,
        questions: session.project.questions,
        turns: allTurns.map((turn) => ({
          questionIndex: turn.questionIndex,
          askedPrompt: turn.askedPrompt,
          answerText: turn.answerText,
        })),
      });

      await prisma.interviewSession.update({
        where: { id: session.id },
        data: {
          status: SessionStatus.COMPLETED,
          endedAt: new Date(),
          lastActivityAt: new Date(),
          currentPromptText: session.project.closingText,
          currentPromptType: PromptType.MAIN,
          summaryText: analysis.summary,
          questionSummariesJson: JSON.stringify(analysis.questionSummaries),
          tagsJson: JSON.stringify(analysis.tags),
        },
      });
    } else {
      let nextPromptText = nextStep.nextPromptText;

      if (nextStep.nextPromptType === PromptType.MAIN) {
        const nextQuestion = session.project.questions[nextStep.nextQuestionIndex];
        if (nextQuestion) {
          nextPromptText = await rewriteMainQuestion({
            objective: session.project.objective,
            background: session.project.background,
            interviewerPrompt: session.project.interviewerPrompt,
            originalQuestion: nextQuestion.text,
            questionIndex: nextQuestion.order,
            history: [...session.turns, newTurn].map((turn) => ({
              askedPrompt: turn.askedPrompt,
              answerText: turn.answerText,
            })),
          });
        }
      }

      await prisma.interviewSession.update({
        where: { id: session.id },
        data: {
          lastActivityAt: new Date(),
          currentQuestionIndex: nextStep.nextQuestionIndex,
          currentPromptText: nextPromptText,
          currentPromptType: nextStep.nextPromptType,
          currentFollowUpCount: nextStep.nextFollowUpCount,
        },
      });
    }

    const serialized = await serializeInterviewSessionByToken(parsed.data.sessionToken);
    return jsonOk({ session: serialized });
  } catch {
    return jsonError("提交回答失败", 500);
  }
}
