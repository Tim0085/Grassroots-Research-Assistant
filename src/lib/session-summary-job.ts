import { SessionStatus } from "@prisma/client";
import { summarizeSession } from "@/lib/ai";
import { createLiveRequestTrace } from "@/lib/live-trace";
import { prisma } from "@/lib/prisma";

const pendingSessionSummaryJobs = new Map<string, Promise<void>>();

async function summarizeCompletedSession(sessionId: string) {
  const trace = createLiveRequestTrace("summary");

  try {
    const session = await trace.measure("sessionRead", () =>
      prisma.interviewSession.findUnique({
        where: { id: sessionId },
        include: {
          project: {
            include: {
              questions: { orderBy: { order: "asc" } },
            },
          },
          turns: {
            orderBy: { createdAt: "asc" },
          },
        },
      }),
    );

    if (!session || session.status !== SessionStatus.COMPLETED) {
      return;
    }

    const analysis = await trace.measure("summarizeSession", () =>
      summarizeSession({
        objective: session.project.objective,
        background: session.project.background,
        questions: session.project.questions,
        turns: session.turns.map((turn) => ({
          questionIndex: turn.questionIndex,
          askedPrompt: turn.askedPrompt,
          answerText: turn.answerText,
        })),
      }),
    );

    await trace.measure("sessionUpdate", () =>
      prisma.interviewSession.update({
        where: { id: session.id },
        data: {
          summaryText: analysis.summary,
          questionSummariesJson: JSON.stringify(analysis.questionSummaries),
          tagsJson: JSON.stringify(analysis.tags),
        },
      }),
    );
  } catch (error) {
    console.warn(
      `[live:summary] failed session=${sessionId} error=${error instanceof Error ? error.message : String(error)}`,
    );
  } finally {
    trace.flush({ sessionId });
  }
}

export function queueCompletedSessionSummary(sessionId: string) {
  if (pendingSessionSummaryJobs.has(sessionId)) {
    return;
  }

  const job = Promise.resolve()
    .then(() => summarizeCompletedSession(sessionId))
    .finally(() => {
      pendingSessionSummaryJobs.delete(sessionId);
    });

  pendingSessionSummaryJobs.set(sessionId, job);
}
