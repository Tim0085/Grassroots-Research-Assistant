"use client";

import { Copy, Link2, Plus, Trash2 } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { DialogModal } from "@/components/dialog-modal";

type ShareLinkItem = {
  id: string;
  code: string;
  label: string | null;
  isActive: boolean;
  expiresAt: string | null;
  maxSessions: number | null;
  sessionsCount: number;
};

type ShareManagerProps = {
  projectId: string;
  projectStatus: "DRAFT" | "PUBLISHED";
  appUrl: string;
  initialLinks: ShareLinkItem[];
};

const text = {
  createFailed: "\u521b\u5efa\u5206\u4eab\u94fe\u63a5\u5931\u8d25\u3002",
  updateFailed: "\u66f4\u65b0\u5206\u4eab\u94fe\u63a5\u5931\u8d25\u3002",
  deleteFailed: "\u5220\u9664\u5206\u4eab\u94fe\u63a5\u5931\u8d25\u3002",
  networkFailed: "\u7f51\u7edc\u5f02\u5e38\uff0c\u6682\u65f6\u65e0\u6cd5\u64cd\u4f5c\u5206\u4eab\u94fe\u63a5\u3002",
  needPublish: "\u8bf7\u5148\u53d1\u5e03\u9879\u76ee\uff0c\u518d\u521b\u5efa\u53ef\u5bf9\u5916\u4f7f\u7528\u7684\u5206\u4eab\u94fe\u63a5\u3002",
  createBadge: "\u521b\u5efa\u94fe\u63a5",
  createTitle: "\u65b0\u589e\u5206\u4eab\u94fe\u63a5",
  createDesc:
    "\u4e3a\u5f53\u524d\u9879\u76ee\u751f\u6210\u533f\u540d\u8bbf\u95ee\u5165\u53e3\uff0c\u53ef\u8bbe\u7f6e\u6807\u7b7e\u3001\u5931\u6548\u65f6\u95f4\u548c\u6700\u5927\u8bbf\u8c08\u6b21\u6570\u3002",
  label: "\u94fe\u63a5\u6807\u7b7e",
  labelPlaceholder: "\u4f8b\u5982\uff1a\u6751\u5e72\u90e8\u6837\u672c / \u7b2c\u4e00\u8f6e\u6d4b\u8bd5",
  expiresAt: "\u8fc7\u671f\u65f6\u95f4",
  maxSessions: "\u6700\u5927\u8bbf\u8c08\u6570",
  maxPlaceholder: "\u7559\u7a7a\u8868\u793a\u4e0d\u9650\u6b21\u6570",
  shareHint:
    "\u94fe\u63a5\u521b\u5efa\u540e\u53ef\u76f4\u63a5\u590d\u5236\u5206\u4eab\u7ed9\u53d7\u8bbf\u8005\uff0c\u53d7\u8bbf\u8005\u65e0\u9700\u767b\u5f55\u5373\u53ef\u8fdb\u5165\u8bbf\u8c08\u3002",
  creating: "\u521b\u5efa\u4e2d...",
  createButton: "\u521b\u5efa\u94fe\u63a5",
  listBadge: "\u94fe\u63a5\u5217\u8868",
  listTitle: "\u5df2\u751f\u6210\u7684\u5206\u4eab\u94fe\u63a5",
  listDesc:
    "\u4f60\u53ef\u4ee5\u7ba1\u7406\u6807\u7b7e\u3001\u6709\u6548\u671f\u3001\u6700\u5927\u8bbf\u8c08\u6b21\u6570\uff0c\u5e76\u968f\u65f6\u542f\u7528\u6216\u505c\u7528\u94fe\u63a5\u3002",
  untitled: "\u672a\u547d\u540d\u94fe\u63a5",
  active: "\u542f\u7528\u4e2d",
  disabled: "\u5df2\u505c\u7528",
  started: "\u5df2\u5f00\u59cb",
  copy: "\u590d\u5236",
  copySuccess: "\u5206\u4eab\u94fe\u63a5\u5df2\u590d\u5236\u3002",
  copyFailed: "\u65e0\u6cd5\u590d\u5236\u94fe\u63a5\uff0c\u8bf7\u624b\u52a8\u590d\u5236\u3002",
  disableHint: "\u505c\u7528\u540e\uff0c\u65b0\u7684\u53d7\u8bbf\u8005\u5c06\u65e0\u6cd5\u518d\u901a\u8fc7\u8fd9\u4e2a\u94fe\u63a5\u8fdb\u5165\u8bbf\u8c08\u3002",
  deleteHint: "\u8be5\u94fe\u63a5\u5df2\u505c\u7528\uff0c\u4e14\u6ca1\u6709\u8bbf\u8c08\u8bb0\u5f55\uff0c\u73b0\u5728\u53ef\u4ee5\u6c38\u4e45\u5220\u9664\u3002",
  deleteBlockedHint:
    "\u8be5\u94fe\u63a5\u4e0b\u5df2\u6709\u8bbf\u8c08\u8bb0\u5f55\uff0c\u4e3a\u4fdd\u7559\u6570\u636e\u4e00\u81f4\u6027\uff0c\u4e0d\u80fd\u6c38\u4e45\u5220\u9664\u3002",
  deleteForever: "\u6c38\u4e45\u5220\u9664",
  deleting: "\u5220\u9664\u4e2d...",
  disable: "\u505c\u7528\u94fe\u63a5",
  enable: "\u91cd\u65b0\u542f\u7528",
  empty: "\u5f53\u524d\u8fd8\u6ca1\u6709\u5206\u4eab\u94fe\u63a5\uff0c\u5148\u5728\u4e0a\u65b9\u521b\u5efa\u4e00\u4e2a\u65b0\u7684\u94fe\u63a5\u3002",
  confirmBadge: "\u5220\u9664\u786e\u8ba4",
  confirmTitle: "\u6c38\u4e45\u5220\u9664\u5206\u4eab\u94fe\u63a5",
  confirmDesc:
    "\u6b64\u64cd\u4f5c\u4e0d\u53ef\u6062\u590d\uff0c\u53ea\u4f1a\u5220\u9664\u5f53\u524d\u8fd9\u4e00\u4e2a\u5206\u4eab\u94fe\u63a5\uff0c\u4e0d\u4f1a\u5f71\u54cd\u9879\u76ee\u3001\u5176\u4ed6\u94fe\u63a5\u6216\u5df2\u6709\u8bbf\u8c08\u6570\u636e\u3002",
  confirmCancel: "\u53d6\u6d88",
  confirmDelete: "\u786e\u8ba4\u5220\u9664",
  deletingNow: "\u6b63\u5728\u5220\u9664...",
  noDeleteLink: "\u672a\u627e\u5230\u8981\u5220\u9664\u7684\u5206\u4eab\u94fe\u63a5\u3002",
  save: "\u4fdd\u5b58\u4fee\u6539",
  saved: "\u5df2\u4fdd\u5b58",
  saving: "\u4fdd\u5b58\u4e2d...",
};

export function ShareManager({ projectId, projectStatus, appUrl, initialLinks }: ShareManagerProps) {
  const confirmTitleId = useId();
  const confirmDescId = useId();
  const [links, setLinks] = useState(initialLinks);
  const [pending, setPending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmingLinkId, setConfirmingLinkId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { label: string; expiresAt: string; maxSessions: string }>>(
    () =>
      Object.fromEntries(
        initialLinks.map((link) => [
          link.id,
          {
            label: link.label ?? "",
            expiresAt: link.expiresAt ?? "",
            maxSessions: link.maxSessions?.toString() ?? "",
          },
        ]),
      ),
  );
  const [createForm, setCreateForm] = useState({
    label: "",
    expiresAt: "",
    maxSessions: "",
  });

  const confirmingLink = useMemo(
    () => links.find((item) => item.id === confirmingLinkId) ?? null,
    [confirmingLinkId, links],
  );

  async function createLink() {
    setPending(true);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch(`/api/projects/${projectId}/share-links`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: createForm.label || null,
          expiresAt: createForm.expiresAt || null,
          maxSessions: createForm.maxSessions ? Number(createForm.maxSessions) : null,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as { error?: string; shareLink?: ShareLinkItem };
      if (!response.ok || !data.shareLink) {
        setError(data.error ?? text.createFailed);
        return;
      }

      setLinks((current) => [data.shareLink!, ...current]);
      setDrafts((current) => ({
        ...current,
        [data.shareLink!.id]: {
          label: data.shareLink!.label ?? "",
          expiresAt: data.shareLink!.expiresAt ?? "",
          maxSessions: data.shareLink!.maxSessions?.toString() ?? "",
        },
      }));
      setCreateForm({ label: "", expiresAt: "", maxSessions: "" });
    } catch {
      setError(text.networkFailed);
    } finally {
      setPending(false);
    }
  }

  async function updateLink(id: string, patch: Partial<ShareLinkItem>) {
    setPending(true);
    setError(null);
    setNotice(null);

    const target = links.find((item) => item.id === id);
    if (!target) {
      setPending(false);
      return;
    }

    try {
      const response = await fetch(`/api/share-links/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: patch.label ?? target.label,
          isActive: patch.isActive ?? target.isActive,
          expiresAt: patch.expiresAt ?? target.expiresAt,
          maxSessions: patch.maxSessions ?? target.maxSessions,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as { error?: string; shareLink?: ShareLinkItem };
      if (!response.ok || !data.shareLink) {
        setError(data.error ?? text.updateFailed);
        return;
      }

      setLinks((current) => current.map((item) => (item.id === id ? data.shareLink! : item)));
      setDrafts((current) => ({
        ...current,
        [id]: {
          label: data.shareLink!.label ?? "",
          expiresAt: data.shareLink!.expiresAt ?? "",
          maxSessions: data.shareLink!.maxSessions?.toString() ?? "",
        },
      }));
    } catch {
      setError(text.networkFailed);
    } finally {
      setPending(false);
    }
  }

  async function confirmDeleteLink() {
    if (!confirmingLink) {
      setError(text.noDeleteLink);
      return;
    }

    setDeletingId(confirmingLink.id);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch(`/api/share-links/${confirmingLink.id}`, {
        method: "DELETE",
      });

      const data = (await response.json().catch(() => ({}))) as { error?: string; ok?: boolean };
      if (!response.ok || !data.ok) {
        setError(data.error ?? text.deleteFailed);
        return;
      }

      setLinks((current) => current.filter((item) => item.id !== confirmingLink.id));
      setDrafts((current) => {
        const next = { ...current };
        delete next[confirmingLink.id];
        return next;
      });
      setConfirmingLinkId(null);
    } catch {
      setError(text.networkFailed);
    } finally {
      setDeletingId(null);
    }
  }

  async function copyLink(code: string) {
    try {
      await navigator.clipboard.writeText(`${appUrl}/i/${code}`);
      setError(null);
      setNotice(text.copySuccess);
    } catch {
      setNotice(null);
      setError(text.copyFailed);
    }
  }

  return (
    <div className="stack-gap">
      <section className="section-card stack-gap workbench-panel">
        <div className="section-heading compact-heading">
          <div>
            <span className="badge-chip">{text.createBadge}</span>
            <h2>{text.createTitle}</h2>
            <p>{text.createDesc}</p>
          </div>
        </div>

        {projectStatus !== "PUBLISHED" ? (
          <div className="empty-state-panel subtle-empty">
            <p>{text.needPublish}</p>
          </div>
        ) : (
          <div className="form-grid three-columns">
            <label className="form-field">
              <span className="form-label">{text.label}</span>
              <input
                className="text-input"
                onChange={(event) => setCreateForm((current) => ({ ...current, label: event.target.value }))}
                placeholder={text.labelPlaceholder}
                value={createForm.label}
              />
            </label>
            <label className="form-field">
              <span className="form-label">{text.expiresAt}</span>
              <input
                className="text-input"
                onChange={(event) => setCreateForm((current) => ({ ...current, expiresAt: event.target.value }))}
                type="datetime-local"
                value={createForm.expiresAt}
              />
            </label>
            <label className="form-field">
              <span className="form-label">{text.maxSessions}</span>
              <input
                className="text-input"
                inputMode="numeric"
                onChange={(event) => setCreateForm((current) => ({ ...current, maxSessions: event.target.value }))}
                placeholder={text.maxPlaceholder}
                type="number"
                value={createForm.maxSessions}
              />
            </label>
          </div>
        )}

        <div className="editor-footer">
          <span className="helper-text wrap-anywhere">{text.shareHint}</span>
          <button className="primary-button" disabled={pending || projectStatus !== "PUBLISHED"} onClick={createLink} type="button">
            <Plus size={16} />
            {pending ? text.creating : text.createButton}
          </button>
        </div>
      </section>

      {error ? <p className="helper-text danger-text wrap-anywhere" role="alert">{error}</p> : null}
      {notice ? <p className="helper-text success-text wrap-anywhere" role="status">{notice}</p> : null}

      <section className="section-card stack-gap workbench-panel">
        <div className="section-heading compact-heading">
          <div>
            <span className="badge-chip">{text.listBadge}</span>
            <h2>{text.listTitle}</h2>
            <p>{text.listDesc}</p>
          </div>
        </div>

        <div className="stack-gap small-gap">
          {links.length ? (
            links.map((link) => (
              <article className="mini-card stack-gap share-manager-item" key={link.id}>
                <div className="row-between wrap-row">
                  <div>
                    <div className="tag-row">
                      <span className="tiny-pill wrap-anywhere">{link.label || text.untitled}</span>
                      <span className={`status-pill ${link.isActive ? "success" : "warning"}`}>{link.isActive ? text.active : text.disabled}</span>
                      <span className="tiny-pill">{text.started} {link.sessionsCount} \u6b21</span>
                    </div>
                  </div>
                  <button className="ghost-button" onClick={() => copyLink(link.code)} type="button">
                    <Copy size={16} />
                    {text.copy}
                  </button>
                </div>

                <div className="link-box">
                  <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                    <Link2 size={16} />
                    <span className="wrap-anywhere" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{`${appUrl}/i/${link.code}`}</span>
                  </div>
                </div>

                <div className="form-grid three-columns">
                  <label className="form-field">
                    <span className="form-label">{text.label}</span>
                    <input
                      className="text-input"
                      onChange={(event) =>
                        setDrafts((current) => ({
                          ...current,
                          [link.id]: {
                            label: event.target.value,
                            expiresAt: current[link.id]?.expiresAt ?? "",
                            maxSessions: current[link.id]?.maxSessions ?? "",
                          },
                        }))
                      }
                      value={drafts[link.id]?.label ?? ""}
                    />
                  </label>
                  <label className="form-field">
                    <span className="form-label">{text.expiresAt}</span>
                    <input
                      className="text-input"
                      onChange={(event) =>
                        setDrafts((current) => ({
                          ...current,
                          [link.id]: {
                            label: current[link.id]?.label ?? "",
                            expiresAt: event.target.value,
                            maxSessions: current[link.id]?.maxSessions ?? "",
                          },
                        }))
                      }
                      type="datetime-local"
                      value={drafts[link.id]?.expiresAt ?? ""}
                    />
                  </label>
                  <label className="form-field">
                    <span className="form-label">{text.maxSessions}</span>
                    <input
                      className="text-input"
                      onChange={(event) =>
                        setDrafts((current) => ({
                          ...current,
                          [link.id]: {
                            label: current[link.id]?.label ?? "",
                            expiresAt: current[link.id]?.expiresAt ?? "",
                            maxSessions: event.target.value,
                          },
                        }))
                      }
                      value={drafts[link.id]?.maxSessions ?? ""}
                      type="number"
                    />
                  </label>
                </div>

                <div className="editor-footer">
                  <span className="helper-text wrap-anywhere">{link.isActive ? text.disableHint : link.sessionsCount > 0 ? text.deleteBlockedHint : text.deleteHint}</span>
                  <div className="action-row wrap-row">
                    <button
                      className="secondary-button"
                      disabled={
                        pending ||
                        (
                          (drafts[link.id]?.label ?? "") === (link.label ?? "") &&
                          (drafts[link.id]?.expiresAt ?? "") === (link.expiresAt ?? "") &&
                          (drafts[link.id]?.maxSessions ?? "") === (link.maxSessions?.toString() ?? "")
                        )
                      }
                      onClick={() =>
                        updateLink(link.id, {
                          label: (drafts[link.id]?.label ?? "").trim() || null,
                          expiresAt: (drafts[link.id]?.expiresAt ?? "").trim() || null,
                          maxSessions: (drafts[link.id]?.maxSessions ?? "").trim()
                            ? Number(drafts[link.id]?.maxSessions ?? "")
                            : null,
                        })
                      }
                      type="button"
                    >
                      {pending ? text.saving : text.save}
                    </button>
                    <button className={link.isActive ? "ghost-button danger-ghost" : "secondary-button"} onClick={() => updateLink(link.id, { isActive: !link.isActive })} type="button">
                      {link.isActive ? text.disable : text.enable}
                    </button>
                    {!link.isActive ? (
                      <button
                        className="ghost-button danger-ghost"
                        disabled={deletingId === link.id || link.sessionsCount > 0}
                        onClick={() => setConfirmingLinkId(link.id)}
                        type="button"
                      >
                        {deletingId === link.id ? text.deleting : text.deleteForever}
                      </button>
                    ) : null}
                  </div>
                </div>
              </article>
            ))
          ) : (
            <div className="empty-state-panel">
              <p>{text.empty}</p>
            </div>
          )}
        </div>
      </section>

      {confirmingLink ? (
        <DialogModal
          ariaDescribedBy={confirmDescId}
          ariaLabelledBy={confirmTitleId}
          className="confirm-delete-modal"
          onClose={() => setConfirmingLinkId(null)}
        >
          <div className="section-heading compact-heading">
            <div>
              <span className="badge-chip">{text.confirmBadge}</span>
              <h2 id={confirmTitleId}>{text.confirmTitle}</h2>
              <p id={confirmDescId}>{text.confirmDesc}</p>
            </div>
          </div>

          <section className="mini-card stack-gap">
            <strong className="wrap-anywhere">{confirmingLink.label || text.untitled}</strong>
            <p className="helper-text wrap-anywhere">{`${appUrl}/i/${confirmingLink.code}`}</p>
          </section>

          <div className="editor-footer confirm-delete-actions">
            <button className="ghost-button" onClick={() => setConfirmingLinkId(null)} type="button">
              {text.confirmCancel}
            </button>
            <button className="ghost-button danger-ghost" disabled={deletingId === confirmingLink.id} onClick={confirmDeleteLink} type="button">
              <Trash2 size={16} />
              {deletingId === confirmingLink.id ? text.deletingNow : text.confirmDelete}
            </button>
          </div>
        </DialogModal>
      ) : null}
    </div>
  );
}
