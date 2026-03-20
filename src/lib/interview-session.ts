import { getSessionByToken } from "@/lib/project-data";
import { safeJsonParse } from "@/lib/utils";

export async function serializeInterviewSessionByToken(publicToken: string) {
  const session = await getSessionByToken(publicToken);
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
        id: question.id,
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
