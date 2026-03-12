import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { normalizeKey } from "@/lib/utils";
import { projectPayloadSchema } from "@/lib/validators";

function prepareFields(
  respondentFields: Array<{
    key: string;
    label: string;
    type: "TEXT" | "TEXTAREA" | "NUMBER" | "SELECT";
    required: boolean;
    placeholder?: string | null;
    options: string[];
  }>,
) {
  const seen = new Set<string>();

  return respondentFields.map((field, index) => {
    let key = normalizeKey(field.key || field.label || `field_${index + 1}`) || `field_${index + 1}`;
    while (seen.has(key)) {
      key = `${key}_${index + 1}`;
    }
    seen.add(key);

    return {
      key,
      label: field.label.trim(),
      type: field.type,
      required: field.required,
      placeholder: field.placeholder?.trim() || null,
      optionsJson: JSON.stringify(field.options ?? []),
      order: index,
    };
  });
}

function prepareQuestions(
  questions: Array<{
    text: string;
    questionType: "OPEN" | "SINGLE" | "MULTI";
    aiHint?: string | null;
    imageUrl?: string | null;
    options: string[];
  }>,
) {
  return questions.map((question, index) => ({
    text: question.text.trim(),
    order: index,
    questionType: question.questionType,
    aiHint: question.aiHint?.trim() || null,
    imageUrl: question.imageUrl?.trim() || null,
    optionsJson: JSON.stringify(question.options.filter(Boolean)),
  }));
}

export async function GET() {
  await requireUser();

  const projects = await prisma.project.findMany({
    include: {
      questions: { orderBy: { order: "asc" } },
      respondentFields: { orderBy: { order: "asc" } },
    },
    orderBy: { updatedAt: "desc" },
  });

  return jsonOk({ projects });
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const parsed = projectPayloadSchema.safeParse(body);

    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "参数有误");
    }

    const payload = parsed.data;
    const project = await prisma.project.create({
      data: {
        name: payload.name,
        objective: payload.objective,
        background: payload.background,
        interviewerPrompt: payload.interviewerPrompt,
        introText: payload.introText,
        consentText: payload.consentText,
        closingText: payload.closingText,
        saveInterviewAudio: payload.saveInterviewAudio,
        status: payload.status,
        maxFollowUpsPerQuestion: payload.maxFollowUpsPerQuestion,
        createdById: user.id,
        questions: { create: prepareQuestions(payload.questions) },
        respondentFields: { create: prepareFields(payload.respondentFields) },
      },
    });

    return jsonOk({ project }, 201);
  } catch {
    return jsonError("创建项目失败", 500);
  }
}
