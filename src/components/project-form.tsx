"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImagePlus, Plus, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { AdaptivePreviewImage } from "@/components/adaptive-preview-image";
import { ModalPortal } from "@/components/modal-portal";
import { normalizeKey } from "@/lib/utils";
import { DEFAULT_INTERVIEWER_PROMPT, INTERVIEWER_PROMPT_PRESETS } from "@/lib/interviewer-prompt";

export type FieldType = "TEXT" | "TEXTAREA" | "NUMBER" | "SELECT";
export type QuestionType = "OPEN" | "SINGLE" | "MULTI";

export type EditableField = {
  key: string;
  label: string;
  type: FieldType;
  required: boolean;
  placeholder: string;
  optionsText: string;
};

export type EditableQuestion = {
  id?: string;
  text: string;
  questionType: QuestionType;
  aiHint: string;
  imageUrl: string;
  options: string[];
};

export type ProjectEditorState = {
  id?: string;
  name: string;
  objective: string;
  background: string;
  interviewerPrompt: string;
  introText: string;
  consentText: string;
  closingText: string;
  saveInterviewAudio: boolean;
  status: "DRAFT" | "PUBLISHED";
  maxFollowUpsPerQuestion: number;
  questions: EditableQuestion[];
  respondentFields: EditableField[];
};

type ProjectFormProps = {
  initialValue?: ProjectEditorState;
  mode?: "create" | "edit";
  embedded?: boolean;
};

type QuestionModalState = {
  index: number | null;
  text: string;
  questionType: QuestionType;
  aiHint: string;
  imageUrl: string;
  optionsText: string;
};

const text = {
  intro: "\u60a8\u597d\uff0c\u611f\u8c22\u60a8\u53c2\u4e0e\u672c\u6b21\u8bbf\u8c08\uff0c\u8bf7\u6839\u636e\u771f\u5b9e\u60c5\u51b5\u4f5c\u7b54\u3002",
  consent: "\u6211\u5df2\u77e5\u6653\u672c\u6b21\u8bbf\u8c08\u4ec5\u7528\u4e8e\u7814\u7a76\u5206\u6790\uff0c\u5e76\u540c\u610f\u7ee7\u7eed\u3002",
  closing: "\u611f\u8c22\u60a8\u7684\u53c2\u4e0e\uff0c\u672c\u6b21\u8bbf\u8c08\u5df2\u7ed3\u675f\u3002",
  defaultQuestion: "\u8bf7\u5148\u7b80\u5355\u4ecb\u7ecd\u4e00\u4e0b\u60a8\u7684\u57fa\u672c\u60c5\u51b5\u3002",
  defaultHint: "\u5982\u679c\u56de\u7b54\u8f83\u77ed\uff0c\u53ef\u7ee7\u7eed\u8ffd\u95ee\u4e2a\u4eba\u80cc\u666f\u3001\u89d2\u8272\u548c\u751f\u6d3b\u60c5\u51b5\u3002",
  nameField: "\u59d3\u540d\u6216\u7f16\u53f7",
  optional: "\u53ef\u9009\u586b\u5199",
  uploadFailed: "\u56fe\u7247\u4e0a\u4f20\u5931\u8d25\u3002",
  networkFailed: "\u7f51\u7edc\u5f02\u5e38\uff0c\u6682\u65f6\u65e0\u6cd5\u4fdd\u5b58\u9879\u76ee\u6216\u4e0a\u4f20\u56fe\u7247\u3002",
  questionRequired: "\u8bf7\u5148\u586b\u5199\u95ee\u9898\u5185\u5bb9\u3002",
  optionsRequired: "\u5355\u9009\u9898\u548c\u591a\u9009\u9898\u81f3\u5c11\u9700\u8981 2 \u4e2a\u9009\u9879\u3002",
  saveFailed: "\u4fdd\u5b58\u9879\u76ee\u5931\u8d25\u3002",
  publishSuccess: "\u9879\u76ee\u53d1\u5e03\u6210\u529f\u3002",
  draftSuccess: "\u8349\u7a3f\u4fdd\u5b58\u6210\u529f\u3002",
  back: "\u2190 \u8fd4\u56de\u9879\u76ee\u5217\u8868",
  editBadge: "\u7f16\u8f91\u9879\u76ee",
  createBadge: "\u521b\u5efa\u9879\u76ee",
  editTitle: "\u9879\u76ee\u7f16\u8f91\u5668",
  createTitle: "\u521b\u5efa\u8bbf\u8c08\u9879\u76ee",
  pageEyebrow: "\u7814\u7a76\u914d\u7f6e",
  pageDesc: "\u5148\u5199\u6e05\u7814\u7a76\u76ee\u6807\u4e0e\u4e3b\u95ee\u9898\uff0c\u518d\u6309\u9700\u5c55\u5f00\u8bbf\u8c08\u8bed\u6c14\u3001\u5f00\u573a\u6587\u6848\u548c\u53d7\u8bbf\u8005\u524d\u7f6e\u4fe1\u606f\u3002",
  summaryBadge: "\u6838\u5fc3\u8bbe\u7f6e",
  summaryTitle: "\u9879\u76ee\u76ee\u6807\u4e0e\u4e3b\u95ee\u9898",
  summaryDesc: "\u5148\u5b9a\u4e49\u8fd9\u4e2a\u9879\u76ee\u8981\u95ee\u4ec0\u4e48\uff0c\u518d\u9010\u6b65\u8865\u5145\u8bbf\u8c08\u98ce\u683c\u4e0e\u6d41\u7a0b\u8bbe\u7f6e\u3002",
  projectName: "\u9879\u76ee\u540d\u79f0",
  maxFollowUps: "\u6bcf\u4e2a\u4e3b\u95ee\u9898\u6700\u5927\u8ffd\u95ee\u6b21\u6570",
  saveAudioLabel: "\u4fdd\u5b58\u53d7\u8bbf\u8005\u5f55\u97f3",
  saveAudioHelp: "\u5173\u95ed\u540e\uff0c\u8bbf\u8c08\u4e2d\u53ea\u4fdd\u7559\u5b9e\u65f6\u8f6c\u5199\u6587\u5b57\uff0c\u9ed8\u8ba4\u4e0d\u843d\u5e93\u5f55\u97f3\u6587\u4ef6\u3002",
  objective: "\u7814\u7a76\u76ee\u6807",
  background: "\u8bbf\u8c08\u80cc\u666f / \u7cfb\u7edf\u63d0\u793a\u8bcd",
  interviewerPromptLabel: "\u5927\u6a21\u578b\u63d0\u95ee\u63d0\u793a\u8bcd",
  interviewerPromptDesc: "\u7528\u4e8e\u6539\u5199\u4e3b\u95ee\u9898\u548c\u7edf\u4e00 AI \u8ffd\u95ee\u8bed\u6c14\uff0c\u4e0d\u6539\u53d8\u539f\u95ee\u9898\u7684\u6838\u5fc3\u610f\u56fe\u3002",
  interviewerPromptPresetsLabel: "\u63d0\u95ee\u98ce\u683c\u9884\u8bbe",
  interviewerPromptPresetsDesc: "\u70b9\u51fb\u4e0b\u65b9\u9884\u8bbe\u4f1a\u8ffd\u52a0\u5230\u5f53\u524d\u63d0\u95ee\u63d0\u793a\u8bcd\uff0c\u53ef\u4ee5\u53e0\u52a0\u591a\u4e2a\u98ce\u683c\u3002",
  resetPrompt: "\u6062\u590d\u9ed8\u8ba4",
  introText: "\u5f00\u573a\u8bf4\u660e",
  consentText: "\u540c\u610f\u63d0\u793a",
  closingText: "\u7ed3\u675f\u8bed",
  respondentBadge: "\u53d7\u8bbf\u8005\u524d\u7f6e\u4fe1\u606f",
  respondentTitle: "\u57fa\u7840\u4fe1\u606f\u5b57\u6bb5",
  respondentDesc: "\u8fd9\u4e9b\u5b57\u6bb5\u4f1a\u5728\u6b63\u5f0f\u5f00\u59cb\u8bbf\u8c08\u524d\u5c55\u793a\u7ed9\u53d7\u8bbf\u8005\u3002",
  respondentCollapsedEmpty: "\u5982\u679c\u9700\u8981\u5728\u8bbf\u8c08\u524d\u91c7\u96c6\u59d3\u540d\u3001\u5e74\u9f84\u3001\u8eab\u4efd\u7b49\u4fe1\u606f\uff0c\u53ef\u5728\u8fd9\u91cc\u914d\u7f6e\u3002",
  respondentCollapsedFilled: "\u5df2\u914d\u7f6e\u53d7\u8bbf\u8005\u57fa\u7840\u4fe1\u606f\u5b57\u6bb5\uff0c\u5c55\u5f00\u540e\u53ef\u7ee7\u7eed\u4fee\u6539\u3002",
  respondentExpand: "\u5c55\u5f00\u5b57\u6bb5\u914d\u7f6e",
  respondentCollapse: "\u6536\u8d77\u5b57\u6bb5\u914d\u7f6e",
  addField: "\u65b0\u589e\u5b57\u6bb5",
  fieldLabel: "\u5b57\u6bb5\u540d\u79f0",
  fieldKey: "\u5b57\u6bb5 Key",
  fieldType: "\u5b57\u6bb5\u7c7b\u578b",
  fieldPlaceholder: "\u5360\u4f4d\u63d0\u793a",
  singleLine: "\u5355\u884c\u6587\u672c",
  multiLine: "\u591a\u884c\u6587\u672c",
  number: "\u6570\u5b57",
  select: "\u4e0b\u62c9\u9009\u62e9",
  options: "\u9009\u9879",
  optionsPlaceholder: "\u6bcf\u884c\u4e00\u4e2a\u9009\u9879",
  required: "\u5fc5\u586b",
  remove: "\u5220\u9664",
  fieldConfirmBadge: "删除确认",
  fieldConfirmTitle: "确认删除这个字段吗？",
  fieldConfirmDesc: "删除后，这个受访者前置信息字段会从当前项目中移除，未保存的编辑也会一并丢弃。",
  fieldConfirmCancel: "先保留",
  fieldConfirmDelete: "确认删除",
  fieldFallbackLabel: "未命名字段",
  questionConfirmBadge: "删除确认",
  questionConfirmTitle: "确认删除这个主问题吗？",
  questionConfirmDesc: "删除后，这个主问题及其当前编辑内容会从项目中移除，请确认这不是误操作。",
  questionConfirmCancel: "先保留",
  questionConfirmDelete: "确认删除",
  questionFallbackLabel: "未命名问题",
  questionsBadge: "\u95ee\u9898\u5217\u8868",
  questionsTitle: "\u4e3b\u95ee\u9898\u5217\u8868",
  questionsDesc: "\u6309\u7814\u7a76\u987a\u5e8f\u914d\u7f6e\u4e3b\u95ee\u9898\uff1b\u5f00\u653e\u9898\u652f\u6301 AI \u8ffd\u95ee\uff0c\u9009\u9879\u9898\u9ed8\u8ba4\u76f4\u63a5\u8fdb\u5165\u4e0b\u4e00\u9898\u3002",
  advancedBadge: "\u9ad8\u7ea7\u8bbe\u7f6e",
  advancedTitle: "\u8bbf\u8c08\u8bed\u6c14\u4e0e\u6d41\u7a0b",
  advancedDesc: "\u8fd9\u91cc\u914d\u7f6e\u7814\u7a76\u80cc\u666f\u3001\u5927\u6a21\u578b\u63d0\u95ee\u63d0\u793a\u8bcd\u3001\u8ffd\u95ee\u8f6e\u6b21\u548c\u8bbf\u8c08\u5f00\u573a\u7ed3\u675f\u6587\u6848\u3002",
  advancedExpand: "\u5c55\u5f00\u9ad8\u7ea7\u8bbe\u7f6e",
  advancedCollapse: "\u6536\u8d77\u9ad8\u7ea7\u8bbe\u7f6e",
  addQuestion: "\u65b0\u589e\u95ee\u9898",
  questionNo: "\u95ee\u9898",
  edit: "\u7f16\u8f91",
  aiHint: "AI \u63d0\u793a\uff1a",
  cancel: "\u53d6\u6d88",
  saving: "\u4fdd\u5b58\u4e2d...",
  saveDraft: "\u4fdd\u5b58\u8349\u7a3f",
  createDraft: "\u521b\u5efa\u8349\u7a3f",
  publishing: "\u53d1\u5e03\u4e2d...",
  publishProject: "\u53d1\u5e03\u9879\u76ee",
  createAndPublish: "\u521b\u5efa\u5e76\u53d1\u5e03",
  modalBadge: "\u95ee\u9898\u7f16\u8f91",
  modalAddTitle: "\u65b0\u589e\u95ee\u9898",
  modalEditTitle: "\u7f16\u8f91\u95ee\u9898",
  questionText: "\u95ee\u9898\u6587\u672c",
  questionType: "\u95ee\u9898\u7c7b\u578b",
  open: "\u5f00\u653e\u9898",
  single: "\u5355\u9009\u9898",
  multi: "\u591a\u9009\u9898",
  internalHint: "AI \u63d0\u793a\uff08\u4ec5\u5185\u90e8\u53ef\u89c1\uff09",
  questionImage: "\u95ee\u9898\u914d\u56fe",
  imagePlaceholder: "\u53ef\u7c98\u8d34\u56fe\u7247\u5730\u5740\uff0c\u6216\u76f4\u63a5\u4e0a\u4f20\u56fe\u7247",
  uploading: "\u4e0a\u4f20\u4e2d...",
  uploadImage: "\u4e0a\u4f20\u56fe\u7247",
  previewAlt: "\u95ee\u9898\u9884\u89c8",
  saveQuestion: "\u4fdd\u5b58\u95ee\u9898",
  batchHint: "\u652f\u6301\u6279\u91cf\u65b0\u589e\uff1a\u6bcf\u884c\u8f93\u5165 1 \u4e2a\u95ee\u9898\uff0c\u4fdd\u5b58\u65f6\u4f1a\u81ea\u52a8\u62c6\u5206\u3002",
};

const blankField = (): EditableField => ({
  key: "",
  label: "",
  type: "TEXT",
  required: false,
  placeholder: "",
  optionsText: "",
});

const defaultState: ProjectEditorState = {
  name: "",
  objective: "",
  background: "",
  interviewerPrompt: DEFAULT_INTERVIEWER_PROMPT,
  introText: text.intro,
  consentText: text.consent,
  closingText: text.closing,
  saveInterviewAudio: false,
  status: "DRAFT",
  maxFollowUpsPerQuestion: 1,
  questions: [
    {
      text: text.defaultQuestion,
      questionType: "OPEN",
      aiHint: text.defaultHint,
      imageUrl: "",
      options: [],
    },
  ],
  respondentFields: [
    {
      key: "name",
      label: text.nameField,
      type: "TEXT",
      required: false,
      placeholder: text.optional,
      optionsText: "",
    },
  ],
};

function questionTypeLabel(type: QuestionType) {
  if (type === "OPEN") return text.open;
  if (type === "SINGLE") return text.single;
  return text.multi;
}

function createModalState(question?: EditableQuestion, index: number | null = null): QuestionModalState {
  return {
    index,
    text: question?.text ?? "",
    questionType: question?.questionType ?? "OPEN",
    aiHint: question?.aiHint ?? "",
    imageUrl: question?.imageUrl ?? "",
    optionsText: question?.options?.join("\n") ?? "",
  };
}

function splitOptions(value: string) {
  return value
    .split(/\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function splitQuestionLines(value: string) {
  return value
    .split(/\n+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function ProjectForm({ initialValue, mode = "create", embedded = false }: ProjectFormProps) {
  const router = useRouter();
  const isEditMode = mode === "edit" && Boolean(initialValue?.id);
  const [form, setForm] = useState<ProjectEditorState>(initialValue ?? defaultState);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [questionModal, setQuestionModal] = useState<QuestionModalState | null>(null);
  const [fieldPendingDeleteIndex, setFieldPendingDeleteIndex] = useState<number | null>(null);
  const [questionPendingDeleteIndex, setQuestionPendingDeleteIndex] = useState<number | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showRespondentFields, setShowRespondentFields] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fieldPendingDelete = fieldPendingDeleteIndex == null ? null : form.respondentFields[fieldPendingDeleteIndex] ?? null;
  const questionPendingDelete = questionPendingDeleteIndex == null ? null : form.questions[questionPendingDeleteIndex] ?? null;

  function updateField(index: number, patch: Partial<EditableField>) {
    setForm((current) => ({
      ...current,
      respondentFields: current.respondentFields.map((field, fieldIndex) =>
        fieldIndex === index ? { ...field, ...patch } : field,
      ),
    }));
  }

  function removeField(index: number) {
    setForm((current) => ({
      ...current,
      respondentFields: current.respondentFields.filter((_, fieldIndex) => fieldIndex !== index),
    }));
  }

  function confirmRemoveField() {
    if (fieldPendingDeleteIndex == null) {
      return;
    }

    removeField(fieldPendingDeleteIndex);
    setFieldPendingDeleteIndex(null);
  }

  function openNewQuestionModal() {
    setQuestionModal(createModalState());
    setError(null);
  }

  function openEditQuestionModal(index: number) {
    setQuestionModal(createModalState(form.questions[index], index));
    setError(null);
  }

  function removeQuestion(index: number) {
    setForm((current) => ({
      ...current,
      questions: current.questions.filter((_, questionIndex) => questionIndex !== index),
    }));
  }

  function confirmRemoveQuestion() {
    if (questionPendingDeleteIndex == null) {
      return;
    }

    removeQuestion(questionPendingDeleteIndex);
    setQuestionPendingDeleteIndex(null);
  }

  async function uploadQuestionImage(file: File) {
    setUploadingImage(true);
    setError(null);

    const formData = new FormData();
    formData.append("image", file);

    try {
      const response = await fetch("/api/uploads/questions", {
        method: "POST",
        body: formData,
      });

      const data = (await response.json().catch(() => ({}))) as { error?: string; imageUrl?: string };
      if (!response.ok || !data.imageUrl) {
        setError(data.error ?? text.uploadFailed);
        return;
      }

      setQuestionModal((current) => (current ? { ...current, imageUrl: data.imageUrl ?? "" } : current));
    } catch {
      setError(text.networkFailed);
    } finally {
      setUploadingImage(false);
    }
  }

  function saveQuestionModal() {
    if (!questionModal) return;

    const questionTexts =
      questionModal.index == null
        ? splitQuestionLines(questionModal.text)
        : [questionModal.text.trim()].filter(Boolean);

    if (!questionTexts.length) {
      setError(text.questionRequired);
      return;
    }

    const normalizedOptions =
      questionModal.questionType === "OPEN" ? [] : splitOptions(questionModal.optionsText);

    if (questionModal.questionType !== "OPEN" && normalizedOptions.length < 2) {
      setError(text.optionsRequired);
      return;
    }

    const normalizedQuestions: EditableQuestion[] = questionTexts.map((questionText, questionOffset) => ({
      id:
        questionModal.index != null && questionOffset === 0
          ? form.questions[questionModal.index]?.id
          : undefined,
      text: questionText,
      questionType: questionModal.questionType,
      aiHint: questionModal.aiHint.trim(),
      imageUrl: questionModal.imageUrl.trim(),
      options: normalizedOptions,
    }));

    setForm((current) => {
      if (questionModal.index == null) {
        return {
          ...current,
          questions: [...current.questions, ...normalizedQuestions],
        };
      }

      return {
        ...current,
        questions: current.questions.map((question, index) =>
          index === questionModal.index ? normalizedQuestions[0] : question,
        ),
      };
    });

    setQuestionModal(null);
    setError(null);
  }

  function appendInterviewerPromptPreset(presetPrompt: string) {
    setForm((current) => {
      const existing = current.interviewerPrompt.trim();
      if (!existing) {
        return { ...current, interviewerPrompt: presetPrompt };
      }
      if (existing.includes(presetPrompt)) {
        return current;
      }
      return {
        ...current,
        interviewerPrompt: `${existing}
${presetPrompt}`,
      };
    });
  }

  function resetInterviewerPrompt() {
    setForm((current) => ({
      ...current,
      interviewerPrompt: DEFAULT_INTERVIEWER_PROMPT,
    }));
  }

  function buildPayload(status: "DRAFT" | "PUBLISHED") {
    return {
      name: form.name.trim(),
      objective: form.objective.trim(),
      background: form.background.trim(),
      interviewerPrompt: form.interviewerPrompt.trim(),
      introText: form.introText.trim(),
      consentText: form.consentText.trim(),
      closingText: form.closingText.trim(),
      saveInterviewAudio: form.saveInterviewAudio,
      status,
      maxFollowUpsPerQuestion: form.maxFollowUpsPerQuestion,
      questions: form.questions.map((question) => ({
        id: question.id,
        text: question.text.trim(),
        questionType: question.questionType,
        aiHint: question.aiHint.trim() || null,
        imageUrl: question.imageUrl.trim() || null,
        options: question.options,
      })),
      respondentFields: form.respondentFields.map((field, index) => ({
        key: normalizeKey(field.key || field.label || `field_${index + 1}`),
        label: field.label.trim(),
        type: field.type,
        required: field.required,
        placeholder: field.placeholder.trim() || null,
        options: field.type === "SELECT" ? splitOptions(field.optionsText) : [],
      })),
    };
  }

  async function saveProject(nextStatus: "DRAFT" | "PUBLISHED") {
    setPending(true);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch(isEditMode ? `/api/projects/${form.id}` : "/api/projects", {
        method: isEditMode ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(buildPayload(nextStatus)),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        project?: { id: string; status: "DRAFT" | "PUBLISHED" };
      };

      if (!response.ok || !data.project) {
        setError(data.error ?? text.saveFailed);
        return;
      }

      setForm((current) => ({ ...current, id: data.project!.id, status: data.project!.status }));

      if (isEditMode) {
        setNotice(nextStatus === "PUBLISHED" ? text.publishSuccess : text.draftSuccess);
        router.refresh();
        return;
      }

      if (nextStatus === "PUBLISHED") {
        router.replace("/projects");
      } else {
        router.replace(`/projects/${data.project.id}`);
      }
      router.refresh();
    } catch {
      setError(text.networkFailed);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="page-section stack-gap project-create-flow">
      {!embedded ? (
        <section className="hero-panel hero-left project-create-hero">
          <div className="project-form-hero-copy">
            <Link className="back-link project-form-back-link" href="/projects">
              {text.back}
            </Link>
            <div className="section-kicker">{text.pageEyebrow}</div>
            <h1>{isEditMode ? text.editTitle : text.createTitle}</h1>
            <p>{text.pageDesc}</p>
          </div>
        </section>
      ) : null}

      {error ? <p className="helper-text danger-text wrap-anywhere" role="alert">{error}</p> : null}
      {notice ? <p className="helper-text success-text wrap-anywhere" role="status">{notice}</p> : null}

      <section className="section-card stack-gap form-section-slim project-create-section">
        <div className="section-heading compact-heading">
          <div>
            <div className="section-kicker">{text.summaryBadge}</div>
            <h2>{text.summaryTitle}</h2>
            <p>{text.summaryDesc}</p>
          </div>
        </div>

        <div className="form-grid two-columns">
          <label className="form-field">
            <span className="form-label">{text.projectName}</span>
            <input className="text-input" onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} value={form.name} />
          </label>

          <label className="form-field full-span">
            <span className="form-label">{text.objective}</span>
            <textarea className="text-area compact" onChange={(event) => setForm((current) => ({ ...current, objective: event.target.value }))} value={form.objective} />
          </label>
        </div>
      </section>

      <section className="section-card stack-gap disclosure-card project-create-section project-create-section-disclosure">
        <div className="section-heading compact-heading">
          <div>
            <div className="section-kicker">{text.advancedBadge}</div>
            <h2>{text.advancedTitle}</h2>
            <p>{text.advancedDesc}</p>
          </div>
          <button className="ghost-button quiet-button" onClick={() => setShowAdvanced((current) => !current)} type="button">
            {showAdvanced ? text.advancedCollapse : text.advancedExpand}
          </button>
        </div>

        {showAdvanced ? (
          <div className="disclosure-body stack-gap">
            <div className="form-grid two-columns">
              <label className="form-field">
                <span className="form-label">{text.maxFollowUps}</span>
                <select className="select-input" onChange={(event) => setForm((current) => ({ ...current, maxFollowUpsPerQuestion: Number(event.target.value) }))} value={form.maxFollowUpsPerQuestion}>
                  <option value={0}>0</option>
                  <option value={1}>1</option>
                  <option value={2}>2</option>
                </select>
              </label>

              <div className="form-field subtle-field-note">
                <span className="form-label">当前设置</span>
                <p className="helper-text">开放题最多自动追问 {form.maxFollowUpsPerQuestion} 轮，达到上限后自动切换到下一题。</p>
              </div>

              <div className="form-field subtle-field-note">
                <span className="form-label">{text.saveAudioLabel}</span>
                <label className="switch-line">
                  <span>{form.saveInterviewAudio ? "开启" : "关闭"}</span>
                  <input checked={form.saveInterviewAudio} onChange={(event) => setForm((current) => ({ ...current, saveInterviewAudio: event.target.checked }))} type="checkbox" />
                </label>
                <p className="helper-text">{text.saveAudioHelp}</p>
              </div>

              <label className="form-field full-span">
                <span className="form-label">{text.background}</span>
                <textarea className="text-area compact" onChange={(event) => setForm((current) => ({ ...current, background: event.target.value }))} value={form.background} />
              </label>

              <label className="form-field full-span">
                <span className="form-label">{text.interviewerPromptLabel}</span>
                <textarea className="text-area compact" onChange={(event) => setForm((current) => ({ ...current, interviewerPrompt: event.target.value }))} value={form.interviewerPrompt} />
                <span className="helper-text">{text.interviewerPromptDesc}</span>
                <span className="helper-text">{text.interviewerPromptPresetsDesc}</span>
                <div className="tag-row">
                  {INTERVIEWER_PROMPT_PRESETS.map((preset) => (
                    <button className="ghost-button quiet-button" key={preset.id} onClick={() => appendInterviewerPromptPreset(preset.prompt)} type="button">
                      {preset.label}
                    </button>
                  ))}
                  <button className="secondary-button" onClick={resetInterviewerPrompt} type="button">
                    {text.resetPrompt}
                  </button>
                </div>
              </label>

              <label className="form-field">
                <span className="form-label">{text.introText}</span>
                <textarea className="text-area compact" onChange={(event) => setForm((current) => ({ ...current, introText: event.target.value }))} value={form.introText} />
              </label>

              <label className="form-field">
                <span className="form-label">{text.consentText}</span>
                <textarea className="text-area compact" onChange={(event) => setForm((current) => ({ ...current, consentText: event.target.value }))} value={form.consentText} />
              </label>

              <label className="form-field full-span">
                <span className="form-label">{text.closingText}</span>
                <textarea className="text-area compact" onChange={(event) => setForm((current) => ({ ...current, closingText: event.target.value }))} value={form.closingText} />
              </label>
            </div>
          </div>
        ) : null}
      </section>

      <section className="section-card stack-gap disclosure-card form-section-slim project-create-section project-create-section-disclosure">
        <div className="section-heading compact-heading">
          <div>
            <div className="section-kicker">{text.respondentBadge}</div>
            <h2>{text.respondentTitle}</h2>
            <p>{showRespondentFields ? text.respondentDesc : form.respondentFields.length ? text.respondentCollapsedFilled : text.respondentCollapsedEmpty}</p>
          </div>
          <div className="action-row wrap-row">
            <button className="ghost-button quiet-button" onClick={() => setShowRespondentFields((current) => !current)} type="button">
              {showRespondentFields ? text.respondentCollapse : text.respondentExpand}
            </button>
            {showRespondentFields ? (
              <button className="ghost-button" onClick={() => setForm((current) => ({ ...current, respondentFields: [...current.respondentFields, blankField()] }))} type="button">
                <Plus size={16} />
                {text.addField}
              </button>
            ) : null}
          </div>
        </div>

        {showRespondentFields ? (
          <div className="disclosure-body stack-gap small-gap">
            {form.respondentFields.map((field, index) => (
              <article className="field-array-item" key={`field_${index}`}>
                <div className="form-grid two-columns">
                  <label className="form-field">
                    <span className="form-label">{text.fieldLabel}</span>
                    <input className="text-input" onChange={(event) => updateField(index, { label: event.target.value })} value={field.label} />
                  </label>
                  <label className="form-field">
                    <span className="form-label">{text.fieldKey}</span>
                    <input className="text-input" onChange={(event) => updateField(index, { key: normalizeKey(event.target.value) })} value={field.key} />
                  </label>
                  <label className="form-field">
                    <span className="form-label">{text.fieldType}</span>
                    <select className="select-input" onChange={(event) => updateField(index, { type: event.target.value as FieldType })} value={field.type}>
                      <option value="TEXT">{text.singleLine}</option>
                      <option value="TEXTAREA">{text.multiLine}</option>
                      <option value="NUMBER">{text.number}</option>
                      <option value="SELECT">{text.select}</option>
                    </select>
                  </label>
                  <label className="form-field">
                    <span className="form-label">{text.fieldPlaceholder}</span>
                    <input className="text-input" onChange={(event) => updateField(index, { placeholder: event.target.value })} value={field.placeholder} />
                  </label>
                  {field.type === "SELECT" ? (
                    <label className="form-field full-span">
                      <span className="form-label">{text.options}</span>
                      <textarea className="text-area compact" onChange={(event) => updateField(index, { optionsText: event.target.value })} placeholder={text.optionsPlaceholder} value={field.optionsText} />
                    </label>
                  ) : null}
                </div>
                <div className="editor-footer confirm-delete-actions">
                  <label className="switch-line">
                    <span>{text.required}</span>
                    <input checked={field.required} onChange={(event) => updateField(index, { required: event.target.checked })} type="checkbox" />
                  </label>
                  <button className="ghost-button danger-ghost" onClick={() => setFieldPendingDeleteIndex(index)} type="button">
                    <Trash2 size={16} />
                    {text.remove}
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : null}
      </section>

      <section className="section-card stack-gap form-section-slim project-create-section">
        <div className="section-heading compact-heading">
          <div>
            <div className="section-kicker">{text.questionsBadge}</div>
            <h2>{text.questionsTitle}</h2>
            <p>{text.questionsDesc}</p>
          </div>
          <button className="primary-button" onClick={openNewQuestionModal} type="button">
            <Plus size={16} />
            {text.addQuestion}
          </button>
        </div>

        <div className="stack-gap small-gap">
          {form.questions.map((question, index) => (
            <article className="question-list-item stack-gap" key={`question_${index}`}>
              <div className="row-between wrap-row">
                <div>
                  <span className="tiny-pill">{`${text.questionNo} ${index + 1}`}</span>
                  <h3 style={{ marginTop: 10 }}>{question.text}</h3>
                </div>
                <div className="inline-actions wrap-row">
                  <span className="tiny-pill">{questionTypeLabel(question.questionType)}</span>
                  <button className="ghost-button quiet-button" onClick={() => openEditQuestionModal(index)} type="button">{text.edit}</button>
                  <button className="ghost-button danger-ghost" onClick={() => setQuestionPendingDeleteIndex(index)} type="button">{text.remove}</button>
                </div>
              </div>
              {question.aiHint ? <p className="helper-text">{`${text.aiHint}${question.aiHint}`}</p> : null}
              {question.imageUrl ? (
                <AdaptivePreviewImage
                  alt={text.previewAlt}
                  className="question-preview-image"
                  height={540}
                  sizes="(max-width: 768px) 90vw, 520px"
                  src={question.imageUrl}
                  style={{ height: "auto" }}
                  width={960}
                />
              ) : null}
              {question.options.length ? (
                <div className="tag-row">
                  {question.options.map((option) => (
                    <span className="tiny-pill" key={option}>{option}</span>
                  ))}
                </div>
              ) : null}
            </article>
          ))}
        </div>
      </section>

      <div className="sticky-footer project-create-sticky-footer">
        <div className="editor-footer">
          <Link className="ghost-button" href="/projects">
            {text.cancel}
          </Link>
          <div className="action-row wrap-row">
            <button className="secondary-button" disabled={pending} onClick={() => saveProject("DRAFT")} type="button">
              {pending ? text.saving : isEditMode ? text.saveDraft : text.createDraft}
            </button>
            <button className="primary-button" disabled={pending} onClick={() => saveProject("PUBLISHED")} type="button">
              {pending ? text.publishing : isEditMode ? text.publishProject : text.createAndPublish}
            </button>
          </div>
        </div>
      </div>

      {fieldPendingDelete ? (
        <ModalPortal>
          <div className="modal-backdrop" onClick={() => setFieldPendingDeleteIndex(null)}>
          <div className="modal-card confirm-delete-modal" onClick={(event) => event.stopPropagation()}>
            <div className="section-heading compact-heading">
              <div>
                <span className="badge-chip">{text.fieldConfirmBadge}</span>
                <h2>{text.fieldConfirmTitle}</h2>
                <p>{text.fieldConfirmDesc}</p>
              </div>
            </div>

            <section className="mini-card stack-gap">
              <strong className="wrap-anywhere">{fieldPendingDelete.label.trim() || text.fieldFallbackLabel}</strong>
              <p className="helper-text wrap-anywhere">{fieldPendingDelete.key.trim() || text.fieldFallbackLabel}</p>
            </section>

            <div className="editor-footer confirm-delete-actions">
              <button className="ghost-button" onClick={() => setFieldPendingDeleteIndex(null)} type="button">
                {text.fieldConfirmCancel}
              </button>
              <button className="ghost-button danger-ghost" onClick={confirmRemoveField} type="button">
                <Trash2 size={16} />
                {text.fieldConfirmDelete}
              </button>
            </div>
          </div>
          </div>
        </ModalPortal>
      ) : null}

      {questionPendingDelete ? (
        <ModalPortal>
          <div className="modal-backdrop" onClick={() => setQuestionPendingDeleteIndex(null)}>
          <div className="modal-card confirm-delete-modal" onClick={(event) => event.stopPropagation()}>
            <div className="section-heading compact-heading">
              <div>
                <span className="badge-chip">{text.questionConfirmBadge}</span>
                <h2>{text.questionConfirmTitle}</h2>
                <p>{text.questionConfirmDesc}</p>
              </div>
            </div>

            <section className="mini-card stack-gap">
              <strong className="wrap-anywhere">{questionPendingDelete.text.trim() || text.questionFallbackLabel}</strong>
              <p className="helper-text wrap-anywhere">{questionTypeLabel(questionPendingDelete.questionType)}</p>
            </section>

            <div className="editor-footer confirm-delete-actions">
              <button className="ghost-button" onClick={() => setQuestionPendingDeleteIndex(null)} type="button">
                {text.questionConfirmCancel}
              </button>
              <button className="ghost-button danger-ghost" onClick={confirmRemoveQuestion} type="button">
                <Trash2 size={16} />
                {text.questionConfirmDelete}
              </button>
            </div>
          </div>
          </div>
        </ModalPortal>
      ) : null}

      {questionModal ? (
        <ModalPortal>
          <div className="modal-backdrop" onClick={() => setQuestionModal(null)}>
          <div className="modal-card wide-modal" onClick={(event) => event.stopPropagation()}>
            <div className="section-heading compact-heading">
              <div>
                <span className="badge-chip">{text.modalBadge}</span>
                <h2>{questionModal.index == null ? text.modalAddTitle : `${text.modalEditTitle} ${questionModal.index + 1}`}</h2>
              </div>
            </div>

            <div className="stack-gap">
              <label className="form-field">
                <span className="form-label">{text.questionText}</span>
                <textarea className="text-area" onChange={(event) => setQuestionModal((current) => (current ? { ...current, text: event.target.value } : current))} value={questionModal.text} />
                {questionModal.index == null ? <span className="helper-text">{text.batchHint}</span> : null}
              </label>

              <div className="form-grid two-columns">
                <label className="form-field">
                  <span className="form-label">{text.questionType}</span>
                  <select
                    className="select-input"
                    onChange={(event) => setQuestionModal((current) => current ? { ...current, questionType: event.target.value as QuestionType, optionsText: event.target.value === "OPEN" ? "" : current.optionsText } : current)}
                    value={questionModal.questionType}
                  >
                    <option value="OPEN">{text.open}</option>
                    <option value="SINGLE">{text.single}</option>
                    <option value="MULTI">{text.multi}</option>
                  </select>
                </label>

                <label className="form-field">
                  <span className="form-label">{text.internalHint}</span>
                  <input className="text-input" onChange={(event) => setQuestionModal((current) => (current ? { ...current, aiHint: event.target.value } : current))} value={questionModal.aiHint} />
                </label>
              </div>

              <label className="form-field">
                <span className="form-label">{text.questionImage}</span>
                <div className="upload-row">
                  <input className="text-input" onChange={(event) => setQuestionModal((current) => (current ? { ...current, imageUrl: event.target.value } : current))} placeholder={text.imagePlaceholder} value={questionModal.imageUrl} />
                  <button className="ghost-button" onClick={() => fileInputRef.current?.click()} type="button">
                    {uploadingImage ? <Upload size={16} /> : <ImagePlus size={16} />}
                    {uploadingImage ? text.uploading : text.uploadImage}
                  </button>
                  <input
                    accept="image/*"
                    hidden
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) {
                        void uploadQuestionImage(file);
                      }
                      event.target.value = "";
                    }}
                    ref={fileInputRef}
                    type="file"
                  />
                </div>
                {questionModal.imageUrl ? (
                  <AdaptivePreviewImage
                    alt={text.previewAlt}
                    className="question-preview-image"
                    height={540}
                    sizes="(max-width: 768px) 90vw, 520px"
                    src={questionModal.imageUrl}
                    style={{ height: "auto" }}
                    width={960}
                  />
                ) : null}
              </label>

              {questionModal.questionType !== "OPEN" ? (
                <label className="form-field">
                  <span className="form-label">{text.options}</span>
                  <textarea className="text-area compact" onChange={(event) => setQuestionModal((current) => (current ? { ...current, optionsText: event.target.value } : current))} placeholder={text.optionsPlaceholder} value={questionModal.optionsText} />
                </label>
              ) : null}
            </div>

            <div className="editor-footer">
              <button className="ghost-button" onClick={() => setQuestionModal(null)} type="button">{text.cancel}</button>
              <button className="primary-button" onClick={saveQuestionModal} type="button">{text.saveQuestion}</button>
            </div>
          </div>
          </div>
        </ModalPortal>
      ) : null}
    </div>
  );
}
