import type { FollowUpDecision } from "./interview-engine";

export type AnswerHistory = {
  askedPrompt: string;
  answerText: string;
};

function extractTags(text: string) {
  const matches = text
    .replace(/[\uFF0C\u3002\uFF01\uFF1F\u3001,.!?\n]/g, " ")
    .split(/\s+/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 2);

  return [...new Set(matches)].slice(0, 6);
}

function compactAnswer(text: string) {
  return text.replace(/[\s\u3000]+/g, "").replace(/[，。！？、,.!?；;：:“”"'‘’（）()【】\[\]《》<>]/g, "").trim();
}

function shouldForceFollowUp(history: AnswerHistory[], maxFollowUps: number) {
  const askedFollowUps = Math.max(0, history.length - 1);
  if (askedFollowUps >= maxFollowUps) {
    return false;
  }

  const latestAnswer = compactAnswer(history.at(-1)?.answerText ?? "");
  const combinedAnswer = compactAnswer(history.map((item) => item.answerText).join(" "));

  if (!latestAnswer) {
    return true;
  }

  const refusalPatterns = [
    /不知道/,
    /不清楚/,
    /不方便/,
    /不太方便/,
    /不想说/,
    /不告诉你/,
    /无可奉告/,
    /没什么好说/,
    /随便/,
  ];

  const vaguePatterns = [/还行/, /一般/, /差不多/, /就那样/, /没啥/, /没有了?/, /^有$/, /^没有$/];

  return (
    refusalPatterns.some((pattern) => pattern.test(latestAnswer)) ||
    vaguePatterns.some((pattern) => pattern.test(latestAnswer)) ||
    latestAnswer.length <= 6 ||
    combinedAnswer.length <= 12
  );
}

function buildFallbackFollowUpQuestion(question: string) {
  const normalizedQuestion = question.replace(/^\d+[.、]\s*/, "").trim();
  return `想再请您具体说说“${normalizedQuestion}”，比如实际情况、原因，或者举个例子。`;
}

function fallbackDecision(question: string, history: AnswerHistory[], maxFollowUps: number): FollowUpDecision {
  const latestAnswer = history.at(-1)?.answerText ?? "";
  const totalLength = history.map((item) => item.answerText).join(" ").length;
  const askedFollowUps = Math.max(0, history.length - 1);
  const needsDetail = latestAnswer.length < 40 || totalLength < 80;

  if (needsDetail && askedFollowUps < maxFollowUps) {
    return {
      shouldFollowUp: true,
      followUpQuestion: buildFallbackFollowUpQuestion(question),
      summary: latestAnswer.slice(0, 60) || "受访者回答较短，仍需补充。",
      tags: extractTags(latestAnswer),
      reason: "当前回答信息量不足，适合继续追问。",
    };
  }

  return {
    shouldFollowUp: false,
    followUpQuestion: null,
    summary: history.map((item) => item.answerText).join(" ").slice(0, 120),
    tags: extractTags(history.map((item) => item.answerText).join(" ")),
    reason: "当前主问题已经获得足够信息，可以进入下一题。",
  };
}

export function stabilizeFollowUpDecision(input: {
  question: string;
  history: AnswerHistory[];
  maxFollowUps: number;
  decision?: FollowUpDecision | null;
}) {
  const fallback = fallbackDecision(input.question, input.history, input.maxFollowUps);
  const decision = input.decision;

  if (!decision) {
    return fallback;
  }

  const normalized: FollowUpDecision = {
    shouldFollowUp: Boolean(decision.shouldFollowUp),
    followUpQuestion: decision.followUpQuestion?.trim() || null,
    summary: decision.summary?.trim() || fallback.summary,
    tags: Array.isArray(decision.tags) ? decision.tags.filter(Boolean).slice(0, 8) : fallback.tags,
    reason: decision.reason?.trim() || fallback.reason,
  };

  if (normalized.shouldFollowUp && normalized.followUpQuestion) {
    return normalized;
  }

  if (normalized.shouldFollowUp && !normalized.followUpQuestion) {
    return {
      ...fallback,
      reason: `${normalized.reason}；原始追问内容为空，已自动补充追问。`,
    };
  }

  if (!normalized.shouldFollowUp && shouldForceFollowUp(input.history, input.maxFollowUps)) {
    return {
      ...fallback,
      reason: `${normalized.reason}；但当前回答过短、含拒答或信息不足，系统自动补充一次追问。`,
    };
  }

  return normalized;
}
