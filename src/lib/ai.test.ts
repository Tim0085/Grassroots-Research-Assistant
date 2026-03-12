import { describe, expect, it } from "vitest";
import { stabilizeFollowUpDecision } from "./follow-up-decision";

describe("stabilizeFollowUpDecision", () => {
  it("forces a follow-up for evasive short answers", () => {
    const result = stabilizeFollowUpDecision({
      question: "Does the village have a basic profile document?",
      history: [
        {
          askedPrompt: "Does the village have a basic profile document?",
          answerText: "I won't say.",
        },
      ],
      maxFollowUps: 1,
      decision: {
        shouldFollowUp: false,
        followUpQuestion: null,
        summary: "Short answer.",
        tags: [],
        reason: "Model skipped follow-up.",
      },
    });

    expect(result.shouldFollowUp).toBe(true);
    expect(result.followUpQuestion).toBeTruthy();
    expect(result.followUpQuestion).not.toBeNull();
  });

  it("keeps no follow-up for detailed answers", () => {
    const result = stabilizeFollowUpDecision({
      question: "Please describe the committee responsibilities.",
      history: [
        {
          askedPrompt: "Please describe the committee responsibilities.",
          answerText:
            "There are five members. The secretary leads party building and overall coordination, the director handles daily administration and project delivery, and the others cover civil affairs, public security, and finance.",
        },
      ],
      maxFollowUps: 1,
      decision: {
        shouldFollowUp: false,
        followUpQuestion: null,
        summary: "Already detailed.",
        tags: ["committee", "roles"],
        reason: "Enough detail.",
      },
    });

    expect(result.shouldFollowUp).toBe(false);
    expect(result.followUpQuestion).toBeNull();
  });

  it("fills missing follow-up text when model says yes", () => {
    const result = stabilizeFollowUpDecision({
      question: "What local industries are there?",
      history: [
        {
          askedPrompt: "What local industries are there?",
          answerText: "Some planting.",
        },
      ],
      maxFollowUps: 1,
      decision: {
        shouldFollowUp: true,
        followUpQuestion: null,
        summary: "Too brief.",
        tags: [],
        reason: "Needs follow-up.",
      },
    });

    expect(result.shouldFollowUp).toBe(true);
    expect(result.followUpQuestion).toBeTruthy();
  });
});
