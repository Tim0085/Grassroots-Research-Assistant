import { PromptType, SessionStatus } from "@prisma/client";
import { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/http";
import { serializeInterviewSessionByToken } from "@/lib/interview-session";
import { prisma } from "@/lib/prisma";
import { endSessionSchema } from "@/lib/validators";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = endSessionSchema.safeParse(body);

    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "参数有误");
    }

    const session = await prisma.interviewSession.findUnique({
      where: { publicToken: parsed.data.sessionToken },
      include: {
        project: {
          select: {
            closingText: true,
          },
        },
      },
    });

    if (!session) {
      return jsonError("会话不存在", 404);
    }

    if (session.status === SessionStatus.ACTIVE) {
      await prisma.interviewSession.update({
        where: { id: session.id },
        data: {
          status: SessionStatus.ABANDONED,
          endedAt: new Date(),
          lastActivityAt: new Date(),
          currentPromptText: session.project.closingText,
          currentPromptType: PromptType.MAIN,
        },
      });
    }

    const serialized = await serializeInterviewSessionByToken(parsed.data.sessionToken);
    if (!serialized) {
      return jsonError("会话不存在", 404);
    }

    return jsonOk({ session: serialized });
  } catch {
    return jsonError("终止访谈失败", 500);
  }
}
