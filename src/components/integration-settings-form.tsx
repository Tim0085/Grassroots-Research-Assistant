"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { IntegrationSettingsView } from "@/lib/integrations";

type IntegrationSettingsFormProps = {
  initialIntegrations: IntegrationSettingsView[];
};

type DoubaoDraft = {
  provider: "DOUBAO";
  isEnabled: boolean;
  baseUrl: string;
  modelOrEndpoint: string;
  apiKey: string;
  maskedApiKey: string;
  source: "database" | "env" | "none";
  updatedAt: string | null;
  updatedByName: string | null;
};

type XfyunDraft = {
  provider: "XFYUN_ASR";
  isEnabled: boolean;
  wsUrl: string;
  appId: string;
  apiKey: string;
  apiSecret: string;
  maskedApiKey: string;
  maskedApiSecret: string;
  source: "database" | "env" | "none";
  updatedAt: string | null;
  updatedByName: string | null;
};

type DraftState = {
  DOUBAO: DoubaoDraft;
  XFYUN_ASR: XfyunDraft;
};

const text = {
  dbSource: "\u6570\u636e\u5e93\u914d\u7f6e",
  envSource: ".env \u56de\u9000",
  noneSource: "\u672a\u914d\u7f6e",
  saveFailed: "\u4fdd\u5b58\u5931\u8d25",
  saveSuccess: "\u4fdd\u5b58\u6210\u529f",
  testFailed: "\u6d4b\u8bd5\u5931\u8d25",
  networkFailed: "\u7f51\u7edc\u5f02\u5e38\uff0c\u6682\u65f6\u65e0\u6cd5\u8fde\u63a5\u670d\u52a1\u3002",
  testing: "\u6d4b\u8bd5\u4e2d...",
  admin: "\u7ba1\u7406\u540e\u53f0",
  title: "\u53ef\u89c6\u5316 API \u914d\u7f6e",
  desc: "\u7ba1\u7406\u5458\u5f55\u5165\u540e\u7684\u5bc6\u94a5\u4f18\u5148\u4fdd\u5b58\u5728\u672c\u673a SQLite \u4e2d\uff0c\u5e76\u4f7f\u7528 `AUTH_SECRET` \u6d3e\u751f\u5bc6\u94a5\u8fdb\u884c\u52a0\u5bc6\uff1b`.env` \u4ec5\u4f5c\u4e3a\u56de\u9000\u3002",
  doubao: "\u8c46\u5305",
  doubaoTitle: "\u8c46\u5305 / \u706b\u5c71\u5f15\u64ce",
  xfyunTitle: "\u8baf\u98de IAT \u8bed\u97f3\u8bc6\u522b",
  currentSource: "\u5f53\u524d\u6765\u6e90\uff1a",
  enableProvider: "\u542f\u7528\u8be5\u63d0\u4f9b\u5546",
  modelEndpoint: "\u6a21\u578b / Endpoint",
  leaveKey: "\u7559\u7a7a\u8868\u793a\u4e0d\u4fee\u6539\u73b0\u6709\u5bc6\u94a5",
  leaveApiKey: "\u7559\u7a7a\u8868\u793a\u4e0d\u4fee\u6539\u73b0\u6709 API Key",
  leaveApiSecret: "\u7559\u7a7a\u8868\u793a\u4e0d\u4fee\u6539\u73b0\u6709 API Secret",
  masked: "\u5f53\u524d\u63a9\u7801\uff1a",
  updatedAt: "\u6700\u8fd1\u66f4\u65b0",
  updatedBy: "\u66f4\u65b0\u4eba",
  processing: "\u5904\u7406\u4e2d...",
  test: "\u6d4b\u8bd5\u8fde\u63a5",
  chatTest: "\u53d1\u9001\u6d4b\u8bd5\u5bf9\u8bdd",
  testPromptLabel: "\u6d4b\u8bd5\u63d0\u793a\u8bcd",
  testPromptPlaceholder: "\u4f8b\u5982\uff1a\u4f60\u662f\u8c01\uff1f",
  testPromptHelp: "\u5728\u8fd9\u91cc\u8f93\u5165\u4e00\u53e5\u7b80\u77ed\u63d0\u793a\u8bcd\uff0c\u70b9\u51fb\u6309\u94ae\u540e\u4f1a\u76f4\u63a5\u8c03\u7528\u8c46\u5305\u5e76\u56de\u663e\u6a21\u578b\u56de\u590d\u3002",
  saving: "\u4fdd\u5b58\u4e2d...",
  save: "\u4fdd\u5b58\u914d\u7f6e",
};

function sourceLabel(source: "database" | "env" | "none") {
  if (source === "database") return text.dbSource;
  if (source === "env") return text.envSource;
  return text.noneSource;
}

function buildInitialState(items: IntegrationSettingsView[]): DraftState {
  const doubao = items.find((item) => item.provider === "DOUBAO");
  const xfyun = items.find((item) => item.provider === "XFYUN_ASR");

  return {
    DOUBAO: {
      provider: "DOUBAO",
      isEnabled: doubao?.isEnabled ?? false,
      baseUrl: doubao?.provider === "DOUBAO" ? doubao.baseUrl ?? "" : "",
      modelOrEndpoint: doubao?.provider === "DOUBAO" ? doubao.modelOrEndpoint ?? "" : "",
      apiKey: "",
      maskedApiKey: doubao?.provider === "DOUBAO" ? doubao.maskedApiKey : "",
      source: doubao?.source ?? "none",
      updatedAt: doubao?.updatedAt ?? null,
      updatedByName: doubao?.updatedByName ?? null,
    },
    XFYUN_ASR: {
      provider: "XFYUN_ASR",
      isEnabled: xfyun?.isEnabled ?? false,
      wsUrl: xfyun?.provider === "XFYUN_ASR" ? xfyun.wsUrl ?? "" : "",
      appId: xfyun?.provider === "XFYUN_ASR" ? xfyun.appId ?? "" : "",
      apiKey: "",
      apiSecret: "",
      maskedApiKey: xfyun?.provider === "XFYUN_ASR" ? xfyun.maskedApiKey : "",
      maskedApiSecret: xfyun?.provider === "XFYUN_ASR" ? xfyun.maskedApiSecret : "",
      source: xfyun?.source ?? "none",
      updatedAt: xfyun?.updatedAt ?? null,
      updatedByName: xfyun?.updatedByName ?? null,
    },
  };
}

export function IntegrationSettingsForm({ initialIntegrations }: IntegrationSettingsFormProps) {
  const router = useRouter();
  const [drafts, setDrafts] = useState<DraftState>(() => buildInitialState(initialIntegrations));
  const [pendingProvider, setPendingProvider] = useState<"DOUBAO" | "XFYUN_ASR" | null>(null);
  const [messages, setMessages] = useState<Record<"DOUBAO" | "XFYUN_ASR", string>>({ DOUBAO: "", XFYUN_ASR: "" });
  const [doubaoTestPrompt, setDoubaoTestPrompt] = useState("\u4f60\u662f\u8c01\uff1f");

  const providers = useMemo(() => ["DOUBAO", "XFYUN_ASR"] as const, []);

  function updateDoubao(patch: Partial<DoubaoDraft>) {
    setDrafts((current) => ({ ...current, DOUBAO: { ...current.DOUBAO, ...patch } }));
  }

  function updateXfyun(patch: Partial<XfyunDraft>) {
    setDrafts((current) => ({ ...current, XFYUN_ASR: { ...current.XFYUN_ASR, ...patch } }));
  }

  function applyServerState(items: IntegrationSettingsView[]) {
    setDrafts(buildInitialState(items));
  }

  async function save(provider: "DOUBAO" | "XFYUN_ASR") {
    setPendingProvider(provider);
    setMessages((current) => ({ ...current, [provider]: "" }));

    const payload = provider === "DOUBAO"
      ? {
          provider,
          isEnabled: drafts.DOUBAO.isEnabled,
          baseUrl: drafts.DOUBAO.baseUrl || null,
          modelOrEndpoint: drafts.DOUBAO.modelOrEndpoint || null,
          apiKey: drafts.DOUBAO.apiKey || null,
        }
      : {
          provider,
          isEnabled: drafts.XFYUN_ASR.isEnabled,
          wsUrl: drafts.XFYUN_ASR.wsUrl || null,
          appId: drafts.XFYUN_ASR.appId || null,
          apiKey: drafts.XFYUN_ASR.apiKey || null,
          apiSecret: drafts.XFYUN_ASR.apiSecret || null,
        };

    try {
      const response = await fetch("/api/admin/integrations", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await response.json().catch(() => ({}))) as { error?: string; integrations?: IntegrationSettingsView[] };
      if (!response.ok || !data.integrations) {
        setMessages((current) => ({ ...current, [provider]: data.error ?? text.saveFailed }));
        return;
      }

      applyServerState(data.integrations);
      setMessages((current) => ({ ...current, [provider]: text.saveSuccess }));
      router.refresh();
    } catch {
      setMessages((current) => ({ ...current, [provider]: text.networkFailed }));
    } finally {
      setPendingProvider(null);
    }
  }

  async function test(provider: "DOUBAO" | "XFYUN_ASR") {
    setPendingProvider(provider);
    setMessages((current) => ({ ...current, [provider]: text.testing }));

    const payload = provider === "DOUBAO"
      ? {
          provider,
          baseUrl: drafts.DOUBAO.baseUrl || null,
          modelOrEndpoint: drafts.DOUBAO.modelOrEndpoint || null,
          apiKey: drafts.DOUBAO.apiKey || null,
          prompt: doubaoTestPrompt.trim() || null,
        }
      : {
          provider,
          wsUrl: drafts.XFYUN_ASR.wsUrl || null,
          appId: drafts.XFYUN_ASR.appId || null,
          apiKey: drafts.XFYUN_ASR.apiKey || null,
          apiSecret: drafts.XFYUN_ASR.apiSecret || null,
        };

    try {
      const response = await fetch("/api/admin/integrations/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string; error?: string };
      setMessages((current) => ({ ...current, [provider]: data.message ?? data.error ?? text.testFailed }));
    } catch {
      setMessages((current) => ({ ...current, [provider]: text.networkFailed }));
    } finally {
      setPendingProvider(null);
    }
  }

  return (
    <div className="page-section stack-gap">
      <section className="hero-panel hero-left">
        <div>
          <span className="badge-chip">{text.admin}</span>
          <h1>{text.title}</h1>
          <p>{text.desc}</p>
        </div>
      </section>

      <div className="grid-two">
        {providers.map((provider) => {
          const pending = pendingProvider === provider;

          if (provider === "DOUBAO") {
            const draft = drafts.DOUBAO;
            return (
              <section className="integration-card" key={provider}>
                <div className="section-heading compact-heading">
                  <div>
                    <span className="badge-chip">{text.doubao}</span>
                    <h2>{text.doubaoTitle}</h2>
                    <p>{text.currentSource}{sourceLabel(draft.source)}</p>
                  </div>
                </div>

                <label className="switch-line">
                  <span>{text.enableProvider}</span>
                  <input checked={draft.isEnabled} onChange={(event) => updateDoubao({ isEnabled: event.target.checked })} type="checkbox" />
                </label>

                <div className="form-grid two-columns">
                  <label className="form-field">
                    <span className="form-label">Base URL</span>
                    <input className="text-input" onChange={(event) => updateDoubao({ baseUrl: event.target.value })} value={draft.baseUrl} />
                  </label>

                  <label className="form-field">
                    <span className="form-label">{text.modelEndpoint}</span>
                    <input className="text-input" onChange={(event) => updateDoubao({ modelOrEndpoint: event.target.value })} value={draft.modelOrEndpoint} />
                  </label>

                  <label className="form-field full-span">
                    <span className="form-label">API Key</span>
                    <input className="text-input" onChange={(event) => updateDoubao({ apiKey: event.target.value })} placeholder={text.leaveKey} type="password" value={draft.apiKey} />
                    <span className="helper-text">{text.masked}{draft.maskedApiKey}</span>
                  </label>

                  <label className="form-field full-span">
                    <span className="form-label">{text.testPromptLabel}</span>
                    <textarea
                      className="text-area compact"
                      onChange={(event) => setDoubaoTestPrompt(event.target.value)}
                      placeholder={text.testPromptPlaceholder}
                      rows={3}
                      value={doubaoTestPrompt}
                    />
                    <span className="helper-text">{text.testPromptHelp}</span>
                  </label>
                </div>

                <div className="meta-list compact-meta">
                  <div className="meta-row"><span>{text.updatedAt}</span><strong>{draft.updatedAt ?? "-"}</strong></div>
                  <div className="meta-row"><span>{text.updatedBy}</span><strong>{draft.updatedByName ?? "-"}</strong></div>
                </div>

                {messages[provider] ? <p className="helper-text wrap-anywhere" style={{ whiteSpace: "pre-wrap" }}>{messages[provider]}</p> : null}

                <div className="action-row wrap-row">
                  <button className="ghost-button action-ghost-button" disabled={pending} onClick={() => test(provider)} type="button">{pending ? text.processing : text.chatTest}</button>
                  <button className="primary-button" disabled={pending} onClick={() => save(provider)} type="button">{pending ? text.saving : text.save}</button>
                </div>
              </section>
            );
          }

          const draft = drafts.XFYUN_ASR;
          return (
            <section className="integration-card" key={provider}>
              <div className="section-heading compact-heading">
                <div>
                  <span className="badge-chip">XFYUN IAT</span>
                  <h2>{text.xfyunTitle}</h2>
                  <p>{text.currentSource}{sourceLabel(draft.source)}</p>
                </div>
              </div>

              <label className="switch-line">
                <span>{text.enableProvider}</span>
                <input checked={draft.isEnabled} onChange={(event) => updateXfyun({ isEnabled: event.target.checked })} type="checkbox" />
              </label>

              <div className="form-grid two-columns">
                <label className="form-field">
                  <span className="form-label">WebSocket URL</span>
                  <input className="text-input" onChange={(event) => updateXfyun({ wsUrl: event.target.value })} value={draft.wsUrl} />
                </label>

                <label className="form-field">
                  <span className="form-label">APPID</span>
                  <input className="text-input" onChange={(event) => updateXfyun({ appId: event.target.value })} value={draft.appId} />
                </label>

                <label className="form-field">
                  <span className="form-label">API Key</span>
                  <input className="text-input" onChange={(event) => updateXfyun({ apiKey: event.target.value })} placeholder={text.leaveApiKey} type="password" value={draft.apiKey} />
                  <span className="helper-text">{text.masked}{draft.maskedApiKey}</span>
                </label>

                <label className="form-field">
                  <span className="form-label">API Secret</span>
                  <input className="text-input" onChange={(event) => updateXfyun({ apiSecret: event.target.value })} placeholder={text.leaveApiSecret} type="password" value={draft.apiSecret} />
                  <span className="helper-text">{text.masked}{draft.maskedApiSecret}</span>
                </label>
              </div>

              <div className="meta-list compact-meta">
                <div className="meta-row"><span>{text.updatedAt}</span><strong>{draft.updatedAt ?? "-"}</strong></div>
                <div className="meta-row"><span>{text.updatedBy}</span><strong>{draft.updatedByName ?? "-"}</strong></div>
              </div>

              {messages[provider] ? <p className="helper-text wrap-anywhere" style={{ whiteSpace: "pre-wrap" }}>{messages[provider]}</p> : null}

              <div className="action-row wrap-row">
                <button className="ghost-button action-ghost-button" disabled={pending} onClick={() => test(provider)} type="button">{pending ? text.processing : text.test}</button>
                <button className="primary-button" disabled={pending} onClick={() => save(provider)} type="button">{pending ? text.saving : text.save}</button>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
