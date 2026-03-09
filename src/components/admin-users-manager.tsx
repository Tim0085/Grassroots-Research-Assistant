"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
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
  title: "\u7528\u6237\u7ba1\u7406",
  subtitle: "\u9996\u4e2a\u6ce8\u518c\u8d26\u53f7\u4f1a\u81ea\u52a8\u6210\u4e3a\u7ba1\u7406\u5458\uff0c\u7ba1\u7406\u5458\u53ef\u8c03\u6574\u89d2\u8272\u5e76\u505c\u7528\u8d26\u53f7\u3002",
  updateFailed: "\u66f4\u65b0\u5931\u8d25",
  networkFailed: "\u7f51\u7edc\u5f02\u5e38\uff0c\u6682\u65f6\u65e0\u6cd5\u66f4\u65b0\u7528\u6237\u72b6\u6001\u3002",
  users: "\u7528\u6237",
  role: "\u89d2\u8272",
  status: "\u72b6\u6001",
  createdAt: "\u6ce8\u518c\u65f6\u95f4",
  actions: "\u64cd\u4f5c",
  current: "\u5f53\u524d\u8d26\u53f7",
  admin: "\u7ba1\u7406\u5458",
  member: "\u6210\u5458",
  disabled: "\u5df2\u505c\u7528",
  enabled: "\u542f\u7528\u4e2d",
  processing: "\u5904\u7406\u4e2d...",
  enable: "\u542f\u7528",
  disable: "\u505c\u7528",
};

export function AdminUsersManager({ initialUsers, currentUserId }: AdminUsersManagerProps) {
  const router = useRouter();
  const [users, setUsers] = useState(initialUsers);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
            <span className="badge-chip">管理员</span>
            <h1>{text.title}</h1>
            <p>{text.subtitle}</p>
          </div>
        </div>

        {error ? <p className="helper-text danger-text wrap-anywhere" role="alert">{error}</p> : null}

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
      </section>
    </div>
  );
}
