"use client";

import { useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DialogModal } from "@/components/dialog-modal";
import { formatDateTime } from "@/lib/utils";

type UserRow = {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "MEMBER";
  isDisabled: boolean;
  createdAt: string;
  updatedAt: string;
};

type AdminUsersManagerProps = {
  initialUsers: UserRow[];
  currentUserId: string;
};

const text = {
  badge: "管理员",
  title: "用户管理",
  subtitle: "首个注册账号会自动成为管理员，管理员可调整角色并停用账号。",
  updateFailed: "更新失败",
  networkFailed: "网络异常，暂时无法更新用户状态。",
  users: "用户",
  role: "角色",
  status: "状态",
  createdAt: "注册时间",
  actions: "操作",
  current: "当前账号",
  admin: "管理员",
  member: "成员",
  disabled: "已停用",
  enabled: "启用中",
  processing: "处理中...",
  enable: "启用",
  disable: "停用",
  manage: "查看与管理",
  drawerBadge: "用户详情",
  drawerDesc: "在这里调整全局角色与账号状态。",
  email: "邮箱",
  close: "关闭",
};

export function AdminUsersManager({ initialUsers, currentUserId }: AdminUsersManagerProps) {
  const router = useRouter();
  const drawerTitleId = useId();
  const drawerDescId = useId();
  const [users, setUsers] = useState(initialUsers);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const selectedUser = useMemo(
    () => users.find((user) => user.id === selectedUserId) ?? null,
    [selectedUserId, users],
  );

  async function updateUser(user: UserRow, patch: Partial<Pick<UserRow, "role" | "isDisabled">>) {
    setPendingId(user.id);
    setError(null);

    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: patch.role ?? user.role,
          isDisabled: patch.isDisabled ?? user.isDisabled,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as { error?: string; user?: UserRow };

      if (!response.ok || !data.user) {
        setError(data.error ?? text.updateFailed);
        return;
      }

      setUsers((current) => current.map((item) => (item.id === data.user!.id ? data.user! : item)));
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
        <div className="section-heading">
          <div>
            <span className="badge-chip">{text.badge}</span>
            <h1>{text.title}</h1>
            <p>{text.subtitle}</p>
          </div>
        </div>

        {error ? (
          <p className="helper-text danger-text wrap-anywhere" role="alert">
            {error}
          </p>
        ) : null}

        <div className="management-table-shell">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{text.users}</th>
                  <th>{text.role}</th>
                  <th>{text.status}</th>
                  <th>{text.createdAt}</th>
                  <th>{text.actions}</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => {
                  const pending = pendingId === user.id;
                  return (
                    <tr key={user.id}>
                      <td>
                        <div className="cell-title">{user.name}</div>
                        <div className="cell-subtitle">{user.email}</div>
                        {user.id === currentUserId ? <span className="tiny-pill">{text.current}</span> : null}
                      </td>
                      <td>
                        <select
                          className="select-input"
                          disabled={pending}
                          onChange={(event) => updateUser(user, { role: event.target.value as UserRow["role"] })}
                          value={user.role}
                        >
                          <option value="ADMIN">{text.admin}</option>
                          <option value="MEMBER">{text.member}</option>
                        </select>
                      </td>
                      <td>
                        <span className={`status-pill ${user.isDisabled ? "danger" : "success"}`}>
                          {user.isDisabled ? text.disabled : text.enabled}
                        </span>
                      </td>
                      <td>{formatDateTime(user.createdAt)}</td>
                      <td>
                        <button
                          className={user.isDisabled ? "secondary-button" : "ghost-button danger-ghost"}
                          disabled={pending}
                          onClick={() => updateUser(user, { isDisabled: !user.isDisabled })}
                          type="button"
                        >
                          {pending ? text.processing : user.isDisabled ? text.enable : text.disable}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="management-mobile-list" role="list">
          {users.map((user) => {
            const pending = pendingId === user.id;
            return (
              <article className="mini-card management-card" key={`mobile-${user.id}`} role="listitem">
                <div className="management-card-head">
                  <div className="management-card-copy">
                    <div className="cell-title">{user.name}</div>
                    <div className="cell-subtitle">{user.email}</div>
                  </div>
                  <span className={`status-pill ${user.isDisabled ? "danger" : "success"}`}>
                    {user.isDisabled ? text.disabled : text.enabled}
                  </span>
                </div>

                <div className="tag-row">
                  <span className="tiny-pill">{user.role === "ADMIN" ? text.admin : text.member}</span>
                  {user.id === currentUserId ? <span className="tiny-pill">{text.current}</span> : null}
                </div>

                <div className="management-card-meta-grid">
                  <div className="management-card-meta">
                    <span>{text.createdAt}</span>
                    <strong>{formatDateTime(user.createdAt)}</strong>
                  </div>
                </div>

                <div className="management-card-actions">
                  <button
                    className="ghost-button"
                    disabled={pending}
                    onClick={() => setSelectedUserId(user.id)}
                    type="button"
                  >
                    {pending ? text.processing : text.manage}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {selectedUser ? (
        <DialogModal
          ariaDescribedBy={drawerDescId}
          ariaLabelledBy={drawerTitleId}
          className="management-drawer-modal"
          onClose={() => setSelectedUserId(null)}
        >
          <div className="management-drawer-shell">
            <div className="section-heading compact-heading management-drawer-head">
              <div>
                <span className="badge-chip">{text.drawerBadge}</span>
                <h2 className="wrap-anywhere" id={drawerTitleId}>
                  {selectedUser.name}
                </h2>
                <p className="wrap-anywhere" id={drawerDescId}>
                  {text.drawerDesc}
                </p>
              </div>
            </div>

            <section className="mini-card stack-gap management-drawer-summary">
              <div className="management-card-meta-grid">
                <div className="management-card-meta">
                  <span>{text.email}</span>
                  <strong className="wrap-anywhere">{selectedUser.email}</strong>
                </div>
                <div className="management-card-meta">
                  <span>{text.createdAt}</span>
                  <strong>{formatDateTime(selectedUser.createdAt)}</strong>
                </div>
                <div className="management-card-meta">
                  <span>{text.status}</span>
                  <strong>{selectedUser.isDisabled ? text.disabled : text.enabled}</strong>
                </div>
              </div>

              <div className="tag-row">
                <span className="tiny-pill">{selectedUser.role === "ADMIN" ? text.admin : text.member}</span>
                {selectedUser.id === currentUserId ? <span className="tiny-pill">{text.current}</span> : null}
              </div>
            </section>

            <label className="form-field management-drawer-field">
              <span className="form-label">{text.role}</span>
              <select
                className="select-input"
                disabled={pendingId === selectedUser.id}
                onChange={(event) =>
                  updateUser(selectedUser, { role: event.target.value as UserRow["role"] })
                }
                value={selectedUser.role}
              >
                <option value="ADMIN">{text.admin}</option>
                <option value="MEMBER">{text.member}</option>
              </select>
            </label>

            <div className="editor-footer management-drawer-actions">
              <button className="ghost-button" onClick={() => setSelectedUserId(null)} type="button">
                {text.close}
              </button>
              <button
                className={selectedUser.isDisabled ? "secondary-button" : "ghost-button danger-ghost"}
                disabled={pendingId === selectedUser.id}
                onClick={() => updateUser(selectedUser, { isDisabled: !selectedUser.isDisabled })}
                type="button"
              >
                {pendingId === selectedUser.id ? text.processing : selectedUser.isDisabled ? text.enable : text.disable}
              </button>
            </div>
          </div>
        </DialogModal>
      ) : null}
    </div>
  );
}
