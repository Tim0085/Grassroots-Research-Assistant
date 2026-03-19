import { User, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ensureWorkspaceBootstrap } from "@/lib/workspaces";

const AUTH_COOKIE = "ai_interview_auth";

type AuthPayload = {
  userId: string;
};

function getSecret() {
  return new TextEncoder().encode(
    process.env.AUTH_SECRET ?? "dev-only-secret-change-me",
  );
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, passwordHash: string) {
  return bcrypt.compare(password, passwordHash);
}

async function createToken(payload: AuthPayload) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("14d")
    .sign(getSecret());
}

async function verifyToken(token: string) {
  const result = await jwtVerify<AuthPayload>(token, getSecret());
  return result.payload;
}

export async function setAuthCookie(userId: string) {
  const store = await cookies();
  const token = await createToken({ userId });

  store.set(AUTH_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearAuthCookie() {
  const store = await cookies();
  store.delete(AUTH_COOKIE);
}

export async function getCurrentUser(): Promise<User | null> {
  const store = await cookies();
  const token = store.get(AUTH_COOKIE)?.value;
  if (!token) return null;

  try {
    const payload = await verifyToken(token);
    if (!payload.userId) return null;

    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
    });

    if (!user || user.isDisabled) {
      await clearAuthCookie();
      return null;
    }

    await ensureWorkspaceBootstrap();
    return user;
  } catch {
    return null;
  }
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== UserRole.ADMIN) {
    redirect("/projects");
  }

  return user;
}

export function isAdmin(user: Pick<User, "role"> | null | undefined) {
  return user?.role === UserRole.ADMIN;
}

export async function redirectIfAuthenticated() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/projects");
  }
}
