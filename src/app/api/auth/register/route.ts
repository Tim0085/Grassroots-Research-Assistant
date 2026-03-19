import { UserRole } from "@prisma/client";
import { NextRequest } from "next/server";
import { hashPassword, setAuthCookie } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { registerSchema } from "@/lib/validators";
import { ensureWorkspaceBootstrap } from "@/lib/workspaces";

const text = {
  invalid: "\u53c2\u6570\u6709\u8bef",
  exists: "\u8be5\u90ae\u7bb1\u5df2\u88ab\u6ce8\u518c",
  failed: "\u6ce8\u518c\u5931\u8d25\uff0c\u8bf7\u7a0d\u540e\u91cd\u8bd5",
};

export async function POST(request: NextRequest) {
  try {
    await ensureWorkspaceBootstrap();
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? text.invalid);
    }

    const existing = await prisma.user.findUnique({
      where: { email: parsed.data.email },
    });

    if (existing) {
      return jsonError(text.exists, 409);
    }

    const usersCount = await prisma.user.count();
    const user = await prisma.user.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        passwordHash: await hashPassword(parsed.data.password),
        role: usersCount === 0 ? UserRole.ADMIN : UserRole.MEMBER,
      },
    });

    await setAuthCookie(user.id);

    return jsonOk({ ok: true, userId: user.id, role: user.role }, 201);
  } catch {
    return jsonError(text.failed, 500);
  }
}
