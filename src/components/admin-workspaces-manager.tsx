"use client";

import { Archive, FolderPlus, RefreshCcw, Save } from "lucide-react";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { formatDateTime } from "@/lib/utils";

type WorkspaceRow = {
  id: string;
  name: string;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  projectCount: number;
  memberCount: number;
};

type AdminWorkspacesManagerProps = {
  initialWorkspaces: WorkspaceRow[];
};

const text = {
  badge: "工作空间",
  title: "工作空间管理",
  subtitle: "创建、改名、归档和恢复工作空间；项目与成员会按工作空间隔离。",
  createTitle: "创建工作空间",
  name: "名称",
  namePlaceholder: "例如：消费者研究组",
  create: "创建工作空间",
  creating: "创建中...",
  rename: "保存名称",
  renaming: "保存中...",
  archive: "归档",
  restore: "恢复",
  processing: "处理中...",
  archived: "已归档",
  active: "启用中",
  members: "成员",
  projects: "项目",
  updatedAt: "更新于",
  empty: "当前还没有工作空间，先创建一个新的工作空间。",
  createFailed: "创建工作空间失败。",
  updateFailed: "更新工作空间失败。",
  networkFailed: "网络异常，暂时无法完成工作空间操作。",
};

export function AdminWorkspacesManager({ initialWorkspaces }: AdminWorkspacesManagerProps) {
  const router = useRouter();
  const [workspaces, setWorkspaces] = useState(initialWorkspaces);
  const [draftName, setDraftName] = useState("");
  const [nameEdits, setNameEdits] = useState<Record<string, string>>(
    Object.fromEntries(initialWorkspaces.map((workspace) => [workspace.id, workspace.name])),
  );
  const [pendingCreate, setPendingCreate] = useState(false);
  const [pendingWorkspaceId, setPendingWorkspaceId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sortedWorkspaces = useMemo(
    () =>
      [...workspaces].sort((left, right) => {
        if (left.archivedAt && !right.archivedAt) return 1;
        if (!left.archivedAt && right.archivedAt) return -1;
        return left.createdAt.localeCompare(right.createdAt);
      }),
    [workspaces],
  );

  async function createWorkspace() {
    if (!draftName.trim()) {
      return;
    }

    setPendingCreate(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: draftName }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        workspace?: WorkspaceRow;
      };

      if (!response.ok || !data.workspace) {
        setError(data.error ?? text.createFailed);
        return;
      }

      setWorkspaces((current) => [data.workspace!, ...current]);
      setNameEdits((current) => ({ ...current, [data.workspace!.id]: data.workspace!.name }));
      setDraftName("");
      router.refresh();
    } catch {
      setError(text.networkFailed);
    } finally {
      setPendingCreate(false);
    }
  }

  async function updateWorkspace(id: string, action: "rename" | "archive" | "restore") {
    const nextName = nameEdits[id]?.trim() ?? "";
    setPendingWorkspaceId(id);
    setError(null);

    try {
      const response = await fetch(`/api/admin/workspaces/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          name: action === "rename" ? nextName : undefined,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        workspace?: WorkspaceRow;
      };

      if (!response.ok || !data.workspace) {
        setError(data.error ?? text.updateFailed);
        return;
      }

      setWorkspaces((current) => current.map((workspace) => (workspace.id === id ? data.workspace! : workspace)));
      setNameEdits((current) => ({ ...current, [id]: data.workspace!.name }));
      router.refresh();
    } catch {
      setError(text.networkFailed);
    } finally {
      setPendingWorkspaceId(null);
    }
  }

  return (
    <div className="page-section stack-gap">
      <section className="section-card stack-gap">
        <div className="section-heading compact-heading">
          <div>
            <span className="badge-chip">{text.badge}</span>
            <h1>{text.title}</h1>
            <p>{text.subtitle}</p>
          </div>
        </div>

        <div className="form-grid two-columns">
          <label className="form-field">
            <span className="form-label">{text.name}</span>
            <input
              className="text-input"
              onChange={(event) => setDraftName(event.target.value)}
              placeholder={text.namePlaceholder}
              value={draftName}
            />
          </label>
        </div>

        {error ? (
          <p className="helper-text danger-text wrap-anywhere" role="alert">
            {error}
          </p>
        ) : null}

        <div className="editor-footer">
          <span className="helper-text">工作空间归档后，普通成员将无法继续访问其中项目。</span>
          <button className="primary-button" disabled={pendingCreate} onClick={() => void createWorkspace()} type="button">
            <FolderPlus size={16} />
            {pendingCreate ? text.creating : text.create}
          </button>
        </div>
      </section>

      <section className="section-card stack-gap">
        <div className="section-heading compact-heading">
          <div>
            <span className="badge-chip">{text.badge}</span>
            <h2>{text.title}</h2>
          </div>
        </div>

        {sortedWorkspaces.length ? (
          <div className="stack-gap small-gap">
            {sortedWorkspaces.map((workspace) => {
              const pending = pendingWorkspaceId === workspace.id;

              return (
                <article className="mini-card stack-gap" key={workspace.id}>
                  <div className="row-between wrap-row">
                    <div className="tag-row">
                      <span className={`status-pill ${workspace.archivedAt ? "warning" : "success"}`}>
                        {workspace.archivedAt ? text.archived : text.active}
                      </span>
                      <span className="tiny-pill">{`${text.members} ${workspace.memberCount}`}</span>
                      <span className="tiny-pill">{`${text.projects} ${workspace.projectCount}`}</span>
                    </div>
                    <span className="helper-text">
                      {text.updatedAt} {formatDateTime(workspace.updatedAt)}
                    </span>
                  </div>

                  <div className="form-grid two-columns workspace-admin-row">
                    <label className="form-field">
                      <span className="form-label">{text.name}</span>
                      <input
                        className="text-input"
                        onChange={(event) =>
                          setNameEdits((current) => ({
                            ...current,
                            [workspace.id]: event.target.value,
                          }))
                        }
                        value={nameEdits[workspace.id] ?? workspace.name}
                      />
                    </label>
                  </div>

                  <div className="editor-footer">
                    <span className="helper-text">创建时间：{formatDateTime(workspace.createdAt)}</span>
                    <div className="action-row wrap-row">
                      <button
                        className="ghost-button"
                        disabled={pending}
                        onClick={() => void updateWorkspace(workspace.id, "rename")}
                        type="button"
                      >
                        <Save size={16} />
                        {pending ? text.renaming : text.rename}
                      </button>
                      <button
                        className={workspace.archivedAt ? "secondary-button" : "ghost-button danger-ghost"}
                        disabled={pending}
                        onClick={() => void updateWorkspace(workspace.id, workspace.archivedAt ? "restore" : "archive")}
                        type="button"
                      >
                        {workspace.archivedAt ? <RefreshCcw size={16} /> : <Archive size={16} />}
                        {pending ? text.processing : workspace.archivedAt ? text.restore : text.archive}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="empty-state-panel">
            <p>{text.empty}</p>
          </div>
        )}
      </section>
    </div>
  );
}
