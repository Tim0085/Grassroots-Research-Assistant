import { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/http";
import { serializeInterviewSessionByToken } from "@/lib/interview-session";

type SessionByTokenRouteProps = {
  params: Promise<{ token: string }>;
};

export async function GET(_: NextRequest, { params }: SessionByTokenRouteProps) {
  const { token } = await params;
  const session = await serializeInterviewSessionByToken(token);

  if (!session) {
    return jsonError("会话不存在", 404);
  }

  return jsonOk({ session });
}
