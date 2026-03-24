import { PromptType, SessionStatus } from "@prisma/client";
import { NextRequest } from "next/server";
import { decideFollowUp, rewriteMainQuestion } from "@/lib/ai";
import { jsonError, jsonOk } from "@/lib/http";
import { advanceInterview } from "@/lib/interview-engine";
import { serializeInterviewSessionByToken } from "@/lib/interview-session";
import { createLiveRequestTrace } from "@/lib/live-trace";
import { prisma } from "@/lib/prisma";
import { queueCompletedSessionSummary } from "@/lib/session-summary-job";
import { submitTurnSchema } from "@/lib/validators";

export async function POST(request: NextRequest) {
  const trace = createLiveRequestTrace("submit");

  try {
    const body = await request.json();
    const parsed = submitTurnSchema.safeParse(body);

    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "参数有误");
    }

    const session = await trace.measure("sessionRead", () =>
      prisma.interviewSession.findUnique({
        where: { publicToken: parsed.data.sessionToken },
        include: {
          project: {
            select: {
              id: true,
              name: true,
              objective: true,
              background: true,
              interviewerPrompt: true,
              closingText: true,
              maxFollowUpsPerQuestion: true,
              questions: {
                orderBy: { order: "asc" },
                select: {
                  order: true,
                  text: true,
                  questionType: true,
                  aiHint: true,
                },
              },
            },
          },
        },
      }),
    );

    if (!session) {
      return jsonError("会话不存在", 404);
    }

    if (session.status !== SessionStatus.ACTIVE) {
      return jsonError("当前会话已结束", 400);
    }

    let audioAssetFilePath: string | null = null;
    const audioAssetId = parsed.data.audioAssetId?.trim() || null;

    if (audioAssetId) {
      const asset = await trace.measure("audioAssetRead", () =>
        prisma.audioAsset.findUnique({
          where: { id: audioAssetId },
          select: {
            sessionId: true,
            filePath: true,
          },
        }),
      );

      if (!asset || asset.sessionId !== session.id) {
        return jsonError("语音文件无效", 400);
      }

      audioAssetFilePath = asset.filePath;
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

    const existingCurrentQuestionTurns =
      currentQuestion.questionType === "OPEN"
        ? await trace.measure("currentQuestionTurnsRead", () =>
            prisma.interviewTurn.findMany({
              where: {
                sessionId: session.id,
                questionIndex: session.currentQuestionIndex,
              },
              orderBy: { createdAt: "asc" },
              select: {
                askedPrompt: true,
                answerText: true,
              },
            }),
          )
        : [];

    const newTurn = await trace.measure("turnCreate", () =>
      prisma.interviewTurn.create({
        data: {
          sessionId: session.id,
          questionIndex: session.currentQuestionIndex,
          askedPrompt: session.currentPromptText,
          promptType: session.currentPromptType,
          answerText,
          audioAssetId: currentQuestion.questionType === "OPEN" ? audioAssetId : null,
        },
      }),
    );

    const turnsForCurrentQuestion = [
      ...existingCurrentQuestionTurns,
      {
        askedPrompt: session.currentPromptText,
        answerText,
      },
    ];

    const nextQuestion = session.project.questions[session.currentQuestionIndex + 1] ?? null;
    let prefetchedNextMainQuestionPromise: Promise<Awaited<ReturnType<typeof rewriteMainQuestion>>> | null = null;
    let prefetchedNextMainQuestionStartedAt = 0;

    if (currentQuestion.questionType === "OPEN" && nextQuestion) {
      prefetchedNextMainQuestionStartedAt = performance.now();
      prefetchedNextMainQuestionPromise = rewriteMainQuestion({
        objective: session.project.objective,
        background: session.project.background,
        interviewerPrompt: session.project.interviewerPrompt,
        originalQuestion: nextQuestion.text,
        questionIndex: nextQuestion.order,
        history: turnsForCurrentQuestion,
        aiHint: nextQuestion.aiHint,
      });
    }

    const canAskAnotherFollowUp =
      currentQuestion.questionType === "OPEN" &&
      session.project.maxFollowUpsPerQuestion > session.currentFollowUpCount;

    const followUpResult = canAskAnotherFollowUp
      ? await trace.measure("decideFollowUp", () =>
          decideFollowUp({
            objective: session.project.objective,
            background: session.project.background,
            currentQuestion: currentQuestion.text,
            history: turnsForCurrentQuestion,
            maxFollowUps: session.project.maxFollowUpsPerQuestion,
            interviewerPrompt: session.project.interviewerPrompt,
            aiHint: currentQuestion.aiHint,
          }),
        )
      : {
          decision: {
            shouldFollowUp: false,
            followUpQuestion: null,
            summary: answerText,
            tags: currentQuestion.questionType === "OPEN" ? [] : parsed.data.selectedOptions,
            reason:
              currentQuestion.questionType === "OPEN"
                ? "当前题目已达到追问上限，直接进入下一题。"
                : "选择题默认不触发 AI 追问。",
          },
          provider: "fallback" as const,
          source: "fallback-guardrail" as const,
          warning: null,
        };

    const decision = followUpResult.decision;

    const nextStep = advanceInterview({
      currentQuestionIndex: session.currentQuestionIndex,
      currentFollowUpCount: session.currentFollowUpCount,
      maxFollowUps: session.project.maxFollowUpsPerQuestion,
      questions: session.project.questions.map((question) => question.text),
      decision,
    });

    await trace.measure("turnDecisionUpdate", () =>
      prisma.interviewTurn.update({
        where: { id: newTurn.id },
        data: {
          aiDecisionJson: JSON.stringify(decision),
        },
      }),
    );

    let nextRewriteSource: Awaited<ReturnType<typeof rewriteMainQuestion>>["source"] | undefined;
    let nextRewriteProvider: Awaited<ReturnType<typeof rewriteMainQuestion>>["provider"] | undefined;

    if (nextStep.completed) {
      const completedAt = new Date();

      await trace.measure("sessionComplete", () =>
        prisma.interviewSession.update({
          where: { id: session.id },
          data: {
            status: SessionStatus.COMPLETED,
            endedAt: completedAt,
            lastActivityAt: completedAt,
            currentPromptText: session.project.closingText,
            currentPromptType: PromptType.MAIN,
            summaryText: null,
            questionSummariesJson: null,
            tagsJson: null,
          },
        }),
      );

      queueCompletedSessionSummary(session.id);
    } else {
      let nextPromptText = nextStep.nextPromptText;

      if (nextStep.nextPromptType === PromptType.MAIN && nextQuestion) {
        if (prefetchedNextMainQuestionPromise) {
          const rewriteResult = await prefetchedNextMainQuestionPromise;
          nextPromptText = rewriteResult.rewrittenQuestion;
          nextRewriteSource = rewriteResult.source;
          nextRewriteProvider = rewriteResult.provider;
          trace.record("rewriteNextMainQuestion", performance.now() - prefetchedNextMainQuestionStartedAt);
        } else {
          const rewriteResult = await trace.measure("rewriteNextMainQuestion", () =>
            rewriteMainQuestion({
              objective: session.project.objective,
              background: session.project.background,
              interviewerPrompt: session.project.interviewerPrompt,
              originalQuestion: nextQuestion.text,
              questionIndex: nextQuestion.order,
              history: turnsForCurrentQuestion,
              aiHint: nextQuestion.aiHint,
            }),
          );

          nextPromptText = rewriteResult.rewrittenQuestion;
          nextRewriteSource = rewriteResult.source;
          nextRewriteProvider = rewriteResult.provider;
        }
      }

      await trace.measure("sessionUpdate", () =>
        prisma.interviewSession.update({
          where: { id: session.id },
          data: {
            lastActivityAt: new Date(),
            currentQuestionIndex: nextStep.nextQuestionIndex,
            currentPromptText: nextPromptText,
            currentPromptType: nextStep.nextPromptType,
            currentFollowUpCount: nextStep.nextFollowUpCount,
          },
        }),
      );
    }

    const serialized = await trace.measure("serializeSession", () =>
      serializeInterviewSessionByToken(parsed.data.sessionToken),
    );

    if (!serialized) {
      return jsonError("会话不存在", 404);
    }

    if (audioAssetFilePath) {
      const latestTurn = serialized.turns.at(-1);
      if (latestTurn && latestTurn.id === newTurn.id) {
        latestTurn.audioUrl = audioAssetFilePath;
      }
    }

    trace.flush({
      status: serialized.status,
      followUp: decision.shouldFollowUp,
      promptType: serialized.currentPromptType,
      provider:
        followUpResult.provider === "DOUBAO" || (serialized.currentPromptType === PromptType.MAIN && nextRewriteProvider === "DOUBAO")
          ? "DOUBAO"
          : "fallback",
      followUpSource: followUpResult.source,
      rewriteSource: serialized.currentPromptType === PromptType.MAIN ? nextRewriteSource : undefined,
    });

    return jsonOk({ session: serialized });
  } catch (error) {
    trace.flush({
      error: error instanceof Error ? error.message : "submit_failed",
    });
    return jsonError("提交回答失败", 500);
  }
}
