"use client";

import Link from "next/link";
import { Copy, Eye, FileDown, FileJson, Trash2 } from "lucide-react";
import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { DialogModal } from "@/components/dialog-modal";
import { ProjectForm, type ProjectEditorState } from "@/components/project-form";
import { RecomputeAnalysisButton } from "@/components/recompute-analysis-button";
import { formatDateTime } from "@/lib/utils";
import {
  buildSessionExportPayload,
  downloadSessionExcel,
  downloadSessionJson,
} from "@/lib/session-export";

type ShareLinkItem = {
  id: string;
  code: string;
  label: string | null;
  isActive: boolean;
  expiresAt: string | null;
  maxSessions: number | null;
  sessionsCount: number;
};

type SessionTurn = {
  id: string;
  askedPrompt: string;
  answerText: string;
  promptType: "MAIN" | "FOLLOWUP";
  createdAt: string;
  audioUrl: string | null;
};

type SessionItem = {
  id: string;
  publicToken: string;
  respondentName: string | null;
  respondentIp: string | null;
  respondentMeta: Record<string, string>;
  status: "ACTIVE" | "COMPLETED" | "ABANDONED";
  startedAt: string;
  endedAt: string | null;
  summaryText: string | null;
  tags: string[];
  turns: SessionTurn[];
};

type SnapshotItem = {
  id: string;
  createdAt: string;
  metricsJson: string;
};

type ProjectWorkbenchProps = {
  projectId: string;
  projectName: string;
  workspaceName: string;
  createdByName: string;
  deleteRequestedAt: string | null;
  deleteRequestedByName: string | null;
  isAdmin: boolean;
  updatedAt: string;
  status: "DRAFT" | "PUBLISHED";
  initialEditorState: ProjectEditorState;
  shareLinks: ShareLinkItem[];
  sessions: SessionItem[];
  latestSnapshot: SnapshotItem | null;
  initialSuccessFlash: "draft-saved" | "project-published" | null;
};

type SessionFilter = "ALL" | "COMPLETED" | "ACTIVE";
type WorkbenchView = "SETUP" | "SESSIONS" | "SHARE_REPORT";
type WorkbenchSuccessModal = null | "draft-saved" | "project-published";
type InspectorPhase = "idle" | "opening" | "open" | "closing";

const text = {
  workspaceBadge: "\u9879\u76ee\u5de5\u4f5c\u53f0",
  createdBy: "\u521b\u5efa\u4eba\uff1a",
  updatedAt: "\u66f4\u65b0\u4e8e",
  published: "\u5df2\u53d1\u5e03",
  draft: "\u8349\u7a3f",
  share: "\u5206\u4eab\u7ba1\u7406",
  analysis: "\u5206\u6790\u770b\u677f",
  setupTab: "\u9879\u76ee\u8bbe\u7f6e",
  sessionsTab: "\u8bbf\u8c08\u8bb0\u5f55",
  shareReportTab: "\u5206\u4eab\u4e0e\u62a5\u544a",
  setupIntro: "\u96c6\u4e2d\u7ef4\u62a4\u95ee\u9898\u3001\u63d0\u793a\u8bcd\u548c\u53d1\u5e03\u8bbe\u7f6e\u3002",
  sessionsIntro: "\u53ea\u770b\u5f53\u524d\u4f1a\u8bdd\u8fdb\u5ea6\u3001\u6458\u8981\u548c\u9010\u8f6e\u5185\u5bb9\u3002",
  shareReportIntro: "\u5728\u4e00\u4e2a\u89c6\u56fe\u91cc\u7ba1\u7406\u5206\u4eab\u94fe\u63a5\u3001\u7edf\u8ba1\u548c\u9879\u76ee\u6458\u8981\u3002",
  copyDone: "\u5206\u4eab\u94fe\u63a5\u5df2\u590d\u5236\u3002",
  copyFailed: "\u65e0\u6cd5\u590d\u5236\u5206\u4eab\u94fe\u63a5\uff0c\u8bf7\u624b\u52a8\u590d\u5236\u3002",
  deleteConfirm: "\u786e\u8ba4\u5220\u9664\u8fd9\u6761\u4f1a\u8bdd\u8bb0\u5f55\u5417\uff1f\u6b64\u64cd\u4f5c\u65e0\u6cd5\u64a4\u9500\u3002",
  deleteFailed: "\u5220\u9664\u5931\u8d25\u3002",
  networkFailed: "\u7f51\u7edc\u5f02\u5e38\uff0c\u6682\u65f6\u65e0\u6cd5\u5b8c\u6210\u64cd\u4f5c\u3002",
  sessionsBadge: "\u4f1a\u8bdd\u8bb0\u5f55",
  sessionsTitle: "\u8bbf\u8c08\u4f1a\u8bdd",
  sessionsDesc: "\u6309\u72b6\u6001\u67e5\u770b\u8fdb\u884c\u4e2d\u548c\u5df2\u5b8c\u6210\u7684\u771f\u4eba\u8bbf\u8c08\u3002",
  all: "\u5168\u90e8",
  completed: "\u5df2\u5b8c\u6210",
  active: "\u8fdb\u884c\u4e2d",
  abandoned: "\u5df2\u653e\u5f03",
  turns: "\u8f6e\u6b21",
  anonymous: "\u533f\u540d\u53d7\u8bbf\u8005",
  startedAt: "\u5f00\u59cb\u4e8e",
  duration: "\u65f6\u957f",
  view: "\u67e5\u770b",
  deleting: "\u5220\u9664\u4e2d...",
  delete: "\u5220\u9664",
  noSummary: "\u6682\u65e0\u6458\u8981\u3002",
  emptySessions: "\u5f53\u524d\u7b5b\u9009\u6761\u4ef6\u4e0b\u6682\u65e0\u4f1a\u8bdd\u8bb0\u5f55\u3002",
  metricsBadge: "\u7edf\u8ba1",
  metricsTitle: "\u9879\u76ee\u7edf\u8ba1",
  startedCount: "\u5f00\u59cb\u6570",
  completedCount: "\u5b8c\u6210\u6570",
  completionRate: "\u5b8c\u6210\u7387",
  avgMinutes: "\u5e73\u5747\u65f6\u957f",
  avgTurns: "\u5e73\u5747\u8f6e\u6b21",
  shareBadge: "\u5206\u4eab",
  shareTitle: "\u5206\u4eab\u94fe\u63a5",
  shareDesc: "\u5f53\u524d\u9879\u76ee\u7684\u516c\u5f00\u8bbf\u95ee\u5165\u53e3\u3002",
  manage: "\u7ba1\u7406",
  untitledLink: "\u672a\u547d\u540d\u94fe\u63a5",
  enabled: "\u542f\u7528\u4e2d",
  disabled: "\u5df2\u505c\u7528",
  shareEmptyPublished: "\u5f53\u524d\u8fd8\u6ca1\u6709\u5206\u4eab\u94fe\u63a5\uff0c\u8bf7\u524d\u5f80\u5206\u4eab\u7ba1\u7406\u9875\u521b\u5efa\u3002",
  shareEmptyDraft: "\u8bf7\u5148\u53d1\u5e03\u9879\u76ee\uff0c\u518d\u521b\u5efa\u5206\u4eab\u94fe\u63a5\u3002",
  reportBadge: "\u62a5\u544a",
  reportTitle: "\u9879\u76ee\u62a5\u544a",
  reportDesc: "\u57fa\u4e8e\u771f\u4eba\u8bbf\u8c08\u8bb0\u5f55\u751f\u6210\u5f53\u524d\u9879\u76ee\u6458\u8981\u3002",
  reportGeneratedAt: "\u6700\u8fd1\u751f\u6210\u4e8e",
  reportEmpty: "\u5f53\u524d\u8fd8\u6ca1\u6709\u62a5\u544a\u5feb\u7167\uff0c\u70b9\u51fb\u4e0a\u65b9\u6309\u94ae\u5373\u53ef\u57fa\u4e8e\u73b0\u6709\u8bbf\u8c08\u8bb0\u5f55\u751f\u6210\u3002",
  reportHint: "\u53ea\u4fdd\u7559\u5173\u952e\u6807\u7b7e\u548c\u6700\u8fd1\u5feb\u7167\uff0c\u907f\u514d\u5728\u8be6\u60c5\u9875\u91cc\u540c\u65f6\u5c55\u5f00\u8fc7\u591a\u56fe\u8868\u3002",
  detailBadge: "\u4f1a\u8bdd\u8be6\u60c5",
  respondentInfo: "\u53d7\u8bbf\u8005\u4fe1\u606f",
  respondentEmpty: "\u672a\u586b\u5199\u53d7\u8bbf\u8005\u57fa\u7840\u4fe1\u606f\u3002",
  content: "\u8bbf\u8c08\u5185\u5bb9",
  objective: "\u7814\u7a76\u76ee\u6807",
  workspace: "\u5de5\u4f5c\u7a7a\u95f4",
  projectStatus: "\u9879\u76ee\u72b6\u6001",
  liveSessions: "\u8fdb\u884c\u4e2d\u4f1a\u8bdd",
  totalSessions: "\u7d2f\u8ba1\u4f1a\u8bdd",
  mainPrompt: "\u4e3b\u95ee\u9898",
  followUp: "AI \u8ffd\u95ee",
  exportExcel: "\u5bfc\u51fa Excel",
  exportJson: "\u5bfc\u51fa JSON",
  exportExcelFailed: "\u5bfc\u51fa Excel \u5931\u8d25\u3002",
  exportJsonFailed: "\u5bfc\u51fa JSON \u5931\u8d25\u3002",
  exporting: "\u5bfc\u51fa\u4e2d...",
  close: "\u5173\u95ed",
  copy: "\u590d\u5236",
  draftSavedTitle: "草稿保存成功",
  draftSavedDesc: "当前修改已经保存，你可以继续编辑问题、提示词和发布设置。",
  publishSuccessTitle: "项目发布成功",
  publishSuccessDesc: "项目已经可以分享给受访者；分享入口在项目工作台的“分享管理”。",
  continueEditing: "继续查看项目",
  goShare: "前往分享管理",
};

function getSessionLabel(status: SessionItem["status"]) {
  if (status === "COMPLETED") return text.completed;
  if (status === "ACTIVE") return text.active;
  return text.abandoned;
}

function durationMinutes(startedAt: string, endedAt: string | null) {
  if (!endedAt) return "-";
  const diff = new Date(endedAt).getTime() - new Date(startedAt).getTime();
  return `${Math.max(1, Math.round(diff / 60000))} \u5206\u949f`;
}

function supportsWorkbenchMotion() {
  return typeof window !== "undefined" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function ProjectWorkbench({
  projectId,
  projectName,
  workspaceName,
  createdByName,
  deleteRequestedAt,
  deleteRequestedByName,
  isAdmin,
  updatedAt,
  status,
  initialEditorState,
  shareLinks,
  sessions,
  latestSnapshot,
  initialSuccessFlash,
}: ProjectWorkbenchProps) {
  const router = useRouter();
  const pathname = usePathname();
  const tabsBaseId = useId();
  const sessionDetailTitleId = useId();
  const sessionDetailDescId = useId();
  const successModalTitleId = useId();
  const successModalDescId = useId();
  const [filter, setFilter] = useState<SessionFilter>("ALL");
  const [view, setView] = useState<WorkbenchView>(status === "DRAFT" ? "SETUP" : "SESSIONS");
  const [selectedSession, setSelectedSession] = useState<SessionItem | null>(null);
  const [inspectorPhase, setInspectorPhase] = useState<InspectorPhase>("idle");
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);
  const [copyNotice, setCopyNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<"excel" | "json" | null>(null);
  const [successModal, setSuccessModal] = useState<WorkbenchSuccessModal>(null);
  const activePanelRef = useRef<HTMLDivElement | null>(null);
  const sessionDetailCardRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<WorkbenchView, HTMLButtonElement | null>>({
    SETUP: null,
    SESSIONS: null,
    SHARE_REPORT: null,
  });

  useEffect(() => {
    if (!initialSuccessFlash) {
      return;
    }

    setSuccessModal(initialSuccessFlash);
    router.replace(pathname, { scroll: false });
  }, [initialSuccessFlash, pathname, router]);

  useEffect(() => {
    if (!selectedSession) {
      setInspectorPhase("idle");
    }
  }, [selectedSession]);

  useEffect(() => {
    const panel = activePanelRef.current;
    if (!panel || !supportsWorkbenchMotion()) {
      return;
    }

    const animation = panel.animate(
      [
        {
          opacity: 0.42,
          transform: "translate3d(0, 10px, 0) scale(0.996)",
        },
        {
          opacity: 1,
          transform: "translate3d(0, 0, 0) scale(1)",
        },
      ],
      {
        duration: 220,
        easing: "cubic-bezier(0.2, 0.9, 0.2, 1)",
        fill: "both",
      },
    );

    return () => {
      animation.cancel();
    };
  }, [view]);

  useEffect(() => {
    if (!selectedSession || inspectorPhase !== "opening") {
      return;
    }

    const inspector = sessionDetailCardRef.current;
    const source = document.querySelector<HTMLElement>(`[data-session-card-id="${selectedSession.id}"]`);

    if (!inspector || !source || !supportsWorkbenchMotion()) {
      setInspectorPhase("open");
      return;
    }

    const sourceRect = source.getBoundingClientRect();
    const inspectorRect = inspector.getBoundingClientRect();
    const translateX = sourceRect.left - inspectorRect.left;
    const translateY = sourceRect.top - inspectorRect.top;
    const scaleX = sourceRect.width / Math.max(inspectorRect.width, 1);
    const scaleY = sourceRect.height / Math.max(inspectorRect.height, 1);
    let cancelled = false;

    const animation = inspector.animate(
      [
        {
          opacity: 0.82,
          transform: `translate3d(${translateX}px, ${translateY}px, 0) scale(${scaleX}, ${scaleY})`,
        },
        {
          opacity: 1,
          transform: "translate3d(0, 0, 0) scale(1)",
        },
      ],
      {
        duration: 300,
        easing: "cubic-bezier(0.2, 0.9, 0.2, 1)",
        fill: "both",
      },
    );

    animation.finished
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) {
          setInspectorPhase("open");
        }
      });

    return () => {
      cancelled = true;
      animation.cancel();
    };
  }, [inspectorPhase, selectedSession]);

  const filteredSessions = useMemo(() => {
    if (filter === "ALL") return sessions;
    return sessions.filter((session) => session.status === filter);
  }, [filter, sessions]);

  const metrics = useMemo(() => {
    const completed = sessions.filter((session) => session.status === "COMPLETED");
    const completionRate = sessions.length ? Math.round((completed.length / sessions.length) * 100) : 0;
    const averageTurns = completed.length
      ? (completed.reduce((sum, session) => sum + session.turns.length, 0) / completed.length).toFixed(1)
      : "0.0";
    const averageMinutes = completed.length
      ? (
          completed.reduce((sum, session) => {
            if (!session.endedAt) return sum;
            return sum + (new Date(session.endedAt).getTime() - new Date(session.startedAt).getTime()) / 60000;
          }, 0) / completed.length
        ).toFixed(1)
      : "0.0";

    return {
      started: sessions.length,
      completed: completed.length,
      completionRate,
      averageTurns,
      averageMinutes,
    };
  }, [sessions]);

  const snapshot = useMemo(() => {
    if (!latestSnapshot?.metricsJson) return null;
    try {
      return JSON.parse(latestSnapshot.metricsJson) as {
        sessions?: number;
        topTags?: Array<{ tag: string; count: number }>;
      };
    } catch {
      return null;
    }
  }, [latestSnapshot]);

  const activeSessionCount = useMemo(
    () => sessions.filter((session) => session.status === "ACTIVE").length,
    [sessions],
  );

  const tabs = useMemo(
    () =>
      ([
        { id: "SETUP", label: text.setupTab, note: text.setupIntro },
        { id: "SESSIONS", label: text.sessionsTab, note: text.sessionsIntro, count: sessions.length },
        { id: "SHARE_REPORT", label: text.shareReportTab, note: text.shareReportIntro, count: shareLinks.length },
      ] as Array<{ id: WorkbenchView; label: string; note: string; count?: number }>).map((tab) => ({
        ...tab,
        panelId: `${tabsBaseId}-${tab.id.toLowerCase()}-panel`,
        tabId: `${tabsBaseId}-${tab.id.toLowerCase()}-tab`,
      })),
    [shareLinks.length, sessions.length, tabsBaseId],
  );

  const currentTab = tabs.find((item) => item.id === view) ?? tabs[0];

  function focusTabByIndex(index: number) {
    const nextTab = tabs[(index + tabs.length) % tabs.length];
    tabRefs.current[nextTab.id]?.focus();
  }

  function handleTabKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        event.preventDefault();
        focusTabByIndex(index + 1);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        event.preventDefault();
        focusTabByIndex(index - 1);
        break;
      case "Home":
        event.preventDefault();
        focusTabByIndex(0);
        break;
      case "End":
        event.preventDefault();
        focusTabByIndex(tabs.length - 1);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        setView(tabs[index].id);
        break;
      default:
        break;
    }
  }

  function openSessionInspector(session: SessionItem) {
    setSelectedSession(session);
    setInspectorPhase("opening");
  }

  function closeSessionInspector() {
    if (!selectedSession || inspectorPhase === "closing") {
      return;
    }

    const inspector = sessionDetailCardRef.current;
    const source = document.querySelector<HTMLElement>(`[data-session-card-id="${selectedSession.id}"]`);

    if (!inspector || !source || !supportsWorkbenchMotion()) {
      setSelectedSession(null);
      setInspectorPhase("idle");
      return;
    }

    setInspectorPhase("closing");

    const sourceRect = source.getBoundingClientRect();
    const inspectorRect = inspector.getBoundingClientRect();
    const translateX = sourceRect.left - inspectorRect.left;
    const translateY = sourceRect.top - inspectorRect.top;
    const scaleX = sourceRect.width / Math.max(inspectorRect.width, 1);
    const scaleY = sourceRect.height / Math.max(inspectorRect.height, 1);

    const animation = inspector.animate(
      [
        {
          opacity: 1,
          transform: "translate3d(0, 0, 0) scale(1)",
        },
        {
          opacity: 0.22,
          transform: `translate3d(${translateX}px, ${translateY}px, 0) scale(${scaleX}, ${scaleY})`,
        },
      ],
      {
        duration: 260,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "both",
      },
    );

    animation.finished
      .catch(() => undefined)
      .finally(() => {
        setSelectedSession(null);
        setInspectorPhase("idle");
      });
  }

  async function copyShareLink(code: string) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/i/${code}`);
      setActionError(null);
      setCopyNotice(text.copyDone);
      window.setTimeout(() => setCopyNotice(null), 1600);
    } catch {
      setCopyNotice(null);
      setActionError(text.copyFailed);
    }
  }

  async function removeSession(sessionId: string) {
    if (!window.confirm(text.deleteConfirm)) {
      return;
    }

    setDeletingSessionId(sessionId);
    setActionError(null);

    try {
      const response = await fetch(`/api/interview/sessions/${sessionId}`, { method: "DELETE" });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setActionError(data.error ?? text.deleteFailed);
        return;
      }

      setSelectedSession((current) => (current?.id === sessionId ? null : current));
      router.refresh();
    } catch {
      setActionError(text.networkFailed);
    } finally {
      setDeletingSessionId(null);
    }
  }

  async function exportSession(format: "excel" | "json") {
    if (!selectedSession) {
      return;
    }

    setActionError(null);
    setExportingFormat(format);

    try {
      const payload = buildSessionExportPayload({
        projectId,
        projectName,
        session: selectedSession,
      });

      if (format === "excel") {
        await downloadSessionExcel(payload);
      } else {
        downloadSessionJson(payload);
      }
    } catch (error) {
      console.error("Session export failed", error);
      setActionError(format === "excel" ? text.exportExcelFailed : text.exportJsonFailed);
    } finally {
      setExportingFormat(null);
    }
  }

  return (
    <div className="page-section stack-gap">
      <section className="hero-panel hero-left apple-page-hero workbench-hero">
        <div className="row-between wrap-row hero-head workbench-hero-head">
          <div className="workbench-hero-copy" data-project-handoff-target={projectId}>
            <div className="section-kicker">{text.workspaceBadge}</div>
            <div className="tag-row workbench-hero-tags">
              <span
                className={`status-pill ${status === "PUBLISHED" ? "success" : "warning"}`}
                data-project-transition-status={projectId}
              >
                {status === "PUBLISHED" ? text.published : text.draft}
              </span>
              <span className="tiny-pill">{`${text.workspace} · ${workspaceName}`}</span>
            </div>
            <h1 className="wrap-anywhere" data-project-transition-title={projectId}>
              {projectName}
            </h1>
            <p className="workbench-hero-objective wrap-anywhere" data-project-transition-summary={projectId}>
              {initialEditorState.objective}
            </p>
            <p className="hero-meta wrap-anywhere">{`${text.createdBy}${createdByName} · ${text.updatedAt} ${formatDateTime(updatedAt)} · ${text.liveSessions} ${activeSessionCount} · ${text.totalSessions} ${sessions.length}`}</p>
          </div>
          <div className="hero-actions wrap-row workbench-hero-actions">
            <Link className="ghost-button action-ghost-button" href={`/projects/${projectId}/share`}>
              {text.share}
            </Link>
            <Link className="ghost-button action-ghost-button" href={`/projects/${projectId}/analysis`}>
              {text.analysis}
            </Link>
          </div>
        </div>

        {copyNotice ? (
          <p className="helper-text success-text wrap-anywhere" role="status">
            {copyNotice}
          </p>
        ) : null}
        {actionError ? (
          <p className="helper-text danger-text wrap-anywhere" role="alert">
            {actionError}
          </p>
        ) : null}

        <div
          aria-label={text.workspaceBadge}
          aria-orientation="horizontal"
          className="workbench-switcher"
          role="tablist"
        >
          {tabs.map((tab, index) => (
            <button
              aria-controls={tab.panelId}
              aria-selected={view === tab.id}
              className={`workbench-tab ${view === tab.id ? "active" : ""}`}
              id={tab.tabId}
              key={tab.id}
              onClick={() => setView(tab.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
              ref={(node) => {
                tabRefs.current[tab.id] = node;
              }}
              role="tab"
              tabIndex={view === tab.id ? 0 : -1}
              type="button"
            >
              <span>{tab.label}</span>
              {typeof tab.count === "number" ? <span className="workbench-tab-count">{tab.count}</span> : null}
            </button>
          ))}
        </div>
        <p className="helper-text workbench-switcher-note wrap-anywhere">{currentTab.note}</p>
      </section>

      <div className="workbench-flow">
        <div
          aria-labelledby={tabs[0].tabId}
          className="workbench-tabpanel"
          hidden={view !== "SETUP"}
          id={tabs[0].panelId}
          ref={(node) => {
            if (view === "SETUP") {
              activePanelRef.current = node;
            }
          }}
          role="tabpanel"
          tabIndex={view === "SETUP" ? 0 : -1}
        >
          {view === "SETUP" ? (
            <ProjectForm
              activeSessionCount={activeSessionCount}
              deleteRequestedAt={deleteRequestedAt}
              deleteRequestedByName={deleteRequestedByName}
              embedded
              initialValue={initialEditorState}
              isAdmin={isAdmin}
              mode="edit"
            />
          ) : null}
        </div>

        <div
          aria-labelledby={tabs[1].tabId}
          className="workbench-tabpanel"
          hidden={view !== "SESSIONS"}
          id={tabs[1].panelId}
          ref={(node) => {
            if (view === "SESSIONS") {
              activePanelRef.current = node;
            }
          }}
          role="tabpanel"
          tabIndex={view === "SESSIONS" ? 0 : -1}
        >
          {view === "SESSIONS" ? (
          <section className="section-card stack-gap workbench-panel">
            <div className="section-heading compact-heading workbench-panel-head">
              <div>
                <div className="section-kicker">{text.sessionsBadge}</div>
                <h2>{text.sessionsTitle}</h2>
                <p>{text.sessionsDesc}</p>
              </div>
              <div className="filter-row wrap-row">
                {(["ALL", "COMPLETED", "ACTIVE"] as SessionFilter[]).map((item) => (
                  <button
                    className={`toggle-button ${filter === item ? "active" : ""}`}
                    key={item}
                    onClick={() => setFilter(item)}
                    type="button"
                  >
                    {item === "ALL" ? text.all : item === "COMPLETED" ? text.completed : text.active}
                  </button>
                ))}
              </div>
            </div>

            <div className="stack-gap small-gap">
              {filteredSessions.length ? (
                filteredSessions.map((session) => (
                  <article className="session-card workbench-session-card" data-session-card-id={session.id} key={session.id}>
                    <div className="row-between wrap-row workbench-session-card-head">
                      <div>
                        <div className="tag-row">
                          <span
                            className={`status-pill ${session.status === "COMPLETED" ? "success" : session.status === "ACTIVE" ? "warning" : "danger"}`}
                          >
                            {getSessionLabel(session.status)}
                          </span>
                          <span className="tiny-pill">{`${text.turns} ${session.turns.length}`}</span>
                        </div>
                        <h3 className="workbench-session-title">{session.respondentName || text.anonymous}</h3>
                        <p className="helper-text wrap-anywhere">{`${text.startedAt} ${formatDateTime(session.startedAt)} · ${text.duration} ${durationMinutes(session.startedAt, session.endedAt)}`}</p>
                      </div>
                      <div className="inline-actions wrap-row">
                        <button className="ghost-button" onClick={() => openSessionInspector(session)} type="button">
                          <Eye size={16} />
                          {text.view}
                        </button>
                        <button
                          className="ghost-button danger-ghost"
                          disabled={deletingSessionId === session.id}
                          onClick={() => removeSession(session.id)}
                          type="button"
                        >
                          <Trash2 size={16} />
                          {deletingSessionId === session.id ? text.deleting : text.delete}
                        </button>
                      </div>
                    </div>
                    <p className="helper-text workbench-session-summary">
                      {session.summaryText || text.noSummary}
                    </p>
                    {session.tags.length ? (
                      <div className="tag-row workbench-session-tags-footer">
                        {session.tags.map((tag) => (
                          <span className="tiny-pill" key={tag}>
                            {tag}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </article>
                ))
              ) : (
                <div className="empty-state-panel">
                  <p>{text.emptySessions}</p>
                </div>
              )}
            </div>
          </section>
          ) : null}
        </div>

        <div
          aria-labelledby={tabs[2].tabId}
          className="workbench-tabpanel workbench-share-report-panel"
          hidden={view !== "SHARE_REPORT"}
          id={tabs[2].panelId}
          ref={(node) => {
            if (view === "SHARE_REPORT") {
              activePanelRef.current = node;
            }
          }}
          role="tabpanel"
          tabIndex={view === "SHARE_REPORT" ? 0 : -1}
        >
          {view === "SHARE_REPORT" ? (
          <>
            <section className="section-card stack-gap workbench-panel workbench-overview-section">
              <div className="section-heading compact-heading workbench-panel-head">
                <div className="workbench-panel-copy">
                  <div className="section-kicker">{text.metricsBadge}</div>
                  <h2>{text.metricsTitle}</h2>
                </div>
              </div>
              <div className="workbench-metrics-strip">
                <article className="workbench-metric">
                  <span>{text.startedCount}</span>
                  <strong>{metrics.started}</strong>
                </article>
                <article className="workbench-metric">
                  <span>{text.completedCount}</span>
                  <strong>{metrics.completed}</strong>
                </article>
                <article className="workbench-metric">
                  <span>{text.completionRate}</span>
                  <strong>{metrics.completionRate}%</strong>
                </article>
                <article className="workbench-metric">
                  <span>{text.avgMinutes}</span>
                  <strong>{metrics.averageMinutes}分钟</strong>
                </article>
                <article className="workbench-metric">
                  <span>{text.avgTurns}</span>
                  <strong>{metrics.averageTurns}</strong>
                </article>
              </div>
            </section>

            <section className="section-card stack-gap workbench-panel workbench-share-section">
              <div className="section-heading compact-heading workbench-panel-head">
                <div className="workbench-panel-copy">
                  <div className="section-kicker">{text.shareBadge}</div>
                  <h2>{text.shareTitle}</h2>
                  <p>{text.shareDesc}</p>
                </div>
                <Link className="ghost-button action-ghost-button workbench-panel-action" href={`/projects/${projectId}/share`}>
                  {text.manage}
                </Link>
              </div>

              {shareLinks.length ? (
                <div className="workbench-share-list">
                  {shareLinks.map((link) => (
                    <article className="workbench-share-row" key={link.id}>
                      <div className="workbench-share-copy">
                        <strong className="wrap-anywhere workbench-share-title">{link.label || text.untitledLink}</strong>
                        <p className="helper-text wrap-anywhere workbench-share-meta">{`${link.isActive ? text.enabled : text.disabled} · \u5df2\u5f00\u59cb ${link.sessionsCount} \u6b21`}</p>
                      </div>
                      <div className="workbench-row-actions">
                        <button className="ghost-button quiet-button workbench-row-copy" onClick={() => copyShareLink(link.code)} type="button">
                          <Copy size={16} />
                          {text.copy}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="empty-state-panel subtle-empty workbench-empty-panel">
                  <p>{status === "PUBLISHED" ? text.shareEmptyPublished : text.shareEmptyDraft}</p>
                </div>
              )}
            </section>

            <section className="section-card stack-gap workbench-panel workbench-report-section">
              <div className="section-heading compact-heading workbench-panel-head">
                <div className="workbench-panel-copy">
                  <div className="section-kicker">{text.reportBadge}</div>
                  <h2>{text.reportTitle}</h2>
                  <p>{text.reportDesc}</p>
                </div>
                <div className="workbench-row-actions workbench-panel-actions">
                  <Link className="ghost-button action-ghost-button workbench-panel-action" href={`/projects/${projectId}/analysis`}>
                    {text.analysis}
                  </Link>
                  <RecomputeAnalysisButton projectId={projectId} />
                </div>
              </div>

              <p className="helper-text workbench-report-hint">{text.reportHint}</p>

              {snapshot?.topTags?.length ? (
                <div className="report-summary stack-gap small-gap">
                  <p className="helper-text">{`${text.reportGeneratedAt} ${latestSnapshot ? formatDateTime(latestSnapshot.createdAt) : "-"}`}</p>
                  <div className="tag-row">
                    {snapshot.topTags.map((item) => (
                      <span className="tiny-pill" key={item.tag}>{`${item.tag} · ${item.count}`}</span>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="empty-state-panel subtle-empty workbench-empty-panel">
                  <p>{text.reportEmpty}</p>
                </div>
              )}
            </section>
          </>
          ) : null}
        </div>
      </div>

      {selectedSession ? (
        <DialogModal
          ariaDescribedBy={sessionDetailDescId}
          ariaLabelledBy={sessionDetailTitleId}
          backdropClassName="session-detail-backdrop"
          className="wide-modal session-detail-modal"
          contentRef={(node) => {
            sessionDetailCardRef.current = node;
          }}
          dataState={inspectorPhase}
          onClose={closeSessionInspector}
        >
          <div className="section-heading">
            <div>
              <div className="section-kicker">{text.detailBadge}</div>
              <h2 className="wrap-anywhere" id={sessionDetailTitleId}>
                {selectedSession.respondentName || text.anonymous}
              </h2>
              <p className="wrap-anywhere" id={sessionDetailDescId}>
                {`${getSessionLabel(selectedSession.status)} · ${text.startedAt} ${formatDateTime(selectedSession.startedAt)} · ${text.duration} ${durationMinutes(selectedSession.startedAt, selectedSession.endedAt)}`}
              </p>
            </div>
          </div>

          <section className="mini-card stack-gap session-detail-respondent">
            <strong>{text.respondentInfo}</strong>
            <div className="meta-list">
              {selectedSession.respondentIp ? (
                <div className="meta-row">
                  <span className="wrap-anywhere">IP地址</span>
                  <strong className="wrap-anywhere">{selectedSession.respondentIp}</strong>
                </div>
              ) : null}
              {Object.keys(selectedSession.respondentMeta).length ? (
                Object.entries(selectedSession.respondentMeta).map(([key, value]) => (
                  <div className="meta-row" key={key}>
                    <span className="wrap-anywhere">{key}</span>
                    <strong className="wrap-anywhere">{value}</strong>
                  </div>
                ))
              ) : (
                <p className="helper-text">{text.respondentEmpty}</p>
              )}
            </div>
          </section>

          <section className="stack-gap session-detail-content">
            <strong>{text.content}</strong>
            {selectedSession.turns.map((turn) => (
              <article className="mini-card" key={turn.id}>
                <div className="row-between wrap-row">
                  <span className="tiny-pill">{turn.promptType === "MAIN" ? text.mainPrompt : text.followUp}</span>
                  <span className="helper-text">{formatDateTime(turn.createdAt)}</span>
                </div>
                <p className="prompt-text">{turn.askedPrompt}</p>
                <p className="answer-text">{turn.answerText}</p>
                {turn.audioUrl ? <audio controls src={turn.audioUrl} style={{ width: "100%" }} /> : null}
              </article>
            ))}
          </section>

          <div className="editor-footer wrap-row session-detail-actions">
            <div className="session-detail-action-group">
              <button className="secondary-button" disabled={exportingFormat !== null} onClick={() => exportSession("excel")} type="button">
                <FileDown size={16} />
                {exportingFormat === "excel" ? text.exporting : text.exportExcel}
              </button>
              <button
                className="ghost-button action-ghost-button"
                disabled={exportingFormat !== null}
                onClick={() => exportSession("json")}
                type="button"
              >
                <FileJson size={16} />
                {exportingFormat === "json" ? text.exporting : text.exportJson}
              </button>
            </div>
            <button className="ghost-button session-detail-close" onClick={closeSessionInspector} type="button">
              {text.close}
            </button>
          </div>
        </DialogModal>
      ) : null}

      {successModal ? (
        <DialogModal
          ariaDescribedBy={successModalDescId}
          ariaLabelledBy={successModalTitleId}
          className="confirm-delete-modal success-feedback-modal"
          onClose={() => setSuccessModal(null)}
        >
          <div className="section-heading compact-heading">
            <div>
              <span className="badge-chip">
                {successModal === "project-published" ? text.published : text.draft}
              </span>
              <h2 id={successModalTitleId}>
                {successModal === "project-published" ? text.publishSuccessTitle : text.draftSavedTitle}
              </h2>
              <p id={successModalDescId}>
                {successModal === "project-published" ? text.publishSuccessDesc : text.draftSavedDesc}
              </p>
            </div>
          </div>

          <section className="mini-card stack-gap">
            <strong className="wrap-anywhere">{projectName}</strong>
            <p className="helper-text wrap-anywhere">{`工作空间：${workspaceName}`}</p>
          </section>

          <div className="editor-footer confirm-delete-actions">
            <button className="ghost-button" onClick={() => setSuccessModal(null)} type="button">
              {text.continueEditing}
            </button>
            {successModal === "project-published" ? (
              <Link className="primary-button" href={`/projects/${projectId}/share`}>
                {text.goShare}
              </Link>
            ) : null}
          </div>
        </DialogModal>
      ) : null}
    </div>
  );
}

