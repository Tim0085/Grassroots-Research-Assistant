import { PromptType } from "@prisma/client";

export type FollowUpDecision = {
  shouldFollowUp: boolean;
  followUpQuestion: string | null;
  summary: string;
  tags: string[];
  reason: string;
};

export type AdvanceInterviewInput = {
  currentQuestionIndex: number;
  currentFollowUpCount: number;
  maxFollowUps: number;
  questions: string[];
  decision: FollowUpDecision;
};

export type AdvanceInterviewResult =
  | {
      completed: false;
      nextQuestionIndex: number;
      nextPromptText: string;
      nextPromptType: PromptType;
      nextFollowUpCount: number;
    }
  | {
      completed: true;
    };

export function advanceInterview({
  currentQuestionIndex,
  currentFollowUpCount,
  maxFollowUps,
  questions,
  decision,
}: AdvanceInterviewInput): AdvanceInterviewResult {
  const nextFollowUpCount = currentFollowUpCount + 1;

  if (
    decision.shouldFollowUp &&
    decision.followUpQuestion &&
    nextFollowUpCount <= maxFollowUps
  ) {
    return {
      completed: false,
      nextQuestionIndex: currentQuestionIndex,
      nextPromptText: decision.followUpQuestion,
      nextPromptType: PromptType.FOLLOWUP,
      nextFollowUpCount,
    };
  }

  const nextQuestionIndex = currentQuestionIndex + 1;
  const nextMainQuestion = questions[nextQuestionIndex];

  if (!nextMainQuestion) {
    return { completed: true };
  }

  return {
    completed: false,
    nextQuestionIndex,
    nextPromptText: nextMainQuestion,
    nextPromptType: PromptType.MAIN,
    nextFollowUpCount: 0,
  };
}
