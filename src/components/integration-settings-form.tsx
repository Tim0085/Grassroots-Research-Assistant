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

type TencentDraft = {
  provider: "TENCENT_SPEECH";
  isEnabled: boolean;
  appId: string;
  secretId: string;
  secretKey: string;
  region: string;
  asrEngineModel: string;
  ttsVoiceType: string;
  ttsSpeed: string;
  ttsSampleRate: string;
  maskedSecretId: string;
  maskedSecretKey: string;
  source: "database" | "env" | "none";
  updatedAt: string | null;
  updatedByName: string | null;
};

type DraftState = {
  DOUBAO: DoubaoDraft;
  TENCENT_SPEECH: TencentDraft;
};

type ProviderKey = keyof DraftState;

const text = {
  admin: "管理后台",
  title: "可视化 API 配置",
  desc: "管理员录入后的密钥优先保存到本地 SQLite 中，并使用 `AUTH_SECRET` 派生密钥进行加密；`.env` 仅作为回退。",
  dbSource: "数据库配置",
  envSource: ".env 回退",
  noneSource: "未配置",
  currentSource: "当前来源：",
  saveSuccess: "保存成功",
  saveFailed: "保存失败",
  testFailed: "测试失败",
  networkFailed: "网络异常，暂时无法连接服务。",
  saving: "保存中...",
  processing: "处理中...",
  save: "保存配置",
  enableProvider: "启用该提供商",
  masked: "当前掩码：",
  updatedAt: "最近更新",
  updatedBy: "更新人",
  doubao: "豆包",
  doubaoTitle: "豆包 / 火山引擎",
  doubaoTest: "发送测试对话",
  doubaoPromptLabel: "测试提示词",
  doubaoPromptPlaceholder: "例如：你是谁？",
  doubaoPromptHelp: "输入一条简短提示词，点击按钮后会直接调用豆包并回显模型回复。",
  tencent: "腾讯云语音",
  tencentTitle: "腾讯云实时识别 + 语音播报",
  tencentAsrTest: "测试实时识别",
  tencentTtsTest: "试听播报",
  tencentTtsLabel: "试听文本",
  tencentTtsPlaceholder: "例如：您好，欢迎参加本次访谈。",
  leaveKey: "留空表示不修改现有密钥",
  leaveSecretId: "留空表示不修改现有 SecretId",
  leaveSecretKey: "留空表示不修改现有 SecretKey",
};

function sourceLabel(source: "database" | "env" | "none") {
  if (source === "database") return text.dbSource;
  if (source === "env") return text.envSource;
  return text.noneSource;
}

function buildInitialState(items: IntegrationSettingsView[]): DraftState {
  const doubao = items.find((item) => item.provider === "DOUBAO");
  const tencent = items.find((item) => item.provider === "TENCENT_SPEECH");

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
    TENCENT_SPEECH: {
      provider: "TENCENT_SPEECH",
      isEnabled: tencent?.isEnabled ?? false,
      appId: tencent?.provider === "TENCENT_SPEECH" ? tencent.appId ?? "" : "",
      secretId: "",
      secretKey: "",
      region: tencent?.provider === "TENCENT_SPEECH" ? tencent.region : "ap-shanghai",
      asrEngineModel: tencent?.provider === "TENCENT_SPEECH" ? tencent.asrEngineModel : "16k_zh",
      ttsVoiceType: String(tencent?.provider === "TENCENT_SPEECH" ? tencent.ttsVoiceType : 502001),
      ttsSpeed: String(tencent?.provider === "TENCENT_SPEECH" ? tencent.ttsSpeed : 1),
      ttsSampleRate: String(tencent?.provider === "TENCENT_SPEECH" ? tencent.ttsSampleRate : 16000),
      maskedSecretId: tencent?.provider === "TENCENT_SPEECH" ? tencent.maskedSecretId : "",
      maskedSecretKey: tencent?.provider === "TENCENT_SPEECH" ? tencent.maskedSecretKey : "",
      source: tencent?.source ?? "none",
      updatedAt: tencent?.updatedAt ?? null,
      updatedByName: tencent?.updatedByName ?? null,
    },
  };
}

async function playBase64Audio(audioBase64: string, mimeType = "audio/wav") {
  const binary = window.atob(audioBase64);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  const audioUrl = URL.createObjectURL(new Blob([bytes], { type: mimeType }));

  try {
    const audio = new Audio(audioUrl);
    await audio.play();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(audioUrl), 2_000);
  }
}

export function IntegrationSettingsForm({ initialIntegrations }: IntegrationSettingsFormProps) {
  const router = useRouter();
  const [drafts, setDrafts] = useState<DraftState>(() => buildInitialState(initialIntegrations));
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [messages, setMessages] = useState<Record<ProviderKey, string>>({ DOUBAO: "", TENCENT_SPEECH: "" });
  const [doubaoTestPrompt, setDoubaoTestPrompt] = useState("你是谁？");
  const [tencentTestText, setTencentTestText] = useState("您好，欢迎参加本次访谈。");

  const providers = useMemo(() => ["DOUBAO", "TENCENT_SPEECH"] as const, []);

  function updateDoubao(patch: Partial<DoubaoDraft>) {
    setDrafts((current) => ({ ...current, DOUBAO: { ...current.DOUBAO, ...patch } }));
  }

  function updateTencent(patch: Partial<TencentDraft>) {
    setDrafts((current) => ({ ...current, TENCENT_SPEECH: { ...current.TENCENT_SPEECH, ...patch } }));
  }

  function applyServerState(items: IntegrationSettingsView[]) {
    setDrafts(buildInitialState(items));
  }

  async function save(provider: ProviderKey) {
    const actionKey = `${provider}_SAVE`;
    setPendingAction(actionKey);
    setMessages((current) => ({ ...current, [provider]: text.processing }));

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
          isEnabled: drafts.TENCENT_SPEECH.isEnabled,
          appId: drafts.TENCENT_SPEECH.appId || null,
          secretId: drafts.TENCENT_SPEECH.secretId || null,
          secretKey: drafts.TENCENT_SPEECH.secretKey || null,
          region: drafts.TENCENT_SPEECH.region || null,
          asrEngineModel: drafts.TENCENT_SPEECH.asrEngineModel || null,
          ttsVoiceType: Number(drafts.TENCENT_SPEECH.ttsVoiceType) || null,
          ttsSpeed: Number(drafts.TENCENT_SPEECH.ttsSpeed) || null,
          ttsSampleRate: Number(drafts.TENCENT_SPEECH.ttsSampleRate) || null,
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
      setPendingAction(null);
    }
  }

  async function testDoubao() {
    const provider: ProviderKey = "DOUBAO";
    setPendingAction("DOUBAO_TEST");
    setMessages((current) => ({ ...current, [provider]: text.processing }));

    try {
      const response = await fetch("/api/admin/integrations/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          baseUrl: drafts.DOUBAO.baseUrl || null,
          modelOrEndpoint: drafts.DOUBAO.modelOrEndpoint || null,
          apiKey: drafts.DOUBAO.apiKey || null,
          prompt: doubaoTestPrompt.trim() || null,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
      setMessages((current) => ({ ...current, [provider]: data.message ?? data.error ?? text.testFailed }));
    } catch {
      setMessages((current) => ({ ...current, [provider]: text.networkFailed }));
    } finally {
      setPendingAction(null);
    }
  }

  async function testTencent(mode: "asr" | "tts") {
    const provider: ProviderKey = "TENCENT_SPEECH";
    setPendingAction(`TENCENT_${mode.toUpperCase()}_TEST`);
    setMessages((current) => ({ ...current, [provider]: text.processing }));

    try {
      const response = await fetch("/api/admin/integrations/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          appId: drafts.TENCENT_SPEECH.appId || null,
          secretId: drafts.TENCENT_SPEECH.secretId || null,
          secretKey: drafts.TENCENT_SPEECH.secretKey || null,
          region: drafts.TENCENT_SPEECH.region || null,
          asrEngineModel: drafts.TENCENT_SPEECH.asrEngineModel || null,
          ttsVoiceType: Number(drafts.TENCENT_SPEECH.ttsVoiceType) || null,
          ttsSpeed: Number(drafts.TENCENT_SPEECH.ttsSpeed) || null,
          ttsSampleRate: Number(drafts.TENCENT_SPEECH.ttsSampleRate) || null,
          testMode: mode,
          text: mode === "tts" ? tencentTestText.trim() || null : null,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
        audioBase64?: string;
        mimeType?: string;
      };

      if (mode === "tts" && response.ok && data.audioBase64) {
        await playBase64Audio(data.audioBase64, data.mimeType || "audio/wav");
      }

      setMessages((current) => ({ ...current, [provider]: data.message ?? data.error ?? text.testFailed }));
    } catch {
      setMessages((current) => ({ ...current, [provider]: text.networkFailed }));
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <div className="page-section stack-gap apple-page-flow integration-page-flow">
      <section className="hero-panel hero-left apple-page-hero">
        <div className="apple-page-hero-copy">
          <span className="badge-chip">{text.admin}</span>
          <h1>{text.title}</h1>
          <p>{text.desc}</p>
        </div>
      </section>

      <div className="grid-two integration-provider-grid">
        {providers.map((provider) => {
          const isPending = pendingAction?.startsWith(provider) ?? false;

          if (provider === "DOUBAO") {
            const draft = drafts.DOUBAO;
            return (
              <section className="integration-card apple-page-section" key={provider}>
                <div className="section-heading compact-heading integration-card-head">
                  <div className="integration-card-head-copy">
                    <span className="badge-chip">{text.doubao}</span>
                    <h2>{text.doubaoTitle}</h2>
                    <p className="integration-card-source">{text.currentSource}{sourceLabel(draft.source)}</p>
                  </div>
                </div>

                <label className="switch-line integration-card-toggle">
                  <span>{text.enableProvider}</span>
                  <input checked={draft.isEnabled} onChange={(event) => updateDoubao({ isEnabled: event.target.checked })} type="checkbox" />
                </label>

                <div className="form-grid two-columns">
                  <label className="form-field">
                    <span className="form-label">Base URL</span>
                    <input className="text-input" onChange={(event) => updateDoubao({ baseUrl: event.target.value })} value={draft.baseUrl} />
                  </label>

                  <label className="form-field full-span">
                    <span className="form-label">模型 / Endpoint</span>
                    <input className="text-input" onChange={(event) => updateDoubao({ modelOrEndpoint: event.target.value })} value={draft.modelOrEndpoint} />
                  </label>

                  <label className="form-field full-span">
                    <span className="form-label">API Key</span>
                    <input className="text-input" onChange={(event) => updateDoubao({ apiKey: event.target.value })} placeholder={text.leaveKey} type="password" value={draft.apiKey} />
                    <span className="helper-text">{text.masked}{draft.maskedApiKey}</span>
                  </label>

                  <label className="form-field full-span">
                    <span className="form-label">{text.doubaoPromptLabel}</span>
                    <textarea
                      className="text-area compact"
                      onChange={(event) => setDoubaoTestPrompt(event.target.value)}
                      placeholder={text.doubaoPromptPlaceholder}
                      rows={3}
                      value={doubaoTestPrompt}
                    />
                    <span className="helper-text">{text.doubaoPromptHelp}</span>
                  </label>
                </div>

                <div className="integration-card-footer">
                  <div className="meta-list compact-meta integration-card-meta">
                    <div className="meta-row"><span>{text.updatedAt}</span><strong>{draft.updatedAt ?? "-"}</strong></div>
                    <div className="meta-row"><span>{text.updatedBy}</span><strong>{draft.updatedByName ?? "-"}</strong></div>
                  </div>

                  {messages[provider] ? <p className="helper-text wrap-anywhere integration-card-feedback" style={{ whiteSpace: "pre-wrap" }}>{messages[provider]}</p> : null}

                  <div className="action-row wrap-row integration-card-actions">
                    <button className="ghost-button action-ghost-button" disabled={isPending} onClick={testDoubao} type="button">{isPending ? text.processing : text.doubaoTest}</button>
                    <button className="primary-button" disabled={isPending} onClick={() => save(provider)} type="button">{isPending ? text.saving : text.save}</button>
                  </div>
                </div>
              </section>
            );
          }

          const draft = drafts.TENCENT_SPEECH;
          return (
            <section className="integration-card apple-page-section" key={provider}>
              <div className="section-heading compact-heading integration-card-head">
                <div className="integration-card-head-copy">
                  <span className="badge-chip">{text.tencent}</span>
                  <h2>{text.tencentTitle}</h2>
                  <p className="integration-card-source">{text.currentSource}{sourceLabel(draft.source)}</p>
                </div>
              </div>

              <label className="switch-line integration-card-toggle">
                <span>{text.enableProvider}</span>
                <input checked={draft.isEnabled} onChange={(event) => updateTencent({ isEnabled: event.target.checked })} type="checkbox" />
              </label>

              <div className="form-grid two-columns">
                <label className="form-field">
                  <span className="form-label">APPID</span>
                  <input className="text-input" onChange={(event) => updateTencent({ appId: event.target.value })} value={draft.appId} />
                </label>

                <label className="form-field">
                  <span className="form-label">Region</span>
                  <input className="text-input" onChange={(event) => updateTencent({ region: event.target.value })} value={draft.region} />
                </label>

                <label className="form-field full-span">
                  <span className="form-label">SecretId</span>
                  <input className="text-input" onChange={(event) => updateTencent({ secretId: event.target.value })} placeholder={text.leaveSecretId} type="password" value={draft.secretId} />
                  <span className="helper-text">{text.masked}{draft.maskedSecretId}</span>
                </label>

                <label className="form-field full-span">
                  <span className="form-label">SecretKey</span>
                  <input className="text-input" onChange={(event) => updateTencent({ secretKey: event.target.value })} placeholder={text.leaveSecretKey} type="password" value={draft.secretKey} />
                  <span className="helper-text">{text.masked}{draft.maskedSecretKey}</span>
                </label>

                <label className="form-field">
                  <span className="form-label">ASR 引擎</span>
                  <input className="text-input" onChange={(event) => updateTencent({ asrEngineModel: event.target.value })} value={draft.asrEngineModel} />
                </label>

                <label className="form-field">
                  <span className="form-label">TTS 音色 ID</span>
                  <input className="text-input" onChange={(event) => updateTencent({ ttsVoiceType: event.target.value })} value={draft.ttsVoiceType} />
                </label>

                <label className="form-field">
                  <span className="form-label">TTS 语速</span>
                  <input className="text-input" onChange={(event) => updateTencent({ ttsSpeed: event.target.value })} value={draft.ttsSpeed} />
                </label>

                <label className="form-field">
                  <span className="form-label">TTS 采样率</span>
                  <input className="text-input" onChange={(event) => updateTencent({ ttsSampleRate: event.target.value })} value={draft.ttsSampleRate} />
                </label>

                <label className="form-field full-span">
                  <span className="form-label">{text.tencentTtsLabel}</span>
                  <textarea
                    className="text-area compact"
                    onChange={(event) => setTencentTestText(event.target.value)}
                    placeholder={text.tencentTtsPlaceholder}
                    rows={3}
                    value={tencentTestText}
                  />
                </label>
              </div>

              <div className="integration-card-footer">
                <div className="meta-list compact-meta integration-card-meta">
                  <div className="meta-row"><span>{text.updatedAt}</span><strong>{draft.updatedAt ?? "-"}</strong></div>
                  <div className="meta-row"><span>{text.updatedBy}</span><strong>{draft.updatedByName ?? "-"}</strong></div>
                </div>

                {messages[provider] ? <p className="helper-text wrap-anywhere integration-card-feedback" style={{ whiteSpace: "pre-wrap" }}>{messages[provider]}</p> : null}

                <div className="action-row wrap-row integration-card-actions">
                  <button className="ghost-button action-ghost-button" disabled={isPending} onClick={() => testTencent("asr")} type="button">{isPending ? text.processing : text.tencentAsrTest}</button>
                  <button className="ghost-button action-ghost-button" disabled={isPending} onClick={() => testTencent("tts")} type="button">{isPending ? text.processing : text.tencentTtsTest}</button>
                  <button className="primary-button" disabled={isPending} onClick={() => save(provider)} type="button">{isPending ? text.saving : text.save}</button>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
