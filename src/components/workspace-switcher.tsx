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
};

const text = {
  label: "工作空间",
  all: "全部工作空间",
  none: "未加入工作空间",
  archived: "已归档",
  failed: "切换工作空间失败，请稍后重试。",
};

export function WorkspaceSwitcher({ workspaces, activeValue, isAdmin }: WorkspaceSwitcherProps) {
  const router = useRouter();
  const [value, setValue] = useState(activeValue ?? (isAdmin ? ALL_WORKSPACES_VALUE : ""));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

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
    <div className="workspace-switcher-shell">
      <label className="workspace-switcher-label" htmlFor="workspace-switcher">
        {text.label}
      </label>
      <select
        aria-label={text.label}
        className="select-input workspace-switcher-select"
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
            {workspace.archivedAt ? `${workspace.name} · ${text.archived}` : workspace.name}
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
