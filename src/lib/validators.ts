import { z } from "zod";

const respondentFieldTypeSchema = z.enum(["TEXT", "TEXTAREA", "NUMBER", "SELECT"]);
const questionTypeSchema = z.enum(["OPEN", "SINGLE", "MULTI"]);
const workspaceMemberRoleSchema = z.enum(["LEAD", "MEMBER"]);

export const registerSchema = z.object({
  name: z.string().trim().min(2, "姓名至少需要 2 个字符"),
  email: z.string().trim().email("请输入有效的邮箱地址"),
  password: z.string().min(6, "密码至少需要 6 位"),
});

export const loginSchema = z.object({
  email: z.string().trim().email("请输入有效的邮箱地址"),
  password: z.string().min(6, "密码至少需要 6 位"),
});

export const respondentFieldSchema = z.object({
  key: z.string().trim().min(1, "字段 Key 不能为空"),
  label: z.string().trim().min(1, "请填写字段名称"),
  type: respondentFieldTypeSchema,
  required: z.boolean().default(false),
  placeholder: z.string().trim().optional().nullable(),
  options: z.array(z.string().trim().min(1)).default([]),
});

export const projectQuestionSchema = z
  .object({
    id: z.string().trim().optional(),
    text: z.string().trim().min(1, "请填写问题内容"),
    questionType: questionTypeSchema.default("OPEN"),
    aiHint: z.string().trim().optional().nullable(),
    imageUrl: z.string().trim().optional().nullable(),
    options: z.array(z.string().trim().min(1)).default([]),
  })
  .superRefine((value, context) => {
    if (value.questionType !== "OPEN" && value.options.length < 2) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "选项题至少需要 2 个选项",
        path: ["options"],
      });
    }
  });

export const projectPayloadSchema = z.object({
  workspaceId: z.string().trim().optional().nullable(),
  name: z.string().trim().min(2, "项目名称至少需要 2 个字符"),
  objective: z.string().trim().min(8, "请填写更完整的研究目标"),
  background: z.string().trim().min(8, "请填写更完整的访谈背景"),
  interviewerPrompt: z.string().trim().min(8, "请填写更完整的提问提示词"),
  introText: z.string().trim().min(4, "请填写开场说明"),
  consentText: z.string().trim().min(4, "请填写同意提示"),
  closingText: z.string().trim().min(2, "请填写结束语"),
  saveInterviewAudio: z.boolean().default(false),
  status: z.enum(["DRAFT", "PUBLISHED"]).default("DRAFT"),
  maxFollowUpsPerQuestion: z.coerce.number().int().min(0).max(2),
  questions: z.array(projectQuestionSchema).min(1, "至少需要 1 个主问题"),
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
        message: "请先输入回答或选择选项",
        path: ["answerText"],
      });
    }
  });

export const userAdminUpdateSchema = z.object({
  role: z.enum(["ADMIN", "MEMBER"]),
  isDisabled: z.boolean(),
});

export const workspaceCreateSchema = z.object({
  name: z.string().trim().min(2, "工作空间名称至少需要 2 个字符"),
});

export const workspaceAdminUpdateSchema = z
  .object({
    action: z.enum(["rename", "archive", "restore"]),
    name: z.string().trim().optional().nullable(),
  })
  .superRefine((value, context) => {
    if (value.action === "rename" && !value.name?.trim()) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "请填写新的工作空间名称",
        path: ["name"],
      });
    }
  });

export const workspaceActiveSchema = z.object({
  workspaceId: z.string().trim().min(1, "请先选择工作空间"),
});

export const workspaceMembershipCreateSchema = z.object({
  email: z.string().trim().email("请输入有效的邮箱地址"),
  role: workspaceMemberRoleSchema.default("MEMBER"),
});

export const workspaceMembershipUpdateSchema = z.object({
  role: workspaceMemberRoleSchema,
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
