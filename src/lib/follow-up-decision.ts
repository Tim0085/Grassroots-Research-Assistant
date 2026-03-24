import type { FollowUpDecision } from "./interview-engine";

export type AnswerHistory = {
  askedPrompt: string;
  answerText: string;
};

export type FollowUpDecisionInput = Partial<FollowUpDecision> & Pick<FollowUpDecision, "shouldFollowUp">;

export type StabilizedFollowUpResult = {
  decision: FollowUpDecision;
  source: "model" | "fallback-guardrail";
};

const WEAK_PREFIX_PATTERNS = [
  /^(请问|想问一下|想问下|我想问一下|我想问下|方便说说|方便讲讲|方便聊聊|能不能|能否|可不可以|可以|能再|能|麻烦你|麻烦再|请你|请再|再来|再说说|再讲讲|说说|讲讲|聊聊)+/,
  /^(please|could you|can you|would you|can u|could u|tell me|share|describe|please describe|please tell me)\s+/i,
];

const WEAK_TEXT_PATTERNS = [
  /[\s\u3000]+/g,
  /[，。！？、,.!?；;：“”"'‘’（）()【】\[\]<>《》]/g,
  /(不好意思|抱歉|刚才|我刚才|没太听清|没听清|没太明白|没听懂|没太听明白|不太明白|不太清楚|麻烦你|麻烦您|麻烦再|再跟我说说|再跟我讲讲|跟我说说|跟我讲讲)/g,
  /(请问|想问一下|想问下|能不能|能否|可不可以|可以|是否|一下|呀|呢|吗|么|哈|哦|啊|呀|诶|欸|吧|啦|啦呀|大概|平时|一般|通常|平常|再|再来|再说说|说说|讲讲|聊聊|方便|请你|麻烦你)/g,
  /\b(please|could|can|would|you|your|usually|normally|generally|about|kind of|sort of|tell|share|describe|explain|please describe|please tell me)\b/gi,
];

const DETAIL_MARKERS = [
  "具体",
  "细节",
  "例子",
  "举个例子",
  "最近一次",
  "上一次",
  "当时",
  "怎么",
  "如何",
  "为什么",
  "原因",
  "过程",
  "步骤",
  "场景",
  "情况",
  "感受",
  "变化",
  "哪些",
  "哪种",
  "what happened",
  "for example",
  "example",
  "detail",
  "details",
  "why",
  "how",
];

const ACTION_NORMALIZATION_PATTERNS = [
  /会做/g,
  /去做/g,
  /来做/g,
  /进行/g,
  /开展/g,
  /做/g,
  /\bdo\b/gi,
  /\bdoing\b/gi,
  /\bhave\b/gi,
  /\bhaving\b/gi,
];

const DUPLICATE_WRAPPER_MARKERS = [
  "想再",
  "具体说说",
  "展开说",
  "补充一点",
  "补充一下",
  "比如",
  "实际情况",
  "原因",
  "举个例子",
  "结合",
  "最近一次",
  "说得更具体",
];

const QUESTION_INTENT_GROUPS = [
  {
    name: "frequency",
    patterns: [/多久/, /多长时间/, /多久一次/, /几天一次/, /多频繁/, /经常/, /频率/],
  },
  {
    name: "reason",
    patterns: [/为什么/, /原因/, /怎么会/, /为何/],
  },
  {
    name: "method",
    patterns: [/怎么/, /如何/, /怎样/, /怎么办/, /怎么做/],
  },
  {
    name: "choice",
    patterns: [/还是/, /偏向/, /更愿意/, /是否/, /会不会/, /自己.*还是.*请人/],
  },
  {
    name: "list",
    patterns: [/哪些/, /什么/, /有哪些/, /哪几种/, /都有什么/],
  },
];

const SEMANTIC_NORMALIZATION_PATTERNS: Array<[RegExp, string]> = [
  [/一起(?=家庭|家里|家中的|地面|清洁|打扫)/g, "一次"],
  [/一回/g, "一次"],
  [/一趟/g, "一次"],
  [/家中的/g, "家庭"],
  [/家里/g, "家庭"],
  [/家庭地面清洁/g, "清洁"],
  [/家里地面清洁/g, "清洁"],
  [/地面清洁/g, "清洁"],
  [/家庭清洁/g, "清洁"],
  [/家庭的地面/g, "清洁"],
  [/家庭地面/g, "清洁"],
  [/打扫/g, "清洁"],
  [/做清洁/g, "清洁"],
  [/地面的清洁/g, "地面清洁"],
  [/家里地面的清洁/g, "地面清洁"],
  [/家庭地面的清洁/g, "地面清洁"],
  [/家里的地面/g, "地面"],
  [/家中地面/g, "地面"],
  [/大概/g, ""],
  [/大约/g, ""],
  [/一次/g, ""],
];

const INTENT_STOP_PATTERNS = [
  /多久一次/g,
  /多长时间/g,
  /几天一次/g,
  /多频繁/g,
  /频率/g,
  /多久/g,
  /为什么/g,
  /原因/g,
  /怎么做/g,
  /怎么/g,
  /如何/g,
  /怎样/g,
  /还是/g,
  /偏向/g,
  /更愿意/g,
  /是否/g,
  /会不会/g,
  /哪些/g,
  /什么/g,
  /有哪些/g,
  /都有什么/g,
  /哪几种/g,
];

const GENERIC_CLARIFICATION_MARKERS = [
  "没太听清",
  "没听清",
  "没太明白",
  "没太听明白",
  "再跟我说说",
  "再跟我讲讲",
  "再说说",
  "再讲讲",
  "你的选择",
];

const FREQUENCY_ANSWER_PATTERNS = [
  /每天/,
  /每日/,
  /经常/,
  /通常/,
  /一般/,
  /平时/,
  /周末/,
  /每周/,
  /一周/,
  /每月/,
  /一个月/,
  /daily/i,
  /every day/i,
  /every week/i,
  /weekly/i,
  /weekend/i,
  /once a/i,
  /twice a/i,
  /usually/i,
  /often/i,
  /sometimes/i,
];

const CHOICE_ANSWER_PATTERNS = [
  /自己/,
  /自己动手/,
  /请人/,
  /雇人/,
  /更偏向/,
  /更愿意/,
  /prefer/i,
  /by myself/i,
  /hire/i,
  /ourselves/i,
];

const LIST_ANSWER_PATTERNS = [/[、，,]/, /\band\b/i, /\bplus\b/i];

function extractTags(text: string) {
  const matches = text
    .replace(/[\uFF0C\u3002\uFF01\uFF1F\u3001,.!?\n]/g, " ")
    .split(/\s+/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 2);

  return [...new Set(matches)].slice(0, 6);
}

function compactAnswer(text: string) {
  return text
    .replace(/[\s\u3000]+/g, "")
    .replace(/[，。！？、,.!?；;：“”"'‘’（）()【】\[\]<>]/g, "")
    .trim();
}

function shouldFallbackToFollowUp(history: AnswerHistory[], maxFollowUps: number) {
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

  return (
    refusalPatterns.some((pattern) => pattern.test(latestAnswer)) ||
    latestAnswer.length <= 4 ||
    combinedAnswer.length <= 8
  );
}

function buildFallbackFollowUpQuestion() {
  return "能再展开说一点吗？可以结合具体情况，或者举个例子。";
}

function buildDuplicateSafeFollowUpQuestion() {
  return "能再补充一点具体细节吗？也可以结合最近一次情况，或者举个例子。";
}

function normalizeQuestionForComparison(text: string) {
  let normalized = text.trim().toLowerCase();

  for (const pattern of WEAK_PREFIX_PATTERNS) {
    normalized = normalized.replace(pattern, "");
  }

  for (const pattern of WEAK_TEXT_PATTERNS) {
    normalized = normalized.replace(pattern, "");
  }

  return normalized.trim();
}

function canonicalizeQuestionMeaning(text: string) {
  let normalized = normalizeQuestionForComparison(text);

  for (const pattern of ACTION_NORMALIZATION_PATTERNS) {
    normalized = normalized.replace(pattern, "");
  }

  return normalized.trim();
}

function detectQuestionIntent(text: string) {
  for (const group of QUESTION_INTENT_GROUPS) {
    if (group.patterns.some((pattern) => pattern.test(text))) {
      return group.name;
    }
  }

  return null;
}

function normalizeSemanticTopicStem(text: string) {
  let normalized = canonicalizeQuestionMeaning(text);

  for (const [pattern, replacement] of SEMANTIC_NORMALIZATION_PATTERNS) {
    normalized = normalized.replace(pattern, replacement);
  }

  for (const pattern of INTENT_STOP_PATTERNS) {
    normalized = normalized.replace(pattern, "");
  }

  return normalized
    .replace(/[\s\u3000]+/g, "")
    .replace(/(清洁){2,}/g, "清洁")
    .replace(/(你|您|它|他|她|这个|那个)/g, "")
    .trim();
}

function isSameTopicFollowUp(question: string, followUpQuestion: string) {
  const semanticQuestion = normalizeSemanticTopicStem(question);
  const semanticFollowUp = normalizeSemanticTopicStem(followUpQuestion);

  if (!semanticQuestion || !semanticFollowUp) {
    return false;
  }

  return (
    semanticQuestion.includes(semanticFollowUp) ||
    semanticFollowUp.includes(semanticQuestion) ||
    calcOverlapRatio(semanticQuestion, semanticFollowUp) >= 0.45 ||
    calcLongestCommonSubstringRatio(semanticQuestion, semanticFollowUp) >= 0.45
  );
}

function isAnswerClearlySufficient(question: string, history: AnswerHistory[]) {
  const latestAnswer = history.at(-1)?.answerText.trim() ?? "";
  const compactLatestAnswer = compactAnswer(latestAnswer);

  if (!compactLatestAnswer) {
    return false;
  }

  const answerLength = compactLatestAnswer.length;
  const wordCount = latestAnswer.split(/\s+/).filter(Boolean).length;
  const hasStrongLength = answerLength >= 24 || wordCount >= 8;
  const intent = detectQuestionIntent(question);

  if (intent === "frequency") {
    return hasStrongLength && FREQUENCY_ANSWER_PATTERNS.some((pattern) => pattern.test(latestAnswer));
  }

  if (intent === "choice") {
    return hasStrongLength && CHOICE_ANSWER_PATTERNS.some((pattern) => pattern.test(latestAnswer));
  }

  if (intent === "list") {
    return hasStrongLength && LIST_ANSWER_PATTERNS.some((pattern) => pattern.test(latestAnswer));
  }

  return answerLength >= 36 || wordCount >= 12;
}

function isGenericClarificationFollowUp(followUpQuestion: string) {
  return GENERIC_CLARIFICATION_MARKERS.some((marker) => followUpQuestion.includes(marker));
}

function compactQuestionForRepeatCheck(text: string) {
  return text
    .trim()
    .toLowerCase()
    .replace(/[\s\u3000]+/g, "")
    .replace(/[“”"'‘’《》「」『』【】\[\]<>（）()，。！？、,.!?；;：:]/g, "");
}

function isWrappedQuestionRepeat(question: string, followUpQuestion: string) {
  const compactQuestion = compactQuestionForRepeatCheck(question);
  const compactFollowUp = compactQuestionForRepeatCheck(followUpQuestion);

  if (!compactQuestion || !compactFollowUp) {
    return false;
  }

  return (
    compactFollowUp.includes(compactQuestion) &&
    DUPLICATE_WRAPPER_MARKERS.some((marker) => followUpQuestion.includes(marker))
  );
}

function toBigrams(text: string) {
  if (text.length <= 1) {
    return new Set(text ? [text] : []);
  }

  const pairs = new Set<string>();
  for (let index = 0; index < text.length - 1; index += 1) {
    pairs.add(text.slice(index, index + 2));
  }
  return pairs;
}

function calcOverlapRatio(left: string, right: string) {
  const leftBigrams = toBigrams(left);
  const rightBigrams = toBigrams(right);

  if (!leftBigrams.size || !rightBigrams.size) {
    return 0;
  }

  let overlap = 0;
  for (const value of leftBigrams) {
    if (rightBigrams.has(value)) {
      overlap += 1;
    }
  }

  return overlap / Math.max(leftBigrams.size, rightBigrams.size);
}

function calcLongestCommonSubstringRatio(left: string, right: string) {
  if (!left || !right) {
    return 0;
  }

  const matrix = Array.from({ length: left.length + 1 }, () => Array<number>(right.length + 1).fill(0));
  let longest = 0;

  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      if (left[leftIndex - 1] === right[rightIndex - 1]) {
        matrix[leftIndex][rightIndex] = matrix[leftIndex - 1][rightIndex - 1] + 1;
        longest = Math.max(longest, matrix[leftIndex][rightIndex]);
      }
    }
  }

  return longest / Math.min(left.length, right.length);
}

function isDuplicateFollowUpQuestion(question: string, followUpQuestion: string) {
  const normalizedQuestion = normalizeQuestionForComparison(question);
  const normalizedFollowUp = normalizeQuestionForComparison(followUpQuestion);
  const canonicalQuestion = canonicalizeQuestionMeaning(question);
  const canonicalFollowUp = canonicalizeQuestionMeaning(followUpQuestion);
  const semanticQuestion = normalizeSemanticTopicStem(question);
  const semanticFollowUp = normalizeSemanticTopicStem(followUpQuestion);
  const intentQuestion = detectQuestionIntent(question);
  const intentFollowUp = detectQuestionIntent(followUpQuestion);

  if (!normalizedQuestion || !normalizedFollowUp) {
    return false;
  }

  if (
    normalizedQuestion === normalizedFollowUp ||
    normalizedQuestion.includes(normalizedFollowUp) ||
    normalizedFollowUp.includes(normalizedQuestion) ||
    isWrappedQuestionRepeat(question, followUpQuestion)
  ) {
    return true;
  }

  if (
    canonicalQuestion &&
    canonicalFollowUp &&
    (canonicalQuestion === canonicalFollowUp ||
      canonicalQuestion.includes(canonicalFollowUp) ||
      canonicalFollowUp.includes(canonicalQuestion))
  ) {
    return true;
  }

  const overlapRatio = calcOverlapRatio(normalizedQuestion, normalizedFollowUp);
  const sharedSubstringRatio = calcLongestCommonSubstringRatio(normalizedQuestion, normalizedFollowUp);
  const canonicalOverlapRatio = calcOverlapRatio(canonicalQuestion, canonicalFollowUp);
  const canonicalSharedSubstringRatio = calcLongestCommonSubstringRatio(canonicalQuestion, canonicalFollowUp);
  const semanticOverlapRatio = calcOverlapRatio(semanticQuestion, semanticFollowUp);
  const semanticSharedSubstringRatio = calcLongestCommonSubstringRatio(semanticQuestion, semanticFollowUp);
  const detailBonus = DETAIL_MARKERS.some((marker) => followUpQuestion.toLowerCase().includes(marker)) ? 0.04 : 0;

  return (
    overlapRatio >= 0.72 + detailBonus ||
    sharedSubstringRatio >= 0.58 + detailBonus ||
    canonicalOverlapRatio >= 0.72 + detailBonus ||
    canonicalSharedSubstringRatio >= 0.58 + detailBonus ||
    (intentQuestion !== null &&
      intentQuestion === intentFollowUp &&
      semanticQuestion.length >= 2 &&
      semanticFollowUp.length >= 2 &&
      (semanticQuestion.includes(semanticFollowUp) ||
        semanticFollowUp.includes(semanticQuestion) ||
        semanticOverlapRatio >= 0.62 + detailBonus ||
        semanticSharedSubstringRatio >= 0.55 + detailBonus))
  );
}

function fallbackDecision(question: string, history: AnswerHistory[], maxFollowUps: number): FollowUpDecision {
  const fullAnswer = history.map((item) => item.answerText.trim()).filter(Boolean).join(" ");
  const latestAnswer = history.at(-1)?.answerText.trim() ?? "";

  if (shouldFallbackToFollowUp(history, maxFollowUps)) {
    return {
      shouldFollowUp: true,
      followUpQuestion: buildFallbackFollowUpQuestion(),
      summary: latestAnswer.slice(0, 60) || `围绕“${question}”的回答仍较少，需要继续补充。`,
      tags: extractTags(latestAnswer),
      reason: "当前回答过短、拒答或信息明显不足，触发兜底追问。",
    };
  }

  return {
    shouldFollowUp: false,
    followUpQuestion: null,
    summary: fullAnswer.slice(0, 120),
    tags: extractTags(fullAnswer),
    reason: "当前回答已达到基础可用信息量，可继续进入下一题。",
  };
}

export function stabilizeFollowUpDecisionWithMeta(input: {
  question: string;
  history: AnswerHistory[];
  maxFollowUps: number;
  decision?: FollowUpDecisionInput | null;
}): StabilizedFollowUpResult {
  const fallback = fallbackDecision(input.question, input.history, input.maxFollowUps);
  const decision = input.decision;

  if (!decision) {
    return {
      decision: fallback,
      source: "fallback-guardrail",
    };
  }

  const normalized: FollowUpDecision = {
    shouldFollowUp: Boolean(decision.shouldFollowUp),
    followUpQuestion: decision.followUpQuestion?.trim() || null,
    summary: decision.summary?.trim() || fallback.summary,
    tags: Array.isArray(decision.tags) ? decision.tags.filter(Boolean).slice(0, 8) : fallback.tags,
    reason: decision.reason?.trim() || fallback.reason,
  };
  const answerClearlySufficient = isAnswerClearlySufficient(input.question, input.history);

  if (normalized.shouldFollowUp && normalized.followUpQuestion) {
    if (isDuplicateFollowUpQuestion(input.question, normalized.followUpQuestion)) {
      const needsFallbackFollowUp = !answerClearlySufficient && shouldFallbackToFollowUp(input.history, input.maxFollowUps);

      return {
        decision: needsFallbackFollowUp
          ? {
              ...fallback,
              shouldFollowUp: true,
              followUpQuestion: buildDuplicateSafeFollowUpQuestion(),
              reason: `${normalized.reason}；模型追问与当前主问题过于接近，已改写为更中性的补细节追问。`,
            }
          : {
              ...normalized,
              shouldFollowUp: false,
              followUpQuestion: null,
              reason: `${normalized.reason}；模型追问与当前主问题过于接近，且当前回答已具备基础信息量，直接进入下一题。`,
            },
        source: "fallback-guardrail",
      };
    }

    if (
      answerClearlySufficient &&
      (isSameTopicFollowUp(input.question, normalized.followUpQuestion) ||
        isGenericClarificationFollowUp(normalized.followUpQuestion))
    ) {
      return {
        decision: {
          ...normalized,
          shouldFollowUp: false,
          followUpQuestion: null,
          reason: `${normalized.reason}；当前回答已经较完整地覆盖主问题，系统直接进入下一题。`,
        },
        source: "fallback-guardrail",
      };
    }

    return {
      decision: normalized,
      source: "model",
    };
  }

  if (normalized.shouldFollowUp && !normalized.followUpQuestion) {
    return {
      decision: {
        ...fallback,
        shouldFollowUp: true,
        followUpQuestion: buildFallbackFollowUpQuestion(),
        reason: `${normalized.reason}；模型判定需要追问，但未给出可用追问文案，已切换为兜底追问。`,
      },
      source: "fallback-guardrail",
    };
  }

  if (!normalized.shouldFollowUp && shouldFallbackToFollowUp(input.history, input.maxFollowUps)) {
    return {
      decision: {
        ...fallback,
        reason: `${normalized.reason}；但当前回答仍明显不足，系统补充一次兜底追问。`,
      },
      source: "fallback-guardrail",
    };
  }

  return {
    decision: normalized,
    source: "model",
  };
}

export function stabilizeFollowUpDecision(input: {
  question: string;
  history: AnswerHistory[];
  maxFollowUps: number;
  decision?: FollowUpDecisionInput | null;
}) {
  return stabilizeFollowUpDecisionWithMeta(input).decision;
}
