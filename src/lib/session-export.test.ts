import { describe, expect, it } from "vitest";
import {
  buildSessionExportFilename,
  buildSessionExportPayload,
  buildSessionExportWorkbookData,
  calculateSessionDurationMinutes,
  sanitizeFilenameSegment,
  type SessionExportSource,
} from "./session-export";

const sessionFixture: SessionExportSource = {
  id: "session-1",
  publicToken: "TOKEN/001",
  status: "COMPLETED",
  respondentName: "张三",
  respondentIp: "203.0.113.7",
  respondentMeta: {
    村庄: "东风村",
    年龄: "46",
  },
  startedAt: "2026-03-13T08:00:00.000Z",
  endedAt: "2026-03-13T08:13:20.000Z",
  summaryText: "受访者提到了春耕和灌溉问题。",
  tags: ["春耕", "灌溉"],
  turns: [
    {
      askedPrompt: "请介绍一下今年春耕情况。",
      answerText: "今年水不太够，插秧晚了几天。",
      promptType: "MAIN",
      createdAt: "2026-03-13T08:02:00.000Z",
      audioUrl: null,
    },
    {
      askedPrompt: "具体缺水带来了哪些影响？",
      answerText: "主要是耕地翻整和育秧都慢了一点。",
      promptType: "FOLLOWUP",
      createdAt: "2026-03-13T08:05:00.000Z",
      audioUrl: "/uploads/audio/1.wav",
    },
  ],
};

describe("session export helpers", () => {
  it("builds stable JSON payload with ordered turns", () => {
    const payload = buildSessionExportPayload({
      projectId: "project-1",
      projectName: "基层调研项目",
      session: sessionFixture,
    });

    expect(payload.projectId).toBe("project-1");
    expect(payload.projectName).toBe("基层调研项目");
    expect(payload.sessionId).toBe("session-1");
    expect(payload.publicToken).toBe("TOKEN/001");
    expect(payload.respondentIp).toBe("203.0.113.7");
    expect(payload.durationMinutes).toBe(13);
    expect(payload.turns).toHaveLength(2);
    expect(payload.turns[0].index).toBe(1);
    expect(payload.turns[1].index).toBe(2);
    expect(payload.turns[1].audioUrl).toBe("/uploads/audio/1.wav");
  });

  it("builds workbook rows for session, respondent and turns", () => {
    const payload = buildSessionExportPayload({
      projectId: "project-1",
      projectName: "基层调研项目",
      session: sessionFixture,
    });
    const workbookData = buildSessionExportWorkbookData(payload);

    expect(workbookData.sessionRows).toHaveLength(1);
    expect(workbookData.sessionRows[0].会话Token).toBe("TOKEN/001");
    expect(workbookData.sessionRows[0].IP地址).toBe("203.0.113.7");
    expect(workbookData.sessionRows[0].轮次).toBe(2);
    expect(workbookData.respondentRows).toEqual([
      { 字段: "村庄", 内容: "东风村" },
      { 字段: "年龄", 内容: "46" },
    ]);
    expect(workbookData.turnRows[0].提问类型).toBe("主问题");
    expect(workbookData.turnRows[1].提问类型).toBe("AI 追问");
  });

  it("handles empty respondent meta and unfinished sessions", () => {
    const payload = buildSessionExportPayload({
      projectId: "project-2",
      projectName: "空白项目",
      session: {
        ...sessionFixture,
        status: "ACTIVE",
        respondentName: null,
        respondentIp: null,
        respondentMeta: {},
        endedAt: null,
      },
    });
    const workbookData = buildSessionExportWorkbookData(payload);

    expect(payload.respondentName).toBe("匿名受访者");
    expect(payload.respondentIp).toBeNull();
    expect(payload.durationMinutes).toBeNull();
    expect(workbookData.respondentRows).toEqual([{ 字段: "状态", 内容: "未填写" }]);
    expect(workbookData.sessionRows[0]["时长（分钟）"]).toBe("-");
    expect(workbookData.sessionRows[0].IP地址).toBe("");
  });

  it("sanitizes export filenames", () => {
    expect(sanitizeFilenameSegment("  乡村/调研:*项目  ", "fallback")).toBe("乡村-调研-项目");
    expect(buildSessionExportFilename("基层 研究", "TOKEN:01", "xlsx")).toBe("基层-研究-session-TOKEN-01.xlsx");
  });

  it("calculates duration minutes safely", () => {
    expect(calculateSessionDurationMinutes("2026-03-13T08:00:00.000Z", "2026-03-13T08:02:10.000Z")).toBe(2);
    expect(calculateSessionDurationMinutes("2026-03-13T08:00:00.000Z", null)).toBeNull();
    expect(calculateSessionDurationMinutes("2026-03-13T08:00:00.000Z", "2026-03-13T07:59:00.000Z")).toBeNull();
  });
});
