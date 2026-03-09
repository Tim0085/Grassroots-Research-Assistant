import { describe, expect, it } from "vitest";
import { PromptType } from "@prisma/client";
import { advanceInterview } from "./interview-engine";

describe("advanceInterview", () => {
  it("asks a follow-up when decision says yes and limit not reached", () => {
    const result = advanceInterview({
      currentQuestionIndex: 0,
      currentFollowUpCount: 0,
      maxFollowUps: 1,
      questions: ["第一个问题", "第二个问题"],
      decision: {
        shouldFollowUp: true,
        followUpQuestion: "能详细说说吗？",
        summary: "",
        tags: [],
        reason: "",
      },
    });

    expect(result).toEqual({
      completed: false,
      nextQuestionIndex: 0,
      nextPromptText: "能详细说说吗？",
      nextPromptType: PromptType.FOLLOWUP,
      nextFollowUpCount: 1,
    });
  });

  it("moves to the next main question when follow-up is not needed", () => {
    const result = advanceInterview({
      currentQuestionIndex: 0,
      currentFollowUpCount: 1,
      maxFollowUps: 1,
      questions: ["第一个问题", "第二个问题"],
      decision: {
        shouldFollowUp: false,
        followUpQuestion: null,
        summary: "",
        tags: [],
        reason: "",
      },
    });

    expect(result).toEqual({
      completed: false,
      nextQuestionIndex: 1,
      nextPromptText: "第二个问题",
      nextPromptType: PromptType.MAIN,
      nextFollowUpCount: 0,
    });
  });

  it("completes the session when there is no next question", () => {
    const result = advanceInterview({
      currentQuestionIndex: 1,
      currentFollowUpCount: 0,
      maxFollowUps: 1,
      questions: ["第一个问题", "第二个问题"],
      decision: {
        shouldFollowUp: false,
        followUpQuestion: null,
        summary: "",
        tags: [],
        reason: "",
      },
    });

    expect(result).toEqual({ completed: true });
  });
});
