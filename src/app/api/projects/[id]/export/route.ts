import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireUser } from "@/lib/auth";
import { jsonError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { safeJsonParse } from "@/lib/utils";
import { getProjectAccessWhere } from "@/lib/workspaces";

type ExportRouteProps = {
  params: Promise<{ id: string }>;
};

export async function GET(request: NextRequest, { params }: ExportRouteProps) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const format = request.nextUrl.searchParams.get("format") ?? "xlsx";

    const project = await prisma.project.findFirst({
      where: {
        id,
        ...getProjectAccessWhere(user),
      },
      include: {
        sessions: {
          include: {
            turns: {
              include: { audioAsset: true },
              orderBy: { createdAt: "asc" },
            },
          },
          orderBy: { startedAt: "desc" },
        },
      },
    });

    if (!project) {
      return jsonError("项目不存在", 404);
    }

    const sessionRows = project.sessions.map((session) => ({
      会话Token: session.publicToken,
      状态: session.status,
      受访者: session.respondentName ?? "匿名",
      IP地址: session.respondentIp ?? "",
      基础信息: session.respondentMetaJson ?? "{}",
      开始时间: session.startedAt.toISOString(),
      结束时间: session.endedAt?.toISOString() ?? "",
      轮次: session.turns.length,
      摘要: session.summaryText ?? "",
      标签: safeJsonParse<string[]>(session.tagsJson, []).join("、"),
    }));

    const turnRows = project.sessions.flatMap((session) =>
      session.turns.map((turn) => ({
        会话Token: session.publicToken,
        问题序号: turn.questionIndex + 1,
        提问类型: turn.promptType,
        提问内容: turn.askedPrompt,
        回答内容: turn.answerText,
        音频地址: turn.audioAsset?.filePath ?? "",
        时间: turn.createdAt.toISOString(),
      })),
    );

    const safeName = project.name.replace(/[\\/:*?"<>|]/g, "_");

    if (format === "csv") {
      const sheet = XLSX.utils.json_to_sheet(sessionRows);
      const csv = XLSX.utils.sheet_to_csv(sheet);
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${encodeURIComponent(safeName)}-sessions.csv"`,
        },
      });
    }

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(sessionRows), "Sessions");
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(turnRows), "Turns");
    const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${encodeURIComponent(safeName)}.xlsx"`,
      },
    });
  } catch {
    return jsonError("导出失败", 500);
  }
}
