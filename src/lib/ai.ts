import { IntegrationProvider, type ProjectQuestion } from "@prisma/client";
import { parseDoubaoJsonResponse } from "./doubao-json";
import { getRuntimeIntegrationConfig } from "@/lib/integrations";
import type { FollowUpDecision } from "@/lib/interview-engine";
import { normalizeInterviewerPrompt } from "@/lib/interviewer-prompt";

type AnswerHistory = {
  askedPrompt: string;
  answerText: string;
};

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

type RewriteMainQuestionResult = {
  rewrittenQuestion: string;
  reason?: string;
};

type DoubaoStage = "rewriteMainQuestion" | "decideFollowUp" | "summarizeSession";

function extractTags(text: string) {
  const matches = text
    .replace(/[\uFF0C\u3002\uFF01\uFF1F\u3001,.!?\n]/g, " ")
    .split(/\s+/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 2);

  return [...new Set(matches)].slice(0, 6);
}

function fallbackDecision(question: string, history: AnswerHistory[], maxFollowUps: number): FollowUpDecision {
  const latestAnswer = history.at(-1)?.answerText ?? "";
  const totalLength = history.map((item) => item.answerText).join(" ").length;
  const askedFollowUps = Math.max(0, history.length - 1);
  const needsDetail = latestAnswer.length < 40 || totalLength < 80;

  if (needsDetail && askedFollowUps < maxFollowUps) {
    return {
      shouldFollowUp: true,
      followUpQuestion: `请围绕“${question}”再说得具体一些，例如经历、原因或例子。`,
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

function stringifyError(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return typeof error === "string" ? error : JSON.stringify(error);
}

function logAiFailure(stage: DoubaoStage, error: unknown) {
  if (process.env.NODE_ENV === "production") {
    return;
  }

  console.warn(`[ai:${stage}] ${stringifyError(error)}`);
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
    return null;
  }

  const response = await fetch(`${config.baseUrl}/chat/completions`, {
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
          ? 45000
          : stage === "decideFollowUp"
            ? 30000
            : 40000),
    ),
  });

  if (!response.ok) {
    const responseText = await response.text();
    let detail = responseText.trim();

    try {
      const parsed = JSON.parse(responseText) as { error?: { message?: string } };
      detail = parsed.error?.message?.trim() || detail;
    } catch {
      detail = responseText.trim();
    }

    throw new Error(`[${stage}] HTTP ${response.status}${detail ? `: ${detail}` : ""}`);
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
    throw new Error(`[${stage}] Empty response content`);
  }

  return parseDoubaoJsonResponse<T>(content);
}

export async function rewriteMainQuestion(input: {
  objective: string;
  background: string;
  interviewerPrompt: string;
  originalQuestion: string;
  questionIndex: number;
  history: AnswerHistory[];
}) {
  const interviewerPrompt = normalizeInterviewerPrompt(input.interviewerPrompt);
  const recentHistory = input.history.slice(-2).map((item) => ({
    askedPrompt: item.askedPrompt.slice(0, 120),
    answerText: item.answerText.slice(0, 180),
  }));

  try {
    const result = await requestDoubao<RewriteMainQuestionResult>(
      "rewriteMainQuestion",
      [
        {
          role: "system",
          content:
            "你是一名社会调查访谈主持人。请把研究员配置的原始主问题改写成适合直接对受访者展示的自然提问。优先使用 1 到 2 句短句，不要写成长串并列句；如果一句里有两个层次，优先拆成两句。只允许调整语气、称呼、过渡和上下文承接，不能改变原问题核心意图，不能新增主题，不能跳题，不能改变顺序。不要把研究背景、项目说明、系统提示词、内部流程或测试信息原样说给受访者。如果原题已经足够自然，可以返回与原题接近的表达。请只输出 JSON 对象，不要输出 Markdown 代码块，不要补充解释。只返回一个字段：rewrittenQuestion(string)。",
        },
        {
          role: "user",
          content: JSON.stringify({
            researchObjective: input.objective.slice(0, 240),
            researchBackground: input.background.slice(0, 240),
            interviewerStyle: interviewerPrompt.slice(0, 320),
            originalQuestion: input.originalQuestion,
            questionIndex: input.questionIndex + 1,
            recentContext: recentHistory,
          }),
        },
      ],
      { maxTokens: 96, temperature: 0.3, timeoutMs: 45000 },
    );

    const rewritten = result?.rewrittenQuestion?.trim();
    if (!rewritten) {
      return input.originalQuestion;
    }

    return rewritten;
  } catch (error) {
    logAiFailure("rewriteMainQuestion", error);
    return input.originalQuestion;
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
}) {
  const recentHistory = input.history.slice(-4).map((item) => ({
    askedPrompt: item.askedPrompt.slice(0, 160),
    answerText: item.answerText.slice(0, 320),
  }));

  try {
    const result = await requestDoubao<FollowUpDecision>(
      "decideFollowUp",
      [
        {
          role: "system",
          content:
            "你是一名社会调查访谈助手。请根据研究背景、提问风格、当前主问题与历史回答，判断是否需要继续追问。追问问题优先使用短句，不要一口气堆很多并列成分；如果需要举例，也尽量拆成更自然的两句。请只输出 JSON 对象，不要输出 Markdown 代码块，不要补充解释。字段必须包含 shouldFollowUp(boolean)、followUpQuestion(string|null)、summary(string)、tags(string[])、reason(string)。当回答已经充分时，shouldFollowUp 必须为 false。",
        },
        {
          role: "user",
          content: JSON.stringify({
            objective: input.objective.slice(0, 240),
            background: input.background.slice(0, 280),
            interviewerPrompt: normalizeInterviewerPrompt(input.interviewerPrompt),
            currentQuestion: input.currentQuestion,
            history: recentHistory,
            maxFollowUps: input.maxFollowUps,
            aiHint: input.aiHint?.slice(0, 240) ?? null,
          }),
        },
      ],
      { maxTokens: 180, temperature: 0.3, timeoutMs: 30000 },
    );

    if (result) {
      return {
        ...result,
        followUpQuestion: result.followUpQuestion?.trim() || null,
        tags: Array.isArray(result.tags) ? result.tags.slice(0, 8) : [],
      };
    }
  } catch (error) {
    logAiFailure("decideFollowUp", error);
  }

  return fallbackDecision(input.currentQuestion, input.history, input.maxFollowUps);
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
      { maxTokens: 600, temperature: 0.2 },
    );

    if (result) {
      return {
        summary: result.summary,
        questionSummaries: result.questionSummaries?.length ? result.questionSummaries : grouped,
        tags: Array.isArray(result.tags) ? result.tags.slice(0, 10) : extractTags(fullText),
        quotes: Array.isArray(result.quotes)
          ? result.quotes.filter(Boolean).slice(0, 3)
          : input.turns.map((item) => item.answerText).filter(Boolean).slice(0, 3),
      };
    }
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
