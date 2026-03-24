import { IntegrationProvider, type ProjectQuestion } from "@prisma/client";
import { parseDoubaoJsonResponse } from "./doubao-json";
import {
  stabilizeFollowUpDecision,
  stabilizeFollowUpDecisionWithMeta,
  type AnswerHistory,
} from "./follow-up-decision";
import { getRuntimeIntegrationConfig } from "@/lib/integrations";
import type { FollowUpDecision } from "@/lib/interview-engine";
import { normalizeInterviewerPrompt } from "@/lib/interviewer-prompt";

const LIVE_REWRITE_TIMEOUT_MS = 5_800;
const LIVE_FOLLOW_UP_TIMEOUT_MS = 5_800;
const ASYNC_SUMMARY_TIMEOUT_MS = 12_000;

const LIVE_OBJECTIVE_LIMIT = 220;
const LIVE_BACKGROUND_LIMIT = 720;
const LIVE_INTERVIEWER_PROMPT_LIMIT = 720;
const LIVE_AI_HINT_LIMIT = 260;
const LIVE_QUESTION_LIMIT = 240;
const LIVE_ASKED_PROMPT_LIMIT = 160;
const LIVE_ANSWER_LIMIT = 260;

type SessionAnalysis = {
  summary: string;
  questionSummaries: Array<{
    question: string;
    summary: string;
    tags: string[];
  }>;
  tags: string[];
  quotes: string[];
};

type RewriteMainQuestionPayload = {
  rewrittenQuestion: string;
  reason?: string;
};

type FollowUpDecisionPayload = Pick<FollowUpDecision, "shouldFollowUp" | "followUpQuestion"> &
  Partial<Pick<FollowUpDecision, "summary" | "tags" | "reason">>;

type DoubaoStage = "rewriteMainQuestion" | "decideFollowUp" | "summarizeSession";
type AiRequestErrorKind = "unavailable" | "timeout" | "error";

export type LiveAiProvider = "DOUBAO" | "fallback";
export type LiveRewriteSource = "model" | "fallback";
export type LiveFollowUpSource = "model" | "fallback-timeout" | "fallback-unavailable" | "fallback-guardrail";

export type RewriteMainQuestionOutput = {
  rewrittenQuestion: string;
  provider: LiveAiProvider;
  source: LiveRewriteSource;
  warning: string | null;
};

export type DecideFollowUpOutput = {
  decision: FollowUpDecision;
  provider: LiveAiProvider;
  source: LiveFollowUpSource;
  warning: string | null;
};

class AiRequestError extends Error {
  constructor(
    readonly stage: DoubaoStage,
    readonly kind: AiRequestErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "AiRequestError";
  }
}

function clipText(value: string | null | undefined, limit: number) {
  return value?.trim().slice(0, limit) ?? "";
}

function buildLiveHistory(history: AnswerHistory[], limit = 2) {
  return history.slice(-limit).map((item) => ({
    askedPrompt: clipText(item.askedPrompt, LIVE_ASKED_PROMPT_LIMIT),
    answerText: clipText(item.answerText, LIVE_ANSWER_LIMIT),
  }));
}

function buildLiveProjectContext(input: {
  objective: string;
  background: string;
  interviewerPrompt: string;
  aiHint?: string | null;
}) {
  return {
    objective: clipText(input.objective, LIVE_OBJECTIVE_LIMIT),
    background: clipText(input.background, LIVE_BACKGROUND_LIMIT),
    interviewerPrompt: clipText(normalizeInterviewerPrompt(input.interviewerPrompt), LIVE_INTERVIEWER_PROMPT_LIMIT),
    aiHint: clipText(input.aiHint, LIVE_AI_HINT_LIMIT) || null,
  };
}

function extractTags(text: string) {
  const matches = text
    .replace(/[\uFF0C\u3002\uFF01\uFF1F\u3001,.!?\n]/g, " ")
    .split(/\s+/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 2);

  return [...new Set(matches)].slice(0, 6);
}

function stringifyError(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return typeof error === "string" ? error : JSON.stringify(error);
}

function logAiFailure(stage: DoubaoStage, error: unknown) {
  console.warn(`[ai:${stage}] ${stringifyError(error)}`);
}

function isAbortLikeError(error: unknown) {
  return (
    (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) ||
    stringifyError(error).toLowerCase().includes("aborted")
  );
}

function normalizeRequestError(stage: DoubaoStage, error: unknown) {
  if (error instanceof AiRequestError) {
    return error;
  }

  if (isAbortLikeError(error)) {
    return new AiRequestError(stage, "timeout", `[${stage}] request timed out`);
  }

  return new AiRequestError(stage, "error", `[${stage}] ${stringifyError(error)}`);
}

async function requestDoubao<T extends object>(
  stage: DoubaoStage,
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  options?: { maxTokens?: number; temperature?: number; timeoutMs?: number },
) {
  const config = await getRuntimeIntegrationConfig(IntegrationProvider.DOUBAO);

  if (
    config.provider !== "DOUBAO" ||
    !config.isEnabled ||
    !config.baseUrl ||
    !config.modelOrEndpoint ||
    !config.apiKey
  ) {
    throw new AiRequestError(stage, "unavailable", `[${stage}] Doubao runtime unavailable`);
  }

  let response: Response;

  try {
    response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.modelOrEndpoint,
        temperature: options?.temperature ?? 0.3,
        max_tokens: options?.maxTokens ?? 256,
        messages,
      }),
      signal: AbortSignal.timeout(
        options?.timeoutMs ??
          (stage === "rewriteMainQuestion"
            ? LIVE_REWRITE_TIMEOUT_MS
            : stage === "decideFollowUp"
              ? LIVE_FOLLOW_UP_TIMEOUT_MS
              : ASYNC_SUMMARY_TIMEOUT_MS),
      ),
    });
  } catch (error) {
    throw normalizeRequestError(stage, error);
  }

  if (!response.ok) {
    const responseText = await response.text();
    let detail = responseText.trim();

    try {
      const parsed = JSON.parse(responseText) as { error?: { message?: string } };
      detail = parsed.error?.message?.trim() || detail;
    } catch {}

    throw new AiRequestError(stage, "error", `[${stage}] HTTP ${response.status}${detail ? `: ${detail}` : ""}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{
      message?: {
        content?: string;
      };
    }>;
  };

  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new AiRequestError(stage, "error", `[${stage}] Empty response content`);
  }

  try {
    return parseDoubaoJsonResponse<T>(content);
  } catch (error) {
    throw new AiRequestError(stage, "error", `[${stage}] ${stringifyError(error)}`);
  }
}

export async function rewriteMainQuestion(input: {
  objective: string;
  background: string;
  interviewerPrompt: string;
  originalQuestion: string;
  questionIndex: number;
  history: AnswerHistory[];
  aiHint?: string | null;
}): Promise<RewriteMainQuestionOutput> {
  const projectContext = buildLiveProjectContext(input);
  const recentHistory = buildLiveHistory(input.history, 2);

  try {
    const result = await requestDoubao<RewriteMainQuestionPayload>(
      "rewriteMainQuestion",
      [
        {
          role: "system",
          content:
            "你只负责把原始主问题改写成最终展示给受访者的自然提问。请优先遵循 projectBackground、interviewerStyle 和 aiHint 里的访谈风格，但不能改变原问题的核心意图、顺序和研究范围。允许补少量自然承接，让语气更像真人主持人；不要机械复述系统说明，不要输出研究备注，不要写成长串并列句。只输出 JSON 对象，不要输出 Markdown。字段只允许包含 rewrittenQuestion(string)。",
        },
        {
          role: "user",
          content: JSON.stringify({
            projectObjective: projectContext.objective,
            projectBackground: projectContext.background,
            interviewerStyle: projectContext.interviewerPrompt,
            aiHint: projectContext.aiHint,
            originalQuestion: clipText(input.originalQuestion, LIVE_QUESTION_LIMIT),
            questionIndex: input.questionIndex + 1,
            recentContext: recentHistory,
          }),
        },
      ],
      { maxTokens: 120, temperature: 0.35, timeoutMs: LIVE_REWRITE_TIMEOUT_MS },
    );

    const rewritten = result?.rewrittenQuestion?.trim();
    if (!rewritten) {
      return {
        rewrittenQuestion: input.originalQuestion,
        provider: "fallback",
        source: "fallback",
        warning: "[rewriteMainQuestion] Empty rewrittenQuestion",
      };
    }

    return {
      rewrittenQuestion: rewritten,
      provider: "DOUBAO",
      source: "model",
      warning: null,
    };
  } catch (error) {
    logAiFailure("rewriteMainQuestion", error);
    return {
      rewrittenQuestion: input.originalQuestion,
      provider: "fallback",
      source: "fallback",
      warning: stringifyError(error),
    };
  }
}

export async function decideFollowUp(input: {
  objective: string;
  background: string;
  interviewerPrompt: string;
  currentQuestion: string;
  history: AnswerHistory[];
  maxFollowUps: number;
  aiHint?: string | null;
}): Promise<DecideFollowUpOutput> {
  const recentHistory = buildLiveHistory(input.history, 3);
  const projectContext = buildLiveProjectContext(input);

  try {
    const result = await requestDoubao<FollowUpDecisionPayload>(
      "decideFollowUp",
      [
        {
          role: "system",
          content:
            "你只负责判断当前回答是否还需要继续追问，并在必要时生成一句自然追问。请优先遵循 projectBackground、interviewerStyle 和 aiHint 里的主持风格。只有在回答明显过短、拒答、含糊不清，或缺少关键细节时才继续追问；回答已经充分时，直接进入下一题。追问要像真人主持人顺着聊天往下问，避免机械引用整句原题，避免模板腔。只输出 JSON 对象，不要输出 Markdown。字段只允许包含 shouldFollowUp(boolean) 和 followUpQuestion(string|null)。",
        },
        {
          role: "user",
          content: JSON.stringify({
            projectObjective: projectContext.objective,
            projectBackground: projectContext.background,
            interviewerStyle: projectContext.interviewerPrompt,
            aiHint: projectContext.aiHint,
            currentQuestion: clipText(input.currentQuestion, LIVE_QUESTION_LIMIT),
            recentContext: recentHistory,
            maxFollowUps: input.maxFollowUps,
          }),
        },
      ],
      { maxTokens: 120, temperature: 0.35, timeoutMs: LIVE_FOLLOW_UP_TIMEOUT_MS },
    );

    const stabilized = stabilizeFollowUpDecisionWithMeta({
      question: input.currentQuestion,
      history: input.history,
      maxFollowUps: input.maxFollowUps,
      decision: result,
    });

    if (stabilized.source === "model") {
      return {
        decision: stabilized.decision,
        provider: "DOUBAO",
        source: "model",
        warning: null,
      };
    }

    return {
      decision: stabilized.decision,
      provider: "fallback",
      source: "fallback-guardrail",
      warning: "[decideFollowUp] Model output required local guardrail adjustment",
    };
  } catch (error) {
    logAiFailure("decideFollowUp", error);

    const normalizedError = normalizeRequestError("decideFollowUp", error);
    const fallbackDecision = stabilizeFollowUpDecision({
      question: input.currentQuestion,
      history: input.history,
      maxFollowUps: input.maxFollowUps,
    });

    return {
      decision: fallbackDecision,
      provider: "fallback",
      source:
        normalizedError.kind === "timeout"
          ? "fallback-timeout"
          : normalizedError.kind === "unavailable"
            ? "fallback-unavailable"
            : "fallback-guardrail",
      warning: normalizedError.message,
    };
  }
}

export async function summarizeSession(input: {
  objective: string;
  background: string;
  questions: ProjectQuestion[];
  turns: Array<{ questionIndex: number; askedPrompt: string; answerText: string }>;
}): Promise<SessionAnalysis> {
  const grouped = input.questions.map((question) => {
    const turns = input.turns.filter((item) => item.questionIndex === question.order);
    const merged = turns.map((item) => item.answerText).join(" ");

    return {
      question: question.text,
      summary: merged ? merged.slice(0, 140) : "该题暂无回答。",
      tags: extractTags(merged),
    };
  });

  const fullText = input.turns.map((item) => item.answerText).join(" ");

  try {
    const result = await requestDoubao<SessionAnalysis>(
      "summarizeSession",
      [
        {
          role: "system",
          content:
            "你是一名研究助理。请只输出 JSON 对象，不要输出 Markdown 代码块，不要补充解释。字段必须包含 summary(string)、questionSummaries(array)、tags(array)、quotes(array)。questionSummaries 的每项必须包含 question、summary、tags。",
        },
        {
          role: "user",
          content: JSON.stringify({
            objective: input.objective,
            background: input.background,
            questions: input.questions,
            turns: input.turns,
          }),
        },
      ],
      { maxTokens: 600, temperature: 0.2, timeoutMs: ASYNC_SUMMARY_TIMEOUT_MS },
    );

    return {
      summary: result.summary,
      questionSummaries: result.questionSummaries?.length ? result.questionSummaries : grouped,
      tags: Array.isArray(result.tags) ? result.tags.slice(0, 10) : extractTags(fullText),
      quotes: Array.isArray(result.quotes)
        ? result.quotes.filter(Boolean).slice(0, 3)
        : input.turns.map((item) => item.answerText).filter(Boolean).slice(0, 3),
    };
  } catch (error) {
    logAiFailure("summarizeSession", error);
  }

  return {
    summary: fullText.slice(0, 200) || "当前还没有可用于摘要的回答内容。",
    questionSummaries: grouped,
    tags: extractTags(fullText),
    quotes: input.turns.map((item) => item.answerText).filter(Boolean).slice(0, 3),
  };
}
