"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

const text = {
  pending: "\u9000\u51fa\u4e2d...",
  idle: "\u9000\u51fa\u767b\u5f55",
};

export function LogoutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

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
    <button className="ghost-button header-logout-button" disabled={pending} onClick={handleLogout} type="button">
      <LogOut size={16} />
      {pending ? text.pending : text.idle}
    </button>
  );
}
