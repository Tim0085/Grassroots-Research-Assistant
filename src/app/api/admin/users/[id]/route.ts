import { UserRole } from "@prisma/client";
import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { userAdminUpdateSchema } from "@/lib/validators";

type UserAdminRouteProps = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: NextRequest, { params }: UserAdminRouteProps) {
  try {
    const currentUser = await requireAdmin();
    const { id } = await params;
    const body = await request.json();
    const parsed = userAdminUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "参数有误");
    }

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) {
      return jsonError("用户不存在", 404);
    }

    if (target.id === currentUser.id && parsed.data.isDisabled) {
      return jsonError("不能停用当前管理员账号");
    }

    const activeAdminCount = await prisma.user.count({
      where: {
        role: UserRole.ADMIN,
        isDisabled: false,
      },
    });

    const removingActiveAdminPrivileges =
      target.role === UserRole.ADMIN &&
      !target.isDisabled &&
      (parsed.data.role !== UserRole.ADMIN || parsed.data.isDisabled);

    if (removingActiveAdminPrivileges && activeAdminCount <= 1) {
      return jsonError("系统至少需要保留一个启用中的管理员账号");
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        role: parsed.data.role,
        isDisabled: parsed.data.isDisabled,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isDisabled: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return jsonOk({ user: updated });
  } catch {
    return jsonError("更新用户失败", 500);
  }
}