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

  it("accepts minimal live decision payloads and backfills metadata", () => {
    const result = stabilizeFollowUpDecision({
      question: "How do you usually clean the floor at home?",
      history: [
        {
          askedPrompt: "How do you usually clean the floor at home?",
          answerText: "Just mop it sometimes.",
        },
      ],
      maxFollowUps: 1,
      decision: {
        shouldFollowUp: false,
        followUpQuestion: null,
      },
    });

    expect(result.summary).toBeTruthy();
    expect(Array.isArray(result.tags)).toBe(true);
    expect(result.reason).toBeTruthy();
  });

  it("skips a duplicated follow-up when the answer is already sufficient", () => {
    const result = stabilizeFollowUpDecision({
      question: "请问你平时多久进行一次家庭清洁？",
      history: [
        {
          askedPrompt: "请问你平时多久进行一次家庭清洁？",
          answerText: "基本每天都会简单收拾一次，周末会做一次更彻底的地面清洁，主要是拖地和吸尘。",
        },
      ],
      maxFollowUps: 2,
      decision: {
        shouldFollowUp: true,
        followUpQuestion: "请问你平时多久进行一次家庭清洁呢？",
      },
    });

    expect(result.shouldFollowUp).toBe(false);
    expect(result.followUpQuestion).toBeNull();
    expect(result.reason).toContain("过于接近");
  });

  it("rewrites a duplicated follow-up into a neutral detail prompt when the answer is thin", () => {
    const result = stabilizeFollowUpDecision({
      question: "请问你平时多久进行一次家庭清洁？",
      history: [
        {
          askedPrompt: "请问你平时多久进行一次家庭清洁？",
          answerText: "看情况吧。",
        },
      ],
      maxFollowUps: 2,
      decision: {
        shouldFollowUp: true,
        followUpQuestion: "你平时一般多久会做一次家庭清洁呢？",
      },
    });

    expect(result.shouldFollowUp).toBe(true);
    expect(result.followUpQuestion).toBeTruthy();
    expect(result.followUpQuestion).not.toContain("多久进行一次家庭清洁");
    expect(result.followUpQuestion).not.toContain("多久会做一次家庭清洁");
    expect(result.reason).toContain("改写为更中性的补细节追问");
  });

  it("blocks wrapped repeats that quote the main question verbatim", () => {
    const result = stabilizeFollowUpDecision({
      question: "请问你平时多久进行一起家庭清洁？",
      history: [
        {
          askedPrompt: "请问你平时多久进行一起家庭清洁？",
          answerText: "看情况吧。",
        },
      ],
      maxFollowUps: 2,
      decision: {
        shouldFollowUp: true,
        followUpQuestion: "想再请您具体说说“请问你平时多久进行一起家庭清洁？”，比如实际情况、原因，或者举个例子。",
      },
    });

    expect(result.shouldFollowUp).toBe(true);
    expect(result.followUpQuestion).toBe("能再补充一点具体细节吗？也可以结合最近一次情况，或者举个例子。");
    expect(result.reason).toContain("改写为更中性的补细节追问");
  });

  it("skips a same-intent paraphrase when the main answer is already sufficient", () => {
    const result = stabilizeFollowUpDecision({
      question: "请问你平时多久进行一起家庭清洁？",
      history: [
        {
          askedPrompt: "请问你平时多久进行一起家庭清洁？",
          answerText: "基本每天都会做简单清洁，周末会做一次更彻底的家庭清洁，主要是拖地、吸尘和整理厨房。",
        },
      ],
      maxFollowUps: 2,
      decision: {
        shouldFollowUp: true,
        followUpQuestion: "不好意思，刚才没太听清，你可以说说平时大概多久会做一次家庭清洁吗？",
      },
    });

    expect(result.shouldFollowUp).toBe(false);
    expect(result.followUpQuestion).toBeNull();
    expect(result.reason).toContain("直接进入下一题");
  });

  it("skips the observed live paraphrase for frequency questions", () => {
    const result = stabilizeFollowUpDecision({
      question: "请问你平时多久进行一起家庭清洁？",
      history: [
        {
          askedPrompt: "请问你平时多久进行一起家庭清洁？",
          answerText: "基本每天都会做简单清洁，周末会做一次更彻底的家庭清洁，主要是拖地、吸尘和整理厨房。",
        },
      ],
      maxFollowUps: 2,
      decision: {
        shouldFollowUp: true,
        followUpQuestion: "不好意思呀，刚才没太听清，可以再跟我说说你平时大概多久打扫一次家里的地面吗？",
      },
    });

    expect(result.shouldFollowUp).toBe(false);
    expect(result.followUpQuestion).toBeNull();
    expect(result.reason).toContain("直接进入下一题");
  });
});
