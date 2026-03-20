export type SessionExportSourceTurn = {
  askedPrompt: string;
  answerText: string;
  promptType: "MAIN" | "FOLLOWUP";
  createdAt: string;
  audioUrl: string | null;
};

export type SessionExportSource = {
  id: string;
  publicToken: string;
  status: "ACTIVE" | "COMPLETED" | "ABANDONED";
  respondentName: string | null;
  respondentIp: string | null;
  respondentMeta: Record<string, string>;
  startedAt: string;
  endedAt: string | null;
  summaryText: string | null;
  tags: string[];
  turns: SessionExportSourceTurn[];
};

export type SessionExportPayload = {
  projectId: string;
  projectName: string;
  sessionId: string;
  publicToken: string;
  status: SessionExportSource["status"];
  respondentName: string;
  respondentIp: string | null;
  respondentMeta: Record<string, string>;
  startedAt: string;
  endedAt: string | null;
  durationMinutes: number | null;
  summaryText: string;
  tags: string[];
  turns: Array<{
    index: number;
    promptType: SessionExportSourceTurn["promptType"];
    askedPrompt: string;
    answerText: string;
    createdAt: string;
    audioUrl: string | null;
  }>;
};

export type SessionExportSummaryRow = {
  会话Token: string;
  状态: string;
  受访者: string;
  IP地址: string;
  开始时间: string;
  结束时间: string;
  "时长（分钟）": number | string;
  摘要: string;
  标签: string;
  轮次: number;
};

export type SessionExportRespondentRow = {
  字段: string;
  内容: string;
};

export type SessionExportTurnRow = {
  轮次: number;
  提问类型: string;
  提问时间: string;
  提问内容: string;
  回答内容: string;
  音频地址: string;
};

export type SessionExportWorkbookData = {
  sessionRows: SessionExportSummaryRow[];
  respondentRows: SessionExportRespondentRow[];
  turnRows: SessionExportTurnRow[];
};

function formatSessionStatus(status: SessionExportSource["status"]) {
  if (status === "COMPLETED") return "已完成";
  if (status === "ACTIVE") return "进行中";
  return "已放弃";
}

function formatPromptType(promptType: SessionExportSourceTurn["promptType"]) {
  return promptType === "MAIN" ? "主问题" : "AI 追问";
}

export function calculateSessionDurationMinutes(startedAt: string, endedAt: string | null) {
  if (!endedAt) return null;

  const startedTime = new Date(startedAt).getTime();
  const endedTime = new Date(endedAt).getTime();
  const diff = endedTime - startedTime;

  if (!Number.isFinite(diff) || diff < 0) {
    return null;
  }

  return Math.max(1, Math.round(diff / 60000));
}

export function sanitizeFilenameSegment(value: string | null | undefined, fallback: string) {
  const normalized = (value ?? "")
    .normalize("NFKC")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized || fallback;
}

export function buildSessionExportFilename(projectName: string, publicToken: string, extension: "xlsx" | "json") {
  const safeProjectName = sanitizeFilenameSegment(projectName, "project");
  const safeToken = sanitizeFilenameSegment(publicToken, "session");
  return `${safeProjectName}-session-${safeToken}.${extension}`;
}

export function buildSessionExportPayload(input: {
  projectId: string;
  projectName: string;
  session: SessionExportSource;
}): SessionExportPayload {
  const { projectId, projectName, session } = input;

  return {
    projectId,
    projectName,
    sessionId: session.id,
    publicToken: session.publicToken,
    status: session.status,
    respondentName: session.respondentName?.trim() || "匿名受访者",
    respondentIp: session.respondentIp ?? null,
    respondentMeta: session.respondentMeta,
    startedAt: session.startedAt,
    endedAt: session.endedAt,
    durationMinutes: calculateSessionDurationMinutes(session.startedAt, session.endedAt),
    summaryText: session.summaryText ?? "",
    tags: session.tags,
    turns: session.turns.map((turn, index) => ({
      index: index + 1,
      promptType: turn.promptType,
      askedPrompt: turn.askedPrompt,
      answerText: turn.answerText,
      createdAt: turn.createdAt,
      audioUrl: turn.audioUrl,
    })),
  };
}

export function buildSessionExportWorkbookData(payload: SessionExportPayload): SessionExportWorkbookData {
  const sessionRows: SessionExportSummaryRow[] = [
    {
      会话Token: payload.publicToken,
      状态: formatSessionStatus(payload.status),
      受访者: payload.respondentName,
      IP地址: payload.respondentIp ?? "",
      开始时间: payload.startedAt,
      结束时间: payload.endedAt ?? "-",
      "时长（分钟）": payload.durationMinutes ?? "-",
      摘要: payload.summaryText,
      标签: payload.tags.join("、"),
      轮次: payload.turns.length,
    },
  ];

  const respondentEntries = Object.entries(payload.respondentMeta);
  const respondentRows: SessionExportRespondentRow[] = respondentEntries.length
    ? respondentEntries.map(([key, value]) => ({ 字段: key, 内容: value }))
    : [{ 字段: "状态", 内容: "未填写" }];

  const turnRows: SessionExportTurnRow[] = payload.turns.map((turn) => ({
    轮次: turn.index,
    提问类型: formatPromptType(turn.promptType),
    提问时间: turn.createdAt,
    提问内容: turn.askedPrompt,
    回答内容: turn.answerText,
    音频地址: turn.audioUrl ?? "",
  }));

  return {
    sessionRows,
    respondentRows,
    turnRows,
  };
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function downloadSessionJson(payload: SessionExportPayload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json; charset=utf-8",
  });

  downloadBlob(blob, buildSessionExportFilename(payload.projectName, payload.publicToken, "json"));
}

export async function downloadSessionExcel(payload: SessionExportPayload) {
  const XLSX = await import("xlsx");
  const workbook = XLSX.utils.book_new();
  const { sessionRows, respondentRows, turnRows } = buildSessionExportWorkbookData(payload);

  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(sessionRows), "Session");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(respondentRows), "Respondent");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(turnRows), "Turns");

  const workbookBytes = XLSX.write(workbook, { type: "array", bookType: "xlsx" });
  const blob = new Blob([workbookBytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  downloadBlob(blob, buildSessionExportFilename(payload.projectName, payload.publicToken, "xlsx"));
}
