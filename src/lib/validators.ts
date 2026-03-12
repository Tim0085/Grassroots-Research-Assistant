import { z } from "zod";

const respondentFieldTypeSchema = z.enum(["TEXT", "TEXTAREA", "NUMBER", "SELECT"]);
const questionTypeSchema = z.enum(["OPEN", "SINGLE", "MULTI"]);

export const registerSchema = z.object({
  name: z.string().trim().min(2, "\u59d3\u540d\u81f3\u5c11\u9700\u8981 2 \u4e2a\u5b57\u7b26"),
  email: z.string().trim().email("\u8bf7\u8f93\u5165\u6709\u6548\u7684\u90ae\u7bb1\u5730\u5740"),
  password: z.string().min(6, "\u5bc6\u7801\u81f3\u5c11\u9700\u8981 6 \u4f4d"),
});

export const loginSchema = z.object({
  email: z.string().trim().email("\u8bf7\u8f93\u5165\u6709\u6548\u7684\u90ae\u7bb1\u5730\u5740"),
  password: z.string().min(6, "\u5bc6\u7801\u81f3\u5c11\u9700\u8981 6 \u4f4d"),
});

export const respondentFieldSchema = z.object({
  key: z.string().trim().min(1, "\u5b57\u6bb5 Key \u4e0d\u80fd\u4e3a\u7a7a"),
  label: z.string().trim().min(1, "\u8bf7\u586b\u5199\u5b57\u6bb5\u540d\u79f0"),
  type: respondentFieldTypeSchema,
  required: z.boolean().default(false),
  placeholder: z.string().trim().optional().nullable(),
  options: z.array(z.string().trim().min(1)).default([]),
});

export const projectQuestionSchema = z
  .object({
    id: z.string().trim().optional(),
    text: z.string().trim().min(1, "\u8bf7\u586b\u5199\u95ee\u9898\u5185\u5bb9"),
    questionType: questionTypeSchema.default("OPEN"),
    aiHint: z.string().trim().optional().nullable(),
    imageUrl: z.string().trim().optional().nullable(),
    options: z.array(z.string().trim().min(1)).default([]),
  })
  .superRefine((value, context) => {
    if (value.questionType !== "OPEN" && value.options.length < 2) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "\u9009\u9879\u9898\u81f3\u5c11\u9700\u8981 2 \u4e2a\u9009\u9879",
        path: ["options"],
      });
    }
  });

export const projectPayloadSchema = z.object({
  name: z.string().trim().min(2, "\u9879\u76ee\u540d\u79f0\u81f3\u5c11\u9700\u8981 2 \u4e2a\u5b57\u7b26"),
  objective: z.string().trim().min(8, "\u8bf7\u586b\u5199\u66f4\u5b8c\u6574\u7684\u7814\u7a76\u76ee\u6807"),
  background: z.string().trim().min(8, "\u8bf7\u586b\u5199\u66f4\u5b8c\u6574\u7684\u8bbf\u8c08\u80cc\u666f"),
  interviewerPrompt: z.string().trim().min(8, "\u8bf7\u586b\u5199\u66f4\u5b8c\u6574\u7684\u63d0\u95ee\u63d0\u793a\u8bcd"),
  introText: z.string().trim().min(4, "\u8bf7\u586b\u5199\u5f00\u573a\u8bf4\u660e"),
  consentText: z.string().trim().min(4, "\u8bf7\u586b\u5199\u540c\u610f\u63d0\u793a"),
  closingText: z.string().trim().min(2, "\u8bf7\u586b\u5199\u7ed3\u675f\u8bed"),
  saveInterviewAudio: z.boolean().default(false),
  status: z.enum(["DRAFT", "PUBLISHED"]).default("DRAFT"),
  maxFollowUpsPerQuestion: z.coerce.number().int().min(0).max(2),
  questions: z.array(projectQuestionSchema).min(1, "\u81f3\u5c11\u9700\u8981 1 \u4e2a\u4e3b\u95ee\u9898"),
  respondentFields: z.array(respondentFieldSchema).default([]),
});

export const shareLinkCreateSchema = z.object({
  label: z.string().trim().optional().nullable(),
  expiresAt: z.string().trim().optional().nullable(),
  maxSessions: z.coerce.number().int().positive().optional().nullable(),
});

export const shareLinkUpdateSchema = z.object({
  label: z.string().trim().optional().nullable(),
  isActive: z.boolean(),
  expiresAt: z.string().trim().optional().nullable(),
  maxSessions: z.coerce.number().int().positive().optional().nullable(),
});

export const startSessionSchema = z.object({
  shareCode: z.string().trim().min(1),
  respondentName: z.string().trim().optional().nullable(),
  respondentMeta: z.record(z.string(), z.string()).default({}),
});

export const endSessionSchema = z.object({
  sessionToken: z.string().trim().min(1),
});

export const submitTurnSchema = z
  .object({
    sessionToken: z.string().trim().min(1),
    answerText: z.string().trim().optional().nullable(),
    selectedOptions: z.array(z.string().trim().min(1)).default([]),
    audioAssetId: z.string().trim().optional().nullable(),
  })
  .superRefine((value, context) => {
    if (!value.answerText?.trim() && value.selectedOptions.length === 0) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "\u8bf7\u5148\u8f93\u5165\u56de\u7b54\u6216\u9009\u62e9\u9009\u9879",
        path: ["answerText"],
      });
    }
  });

export const userAdminUpdateSchema = z.object({
  role: z.enum(["ADMIN", "MEMBER"]),
  isDisabled: z.boolean(),
});

const nullableString = z.string().trim().optional().nullable();

const doubaoIntegrationSchema = z.object({
  provider: z.literal("DOUBAO"),
  isEnabled: z.boolean(),
  baseUrl: nullableString,
  modelOrEndpoint: nullableString,
  apiKey: nullableString,
});

const doubaoIntegrationTestSchema = doubaoIntegrationSchema.omit({ isEnabled: true }).extend({
  isEnabled: z.boolean().optional(),
  prompt: z.string().trim().max(200, "测试提示词不能超过 200 个字符").optional().nullable(),
});

const xfyunIntegrationSchema = z.object({
  provider: z.literal("TENCENT_SPEECH"),
  isEnabled: z.boolean(),
  appId: nullableString,
  secretId: nullableString,
  secretKey: nullableString,
  region: nullableString,
  asrEngineModel: nullableString,
  ttsVoiceType: z.coerce.number().int().positive().optional().nullable(),
  ttsSpeed: z.coerce.number().min(0.5).max(2).optional().nullable(),
  ttsSampleRate: z.coerce.number().int().positive().optional().nullable(),
  testMode: z.enum(["asr", "tts"]).optional().nullable(),
  text: nullableString,
});

export const integrationConfigSchema = z.discriminatedUnion("provider", [
  doubaoIntegrationSchema,
  xfyunIntegrationSchema.omit({ testMode: true, text: true }),
]);

export const integrationTestSchema = z.discriminatedUnion("provider", [
  doubaoIntegrationTestSchema,
  xfyunIntegrationSchema.omit({ isEnabled: true }).extend({ isEnabled: z.boolean().optional() }),
]);

export type ProjectPayload = z.infer<typeof projectPayloadSchema>;
export type StartSessionPayload = z.infer<typeof startSessionSchema>;
export type SubmitTurnPayload = z.infer<typeof submitTurnSchema>;
export type IntegrationConfigPayload = z.infer<typeof integrationConfigSchema>;
export type IntegrationTestPayload = z.infer<typeof integrationTestSchema>;
