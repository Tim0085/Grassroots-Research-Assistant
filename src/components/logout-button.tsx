"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

type LogoutButtonProps = {
  compact?: boolean;
};

const text = {
  pending: "\u9000\u51fa\u767b\u5f55\u4e2d...",
  pendingCompact: "\u9000\u51fa\u4e2d",
  idle: "\u9000\u51fa\u767b\u5f55",
  idleCompact: "\u9000\u51fa",
};

export function LogoutButton({ compact = false }: LogoutButtonProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const label = pending ? text.pending : text.idle;
  const compactLabel = pending ? text.pendingCompact : text.idleCompact;

  async function handleLogout() {
    setPending(true);

    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
    } finally {
      router.replace("/login");
      router.refresh();
      setPending(false);
    }
  }

  return (
    <button
      aria-label={label}
      className={`ghost-button header-logout-button${compact ? " header-logout-button-compact" : ""}`}
      disabled={pending}
      onClick={handleLogout}
      title={label}
      type="button"
    >
      <LogOut size={16} />
      <span className="header-logout-label">{compact ? compactLabel : label}</span>
    </button>
  );
}
