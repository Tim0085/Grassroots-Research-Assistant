import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { safeJsonParse } from "@/lib/utils";
import { getProjectAccessWhere } from "@/lib/workspaces";

type AnalysisRecomputeRouteProps = {
  params: Promise<{ id: string }>;
};

export async function POST(_: NextRequest, { params }: AnalysisRecomputeRouteProps) {
  try {
    const user = await requireUser();
    const { id } = await params;

    const project = await prisma.project.findFirst({
      where: {
        id,
        ...getProjectAccessWhere(user),
      },
      include: { sessions: true },
    });

    if (!project) {
      return jsonError("项目不存在", 404);
    }

    const allTags = project.sessions.flatMap((session) => safeJsonParse<string[]>(session.tagsJson, []));
    const tagMap = new Map<string, number>();
    for (const tag of allTags) {
      tagMap.set(tag, (tagMap.get(tag) ?? 0) + 1);
    }

    const topTags = [...tagMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([tag, count]) => ({ tag, count }));

    const snapshot = await prisma.analysisSnapshot.create({
      data: {
        projectId: id,
        metricsJson: JSON.stringify({
          sessions: project.sessions.length,
          topTags,
        }),
      },
    });

    return jsonOk({ snapshot });
  } catch {
    return jsonError("重算分析失败", 500);
  }
}
