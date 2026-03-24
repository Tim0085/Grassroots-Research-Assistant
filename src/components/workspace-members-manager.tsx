"use client";

import { Shield, UserPlus, Users, X } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DialogModal } from "@/components/dialog-modal";
import { formatDateTime } from "@/lib/utils";

type WorkspaceMemberRow = {
  userId: string;
  workspaceRole: "LEAD" | "MEMBER";
  joinedAt: string;
  name: string;
  email: string;
  globalRole: "ADMIN" | "MEMBER";
  isDisabled: boolean;
};

type WorkspaceMembersManagerProps = {
  workspaceId: string | null;
  workspaceName: string | null;
  workspaceArchivedAt: string | null;
  isAdmin: boolean;
  currentUserId: string;
  initialMembers: WorkspaceMemberRow[];
  selectionRequired?: boolean;
};

const text = {
  badge: "成员管理",
  title: "工作空间成员",
  subtitle: "通过邮箱将已有账号加入当前工作空间，并按空间内角色管理权限。",
  selectionRequired: "请先在顶部切换器中选择一个具体工作空间，再管理成员。",
  archivedHint: "当前工作空间已归档，仅管理员可继续查看和调整成员。",
  email: "成员邮箱",
  emailPlaceholder: "请输入已注册账号邮箱",
  role: "空间角色",
  status: "状态",
  admin: "管理员",
  lead: "组长",
  member: "成员",
  disabled: "已停用",
  enabled: "启用中",
  add: "添加成员",
  adding: "添加中...",
  joinedAt: "加入时间",
  actions: "操作",
  remove: "移除",
  removing: "移除中...",
  updateFailed: "更新成员失败。",
  addFailed: "添加成员失败。",
  removeFailed: "移除成员失败。",
  networkFailed: "网络异常，暂时无法完成成员管理操作。",
  current: "当前账号",
  empty: "当前工作空间还没有成员。",
  manage: "查看与管理",
  drawerBadge: "成员详情",
  drawerAdminDesc: "管理员可在这里调整空间角色或移除成员。",
  drawerLeadDesc: "组长可查看成员详情，并管理普通成员。",
  emailMeta: "邮箱",
  globalRole: "全局角色",
  close: "关闭",
  readOnlyHint: "该成员当前不可由你移除。",
};

export function WorkspaceMembersManager({
  workspaceId,
  workspaceName,
  workspaceArchivedAt,
  isAdmin,
  currentUserId,
  initialMembers,
  selectionRequired = false,
}: WorkspaceMembersManagerProps) {
  const router = useRouter();
  const drawerTitleId = useId();
  const drawerDescId = useId();
  const [members, setMembers] = useState(initialMembers);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"LEAD" | "MEMBER">("MEMBER");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedMemberUserId, setSelectedMemberUserId] = useState<string | null>(null);

  const selectedMember = useMemo(
    () => members.find((member) => member.userId === selectedMemberUserId) ?? null,
    [members, selectedMemberUserId],
  );

  function canRemoveMember(member: WorkspaceMemberRow) {
    return isAdmin || member.workspaceRole === "MEMBER";
  }

  async function addMember() {
    if (!workspaceId || !email.trim()) {
      return;
    }

    setAdding(true);
    setError(null);

    try {
      const response = await fetch(`/api/workspaces/${workspaceId}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          role: isAdmin ? role : "MEMBER",
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        member?: WorkspaceMemberRow;
      };

      if (!response.ok || !data.member) {
        setError(data.error ?? text.addFailed);
        return;
      }

      setMembers((current) => [...current, data.member!]);
      setEmail("");
      setRole("MEMBER");
      router.refresh();
    } catch {
      setError(text.networkFailed);
    } finally {
      setAdding(false);
    }
  }

  async function updateMemberRole(member: WorkspaceMemberRow, nextRole: "LEAD" | "MEMBER") {
    if (!workspaceId) {
      return;
    }

    setPendingId(member.userId);
    setError(null);

    try {
      const response = await fetch(`/api/workspaces/${workspaceId}/members/${member.userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: nextRole }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        member?: WorkspaceMemberRow;
      };

      if (!response.ok || !data.member) {
        setError(data.error ?? text.updateFailed);
        return;
      }

      setMembers((current) => current.map((item) => (item.userId === member.userId ? data.member! : item)));
      router.refresh();
    } catch {
      setError(text.networkFailed);
    } finally {
      setPendingId(null);
    }
  }

  async function removeMember(member: WorkspaceMemberRow) {
    if (!workspaceId) {
      return;
    }

    setPendingId(member.userId);
    setError(null);

    try {
      const response = await fetch(`/api/workspaces/${workspaceId}/members/${member.userId}`, {
        method: "DELETE",
      });

      const data = (await response.json().catch(() => ({}))) as { error?: string; ok?: boolean };
      if (!response.ok || !data.ok) {
        setError(data.error ?? text.removeFailed);
        return;
      }

      setMembers((current) => current.filter((item) => item.userId !== member.userId));
      setSelectedMemberUserId((current) => (current === member.userId ? null : current));
      router.refresh();
    } catch {
      setError(text.networkFailed);
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="page-section stack-gap">
      <section className="section-card stack-gap">
        <div className="section-heading compact-heading">
          <div>
            <span className="badge-chip">{text.badge}</span>
            <h1>{workspaceName ? `${workspaceName} · ${text.title}` : text.title}</h1>
            <p>{selectionRequired ? text.selectionRequired : text.subtitle}</p>
          </div>
        </div>

        {workspaceArchivedAt ? <p className="helper-text warning-text">{text.archivedHint}</p> : null}
        {error ? (
          <p className="helper-text danger-text wrap-anywhere" role="alert">
            {error}
          </p>
        ) : null}

        {workspaceId && !selectionRequired ? (
          <>
            <div className="form-grid three-columns">
              <label className="form-field">
                <span className="form-label">{text.email}</span>
                <input
                  className="text-input"
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={text.emailPlaceholder}
                  value={email}
                />
              </label>

              {isAdmin ? (
                <label className="form-field">
                  <span className="form-label">{text.role}</span>
                  <select
                    className="select-input"
                    onChange={(event) => setRole(event.target.value as "LEAD" | "MEMBER")}
                    value={role}
                  >
                    <option value="MEMBER">{text.member}</option>
                    <option value="LEAD">{text.lead}</option>
                  </select>
                </label>
              ) : (
                <div className="form-field subtle-field-note">
                  <span className="form-label">{text.role}</span>
                  <p className="helper-text">组长只能把用户添加为普通成员。</p>
                </div>
              )}
            </div>

            <div className="editor-footer">
              <span className="helper-text">仅支持通过已注册账号邮箱加入，不发送邀请邮件。</span>
              <button className="primary-button" disabled={adding} onClick={() => void addMember()} type="button">
                <UserPlus size={16} />
                {adding ? text.adding : text.add}
              </button>
            </div>
          </>
        ) : null}
      </section>

      <section className="section-card stack-gap">
        <div className="section-heading compact-heading">
          <div>
            <span className="badge-chip">{text.badge}</span>
            <h2>{text.title}</h2>
          </div>
        </div>

        {workspaceId && members.length ? (
          <>
            <div className="management-table-shell">
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>成员</th>
                      <th>{text.role}</th>
                      <th>{text.joinedAt}</th>
                      <th>{text.actions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {members.map((member) => {
                      const pending = pendingId === member.userId;
                      const canRemove = canRemoveMember(member);

                      return (
                        <tr key={member.userId}>
                          <td>
                            <div className="cell-title">{member.name}</div>
                            <div className="cell-subtitle">{member.email}</div>
                            <div className="tag-row">
                              {member.userId === currentUserId ? <span className="tiny-pill">{text.current}</span> : null}
                              <span className="tiny-pill">{member.globalRole === "ADMIN" ? text.admin : text.member}</span>
                              {member.isDisabled ? <span className="tiny-pill">{text.disabled}</span> : null}
                            </div>
                          </td>
                          <td>
                            {isAdmin ? (
                              <select
                                className="select-input"
                                disabled={pending}
                                onChange={(event) =>
                                  void updateMemberRole(member, event.target.value as "LEAD" | "MEMBER")
                                }
                                value={member.workspaceRole}
                              >
                                <option value="MEMBER">{text.member}</option>
                                <option value="LEAD">{text.lead}</option>
                              </select>
                            ) : (
                              <span className={`status-pill ${member.workspaceRole === "LEAD" ? "warning" : "success"}`}>
                                {member.workspaceRole === "LEAD" ? text.lead : text.member}
                              </span>
                            )}
                          </td>
                          <td>{formatDateTime(member.joinedAt)}</td>
                          <td>
                            {canRemove ? (
                              <button
                                className="ghost-button danger-ghost"
                                disabled={pending}
                                onClick={() => void removeMember(member)}
                                type="button"
                              >
                                <X size={16} />
                                {pending ? text.removing : text.remove}
                              </button>
                            ) : (
                              <span className="helper-text">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="management-mobile-list" role="list">
              {members.map((member) => {
                const pending = pendingId === member.userId;
                return (
                  <article className="mini-card management-card" key={`mobile-${member.userId}`} role="listitem">
                    <div className="management-card-head">
                      <div className="management-card-copy">
                        <div className="cell-title">{member.name}</div>
                        <div className="cell-subtitle">{member.email}</div>
                      </div>
                      <span className={`status-pill ${member.workspaceRole === "LEAD" ? "warning" : "success"}`}>
                        {member.workspaceRole === "LEAD" ? text.lead : text.member}
                      </span>
                    </div>

                    <div className="tag-row">
                      <span className="tiny-pill">{member.globalRole === "ADMIN" ? text.admin : text.member}</span>
                      {member.userId === currentUserId ? <span className="tiny-pill">{text.current}</span> : null}
                      {member.isDisabled ? <span className="tiny-pill">{text.disabled}</span> : null}
                    </div>

                    <div className="management-card-meta-grid">
                      <div className="management-card-meta">
                        <span>{text.joinedAt}</span>
                        <strong>{formatDateTime(member.joinedAt)}</strong>
                      </div>
                    </div>

                    <div className="management-card-actions">
                      <button
                        className="ghost-button"
                        disabled={pending}
                        onClick={() => setSelectedMemberUserId(member.userId)}
                        type="button"
                      >
                        {pending ? text.removing : text.manage}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        ) : (
          <div className="empty-state-panel">
            {selectionRequired ? <Shield size={18} /> : <Users size={18} />}
            <p>{selectionRequired ? text.selectionRequired : text.empty}</p>
          </div>
        )}
      </section>

      {selectedMember ? (
        <DialogModal
          ariaDescribedBy={drawerDescId}
          ariaLabelledBy={drawerTitleId}
          className="management-drawer-modal"
          onClose={() => setSelectedMemberUserId(null)}
        >
          <div className="management-drawer-shell">
            <div className="section-heading compact-heading management-drawer-head">
              <div>
                <span className="badge-chip">{text.drawerBadge}</span>
                <h2 className="wrap-anywhere" id={drawerTitleId}>
                  {selectedMember.name}
                </h2>
                <p className="wrap-anywhere" id={drawerDescId}>
                  {isAdmin ? text.drawerAdminDesc : text.drawerLeadDesc}
                </p>
              </div>
            </div>

            <section className="mini-card stack-gap management-drawer-summary">
              <div className="management-card-meta-grid">
                <div className="management-card-meta">
                  <span>{text.emailMeta}</span>
                  <strong className="wrap-anywhere">{selectedMember.email}</strong>
                </div>
                <div className="management-card-meta">
                  <span>{text.joinedAt}</span>
                  <strong>{formatDateTime(selectedMember.joinedAt)}</strong>
                </div>
                <div className="management-card-meta">
                  <span>{text.globalRole}</span>
                  <strong>{selectedMember.globalRole === "ADMIN" ? text.admin : text.member}</strong>
                </div>
                <div className="management-card-meta">
                  <span>{text.status}</span>
                  <strong>{selectedMember.isDisabled ? text.disabled : text.enabled}</strong>
                </div>
              </div>

              <div className="tag-row">
                <span className={`status-pill ${selectedMember.workspaceRole === "LEAD" ? "warning" : "success"}`}>
                  {selectedMember.workspaceRole === "LEAD" ? text.lead : text.member}
                </span>
                {selectedMember.userId === currentUserId ? <span className="tiny-pill">{text.current}</span> : null}
              </div>
            </section>

            {isAdmin ? (
              <label className="form-field management-drawer-field">
                <span className="form-label">{text.role}</span>
                <select
                  className="select-input"
                  disabled={pendingId === selectedMember.userId}
                  onChange={(event) =>
                    void updateMemberRole(selectedMember, event.target.value as "LEAD" | "MEMBER")
                  }
                  value={selectedMember.workspaceRole}
                >
                  <option value="MEMBER">{text.member}</option>
                  <option value="LEAD">{text.lead}</option>
                </select>
              </label>
            ) : (
              <div className="mini-card management-drawer-note">
                <span className="helper-text">{text.readOnlyHint}</span>
              </div>
            )}

            <div className="editor-footer management-drawer-actions">
              <button className="ghost-button" onClick={() => setSelectedMemberUserId(null)} type="button">
                {text.close}
              </button>
              {canRemoveMember(selectedMember) ? (
                <button
                  className="ghost-button danger-ghost"
                  disabled={pendingId === selectedMember.userId}
                  onClick={() => void removeMember(selectedMember)}
                  type="button"
                >
                  <X size={16} />
                  {pendingId === selectedMember.userId ? text.removing : text.remove}
                </button>
              ) : (
                <span className="helper-text management-drawer-helper">{text.readOnlyHint}</span>
              )}
            </div>
          </div>
        </DialogModal>
      ) : null}
    </div>
  );
}
