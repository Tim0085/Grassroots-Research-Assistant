import { jsonError } from "@/lib/http";

export const runtime = "nodejs";

type SessionPdfRouteProps = {
  params: Promise<{ id: string }>;
};

const DEPRECATED_MESSAGE = "PDF 导出已下线，请在会话详情中导出 Excel 或 JSON。";

export async function GET(_: Request, { params }: SessionPdfRouteProps) {
  await params;
  return jsonError(DEPRECATED_MESSAGE, 410);
}