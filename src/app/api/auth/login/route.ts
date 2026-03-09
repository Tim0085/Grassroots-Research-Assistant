import { NextRequest } from "next/server";
import { setAuthCookie, verifyPassword } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validators";

const text = {
  invalid: "\u53c2\u6570\u6709\u8bef",
  badCredential: "\u90ae\u7bb1\u6216\u5bc6\u7801\u9519\u8bef",
  disabled: "\u8be5\u8d26\u53f7\u5df2\u88ab\u7ba1\u7406\u5458\u505c\u7528",
  failed: "\u767b\u5f55\u5931\u8d25\uff0c\u8bf7\u7a0d\u540e\u91cd\u8bd5",
};

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? text.invalid);
    }

    const user = await prisma.user.findUnique({
      where: { email: parsed.data.email },
    });

    if (!user) {
      return jsonError(text.badCredential, 401);
    }

    if (user.isDisabled) {
      return jsonError(text.disabled, 403);
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      return jsonError(text.badCredential, 401);
    }

    await setAuthCookie(user.id);

    return jsonOk({ ok: true, userId: user.id, role: user.role });
  } catch {
    return jsonError(text.failed, 500);
  }
}
