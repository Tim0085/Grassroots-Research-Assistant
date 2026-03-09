import fs from "node:fs";
import PDFDocument from "pdfkit";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { jsonError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { safeJsonParse } from "@/lib/utils";

export const runtime = "nodejs";

type SessionPdfRouteProps = {
  params: Promise<{ id: string }>;
};

const TEXT = {
  loginRequired: "请先登录后再导出 PDF",
  sessionNotFound: "会话不存在",
  sessionStatus: "会话状态",
  respondent: "受访者",
  anonymous: "匿名",
  sessionToken: "会话编号",
  respondentInfo: "受访者信息",
  emptyMeta: "未填写",
  content: "访谈内容",
  mainPrompt: "主问题",
  followUp: "AI 追问",
  question: "提问",
  answer: "回答",
  audio: "音频",
  exportFailed: "导出 PDF 失败",
};

function resolveChineseFontPath() {
  const candidates = [
    "C:/Windows/Fonts/simhei.ttf",
    "C:/Windows/Fonts/msyh.ttf",
    "C:/Windows/Fonts/simkai.ttf",
  ];

  return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}

async function buildPdfBuffer(session: {
  publicToken: string;
  respondentName: string | null;
  respondentMetaJson: string | null;
  project: { name: string };
  turns: Array<{
    promptType: "MAIN" | "FOLLOWUP";
    askedPrompt: string;
    answerText: string;
    audioAsset: { filePath: string } | null;
  }>;
  status: string;
}) {
  return await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: "A4" });
    const chunks: Buffer[] = [];

    doc.on("data", (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", (error) => reject(error));

    const fontPath = resolveChineseFontPath();
    if (fontPath) {
      try {
        doc.font(fontPath);
      } catch (error) {
        console.error("Failed to load PDF font", error);
      }
    }

    doc.fontSize(20).text(session.project.name);
    doc.moveDown(0.5);
    doc.fontSize(12).text(`${TEXT.sessionStatus}：${session!.status}`);
    doc.text(`${TEXT.respondent}：${session!.respondentName ?? TEXT.anonymous}`);
    doc.text(`${TEXT.sessionToken}：${session!.publicToken}`);
    doc.moveDown();

    const respondentMeta = safeJsonParse<Record<string, string>>(session.respondentMetaJson, {});
    doc.fontSize(14).text(TEXT.respondentInfo);
    doc.fontSize(11);
    if (Object.keys(respondentMeta).length) {
      for (const [key, value] of Object.entries(respondentMeta)) {
        doc.text(`${key}：${value}`);
      }
    } else {
      doc.text(TEXT.emptyMeta);
    }

    doc.moveDown();
    doc.fontSize(14).text(TEXT.content);
    doc.moveDown(0.5);
    doc.fontSize(11);

    session.turns.forEach((turn, index) => {
      doc.text(`${index + 1}. ${turn.promptType === "MAIN" ? TEXT.mainPrompt : TEXT.followUp}`);
      doc.text(`${TEXT.question}：${turn.askedPrompt}`);
      doc.text(`${TEXT.answer}：${turn.answerText}`);
      if (turn.audioAsset?.filePath) {
        doc.text(`${TEXT.audio}：${turn.audioAsset.filePath}`);
      }
      doc.moveDown(0.8);
    });

    doc.end();
  });
}

export async function GET(_: Request, { params }: SessionPdfRouteProps) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return jsonError(TEXT.loginRequired, 401);
    }

    const { id } = await params;
    const session = await prisma.interviewSession.findUnique({
      where: { id },
      include: {
        project: true,
        turns: {
          include: { audioAsset: true },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!session) {
      return jsonError(TEXT.sessionNotFound, 404);
    }

    const buffer = await buildPdfBuffer(session);
    const filename = `session-${session.publicToken}.pdf`;

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error("PDF export failed", error);
    return jsonError(TEXT.exportFailed, 500);
  }
}
