"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const ALL_WORKSPACES_VALUE = "__ALL__";

type WorkspaceOption = {
  id: string;
  name: string;
  archivedAt: string | null;
  memberRole: "LEAD" | "MEMBER" | null;
};

type WorkspaceSwitcherProps = {
  workspaces: WorkspaceOption[];
  activeValue: string | null;
  isAdmin: boolean;
  variant?: "default" | "toolbar";
};

const text = {
  label: "\u5de5\u4f5c\u7a7a\u95f4",
  all: "\u5168\u90e8\u5de5\u4f5c\u7a7a\u95f4",
  none: "\u672a\u52a0\u5165\u5de5\u4f5c\u7a7a\u95f4",
  archived: "\u5df2\u5f52\u6863",
  failed: "\u5207\u6362\u5de5\u4f5c\u7a7a\u95f4\u5931\u8d25\uff0c\u8bf7\u7a0d\u540e\u91cd\u8bd5\u3002",
};

export function WorkspaceSwitcher({
  workspaces,
  activeValue,
  isAdmin,
  variant = "default",
}: WorkspaceSwitcherProps) {
  const router = useRouter();
  const [value, setValue] = useState(activeValue ?? (isAdmin ? ALL_WORKSPACES_VALUE : ""));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const isToolbar = variant === "toolbar";

  async function handleChange(nextValue: string) {
    setValue(nextValue);
    setPending(true);
    setError(null);

    try {
      const response = await fetch("/api/workspaces/active", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId: nextValue }),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? text.failed);
        return;
      }

      router.refresh();
    } catch {
      setError(text.failed);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={`workspace-switcher-shell${isToolbar ? " workspace-switcher-toolbar" : ""}`}>
      <label className={isToolbar ? "sr-only" : "workspace-switcher-label"} htmlFor="workspace-switcher">
        {text.label}
      </label>
      <select
        aria-label={text.label}
        className={`select-input workspace-switcher-select${isToolbar ? " workspace-switcher-select-toolbar" : ""}`}
        disabled={pending || (!isAdmin && workspaces.length <= 1)}
        id="workspace-switcher"
        onChange={(event) => void handleChange(event.target.value)}
        title={text.label}
        value={value}
      >
        {isAdmin ? <option value={ALL_WORKSPACES_VALUE}>{text.all}</option> : null}
        {!workspaces.length && !isAdmin ? <option value="">{text.none}</option> : null}
        {workspaces.map((workspace) => (
          <option key={workspace.id} value={workspace.id}>
            {workspace.archivedAt ? `${workspace.name} \u00b7 ${text.archived}` : workspace.name}
          </option>
        ))}
      </select>
      {error ? (
        <span className="workspace-switcher-error" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}
