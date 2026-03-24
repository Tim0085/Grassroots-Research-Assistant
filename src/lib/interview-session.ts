import { prisma } from "@/lib/prisma";
import { safeJsonParse } from "@/lib/utils";

export async function serializeInterviewSessionByToken(publicToken: string) {
  const session = await prisma.interviewSession.findUnique({
    where: { publicToken },
    include: {
      project: {
        select: {
          id: true,
          name: true,
          closingText: true,
          questions: {
            orderBy: { order: "asc" },
            select: {
              order: true,
              text: true,
              questionType: true,
              imageUrl: true,
              optionsJson: true,
            },
          },
        },
      },
      turns: {
        include: {
          audioAsset: {
            select: {
              filePath: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!session) {
    return null;
  }

  return {
    publicToken: session.publicToken,
    status: session.status,
    respondentName: session.respondentName,
    respondentIp: session.respondentIp,
    respondentMeta: safeJsonParse<Record<string, string>>(session.respondentMetaJson, {}),
    currentQuestionIndex: session.currentQuestionIndex,
    currentPromptText: session.currentPromptText,
    currentPromptType: session.currentPromptType,
    currentFollowUpCount: session.currentFollowUpCount,
    summaryText: session.summaryText,
    tags: safeJsonParse<string[]>(session.tagsJson, []),
    startedAt: session.startedAt.toISOString(),
    endedAt: session.endedAt?.toISOString() ?? null,
    project: {
      id: session.project.id,
      name: session.project.name,
      closingText: session.project.closingText,
      questions: session.project.questions.map((question) => ({
        order: question.order,
        text: question.text,
        questionType: question.questionType,
        imageUrl: question.imageUrl,
        options: safeJsonParse<string[]>(question.optionsJson, []),
      })),
    },
    turns: session.turns.map((turn) => ({
      id: turn.id,
      askedPrompt: turn.askedPrompt,
      answerText: turn.answerText,
      promptType: turn.promptType,
      questionIndex: turn.questionIndex,
      createdAt: turn.createdAt.toISOString(),
      audioUrl: turn.audioAsset?.filePath ?? null,
    })),
  };
}
