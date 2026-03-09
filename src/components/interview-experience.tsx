"use client";

import { Keyboard, LoaderCircle, Mic, Send, Square } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AdaptivePreviewImage } from "@/components/adaptive-preview-image";
import { buildSessionStorageKey } from "@/lib/session-cookies";

type RespondentField = {
  key: string;
  label: string;
  type: "TEXT" | "TEXTAREA" | "NUMBER" | "SELECT";
  required: boolean;
  placeholder: string | null;
  options: string[];
};

type ProjectQuestion = {
  order: number;
  text: string;
  questionType: "OPEN" | "SINGLE" | "MULTI";
  imageUrl?: string | null;
  options: string[];
};

type TurnItem = {
  id: string;
  askedPrompt: string;
  answerText: string;
  promptType: "MAIN" | "FOLLOWUP";
  questionIndex: number;
  createdAt: string;
  audioUrl: string | null;
};

type SessionState = {
  publicToken: string;
  status: "ACTIVE" | "COMPLETED" | "ABANDONED";
  respondentName: string | null;
  respondentMeta: Record<string, string>;
  currentQuestionIndex: number;
  currentPromptText: string;
  currentPromptType: "MAIN" | "FOLLOWUP";
  currentFollowUpCount: number;
  summaryText: string | null;
  tags: string[];
  startedAt: string;
  endedAt: string | null;
  project: {
    id: string;
    name: string;
    closingText: string;
    questions: ProjectQuestion[];
  };
  turns: TurnItem[];
};

type InterviewExperienceProps = {
  shareCode: string;
  available: boolean;
  unavailableMessage?: string;
  project: {
    name: string;
    introText: string;
    consentText: string;
    closingText: string;
    respondentFields: RespondentField[];
    questions: ProjectQuestion[];
  };
};

type RecorderRefs = {
  context: AudioContext | null;
  source: MediaStreamAudioSourceNode | null;
  processor: ScriptProcessorNode | null;
  stream: MediaStream | null;
  sampleRate: number;
};

function mergeFloat32Arrays(chunks: Float32Array[]) {
  const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const result = new Float32Array(totalLength);
  let offset = 0;

  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }

  return result;
}

function downsampleBuffer(buffer: Float32Array, inputSampleRate: number, outputSampleRate: number) {
  if (inputSampleRate === outputSampleRate) {
    return buffer;
  }

  const sampleRateRatio = inputSampleRate / outputSampleRate;
  const newLength = Math.round(buffer.length / sampleRateRatio);
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;

  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * sampleRateRatio);
    let accumulator = 0;
    let count = 0;

    for (let index = offsetBuffer; index < nextOffsetBuffer && index < buffer.length; index += 1) {
      accumulator += buffer[index];
      count += 1;
    }

    result[offsetResult] = count > 0 ? accumulator / count : 0;
    offsetResult += 1;
    offsetBuffer = nextOffsetBuffer;
  }

  return result;
}

function encodeWav(samples: Float32Array, sampleRate: number) {
  const bytesPerSample = 2;
  const blockAlign = bytesPerSample;
  const buffer = new ArrayBuffer(44 + samples.length * bytesPerSample);
  const view = new DataView(buffer);

  const writeString = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + samples.length * bytesPerSample, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, samples.length * bytesPerSample, true);

  let offset = 44;
  for (let index = 0; index < samples.length; index += 1) {
    const value = Math.max(-1, Math.min(1, samples[index]));
    view.setInt16(offset, value < 0 ? value * 0x8000 : value * 0x7fff, true);
    offset += 2;
  }

  return buffer;
}

function fieldInputType(field: RespondentField) {
  if (field.type === "NUMBER") return "number";
  return "text";
}

function splitLongPromptSegment(segment: string) {
  const normalized = segment.trim();
  if (!normalized) {
    return [] as string[];
  }

  const clauses = normalized.match(/[^，、：,:]+[，、：,:]?/g) ?? [normalized];
  if (clauses.length <= 1) {
    return [normalized];
  }

  const targetLength = Number.POSITIVE_INFINITY;
  const lines: string[] = [];
  let currentLine = "";

  for (const clause of clauses) {
    const nextClause = clause.trim();
    if (!nextClause) {
      continue;
    }

    if (!currentLine) {
      currentLine = nextClause;
      continue;
    }

    if ((currentLine + nextClause).length > targetLength) {
      lines.push(currentLine);
      currentLine = nextClause;
      continue;
    }

    currentLine += nextClause;
  }

  if (currentLine) {
    lines.push(currentLine);
  }

  return lines;
}

function splitPromptForDisplay(promptText: string) {
  const normalized = promptText.replace(/\r\n/g, "\n").replace(/\s*\n+\s*/g, "\n").trim();
  if (!normalized) {
    return [] as string[];
  }

  const explicitLines = normalized.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const displayLines = explicitLines.flatMap((line) => {
    const sentences = line.match(/[^。！？!?；;]+[。！？!?；;]?/g) ?? [line];
    return sentences.flatMap((sentence) => splitLongPromptSegment(sentence));
  });

  return displayLines.filter(Boolean);
}

export function InterviewExperience({ shareCode, available, unavailableMessage, project }: InterviewExperienceProps) {
  const router = useRouter();
  const storageKey = buildSessionStorageKey(shareCode);
  const recorderRefs = useRef<RecorderRefs>({
    context: null,
    source: null,
    processor: null,
    stream: null,
    sampleRate: 16000,
  });
  const audioChunksRef = useRef<Float32Array[]>([]);
  const currentQuestionRef = useRef<HTMLElement | null>(null);
  const composerRef = useRef<HTMLElement | null>(null);
  const previousPromptSignatureRef = useRef("");

  const [session, setSession] = useState<SessionState | null>(null);
  const [sessionChecking, setSessionChecking] = useState(true);
  const [mode, setMode] = useState<"text" | "voice">("voice");
  const [draft, setDraft] = useState("");
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [consented, setConsented] = useState(false);
  const [startPending, setStartPending] = useState(false);
  const [submitPending, setSubmitPending] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [audioAssetId, setAudioAssetId] = useState<string | null>(null);
  const [promptMotionKey, setPromptMotionKey] = useState(0);
  const [submitElapsedSeconds, setSubmitElapsedSeconds] = useState(0);

  function cleanupRecorder() {
    const refs = recorderRefs.current;
    refs.processor?.disconnect();
    refs.source?.disconnect();
    refs.stream?.getTracks().forEach((track) => track.stop());
    void refs.context?.close();
    recorderRefs.current = {
      context: null,
      source: null,
      processor: null,
      stream: null,
      sampleRate: 16000,
    };
  }

  useEffect(() => {
    let cancelled = false;

    async function restoreSession() {
      const token = window.localStorage.getItem(storageKey);
      if (!token) {
        if (!cancelled) {
          setSessionChecking(false);
        }
        return;
      }

      const response = await fetch(`/api/interview/session/${token}`);
      if (!response.ok) {
        if (response.status === 404) {
          window.localStorage.removeItem(storageKey);
        }
        if (!cancelled) {
          setSessionChecking(false);
        }
        return;
      }

      const data = (await response.json().catch(() => null)) as { session: SessionState } | null;
      if (!data?.session) {
        if (!cancelled) {
          setSessionChecking(false);
        }
        return;
      }
      if (cancelled) return;

      if (data.session.status === "COMPLETED") {
        window.localStorage.removeItem(storageKey);
        router.replace(`/i/${shareCode}/done`);
        return;
      }

      setSession(data.session);
      setFormValues(data.session.respondentMeta);
      setSessionChecking(false);
    }

    void restoreSession().catch(() => {
      if (!cancelled) {
        setError("\u7f51\u7edc\u5f02\u5e38\uff0c\u6682\u65f6\u65e0\u6cd5\u6062\u590d\u8bbf\u8c08\u8fdb\u5ea6\u3002");
        setSessionChecking(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [router, shareCode, storageKey]);

  useEffect(() => {
    return () => {
      cleanupRecorder();
    };
  }, []);

  const currentQuestion = useMemo(() => {
    const questions = session?.project.questions ?? project.questions;
    const index = session?.currentQuestionIndex ?? 0;
    return questions[index] ?? null;
  }, [project.questions, session?.currentQuestionIndex, session?.project.questions]);

  const promptLines = useMemo(() => splitPromptForDisplay(session?.currentPromptText ?? ""), [session?.currentPromptText]);

  const currentPromptLength = useMemo(() => {
    const promptText = session?.currentPromptText ?? "";
    return promptText.replace(/[\s\u3000\uFF0C\u3002\u3001\uFF01\uFF1F\uFF1B\uFF1A,.!?;:"'“”‘’（）()【】《》〈〉—…-]/g, "").length;
  }, [session?.currentPromptText]);

  const questionLayoutClass = currentPromptLength >= 34
    ? "question-layout-long"
    : currentPromptLength >= 18
      ? "question-layout-medium"
      : "question-layout-short";

  const isChoiceQuestion = Boolean(
    session && currentQuestion && currentQuestion.questionType !== "OPEN" && session.currentPromptType === "MAIN",
  );

  const promptSignature = session ? `${session.currentQuestionIndex}:${session.currentPromptType}:${session.currentPromptText}` : "";

  const centerCurrentQuestion = useCallback((behavior: ScrollBehavior = "smooth") => {
    const node = currentQuestionRef.current;
    if (!node) return;

    const composerHeight = composerRef.current?.offsetHeight ?? 0;
    const viewportHeight = window.innerHeight;
    const topInset = Math.max(56, Math.min(96, viewportHeight * 0.1));
    const bottomInset = composerHeight + 24;
    const availableHeight = Math.max(220, viewportHeight - topInset - bottomInset);
    const rect = node.getBoundingClientRect();
    const centeredOffset = topInset + Math.max(0, (availableHeight - rect.height) / 2);
    const targetTop = window.scrollY + rect.top - centeredOffset;

    window.scrollTo({ top: Math.max(0, targetTop), behavior });
  }, []);

  useEffect(() => {
    if (!session || !promptSignature) return;

    const promptChanged = previousPromptSignatureRef.current !== "" && previousPromptSignatureRef.current !== promptSignature;
    previousPromptSignatureRef.current = promptSignature;

    if (promptChanged) {
      setPromptMotionKey((current) => current + 1);
    }

    let frameA = 0;
    let frameB = 0;
    const behavior: ScrollBehavior = promptChanged ? "smooth" : "auto";

    frameA = window.requestAnimationFrame(() => {
      frameB = window.requestAnimationFrame(() => {
        centerCurrentQuestion(behavior);
      });
    });

    const timer = window.setTimeout(() => {
      centerCurrentQuestion(behavior);
    }, 220);

    return () => {
      window.cancelAnimationFrame(frameA);
      window.cancelAnimationFrame(frameB);
      window.clearTimeout(timer);
    };
  }, [centerCurrentQuestion, promptSignature, session]);

  useEffect(() => {
    if (!session) return;

    const handleViewportChange = () => {
      centerCurrentQuestion("auto");
    };

    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("orientationchange", handleViewportChange);

    return () => {
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("orientationchange", handleViewportChange);
    };
  }, [centerCurrentQuestion, session]);

  useEffect(() => {
    if (!session) return;
    const timer = window.setTimeout(() => {
      centerCurrentQuestion("auto");
    }, 80);

    return () => window.clearTimeout(timer);
  }, [centerCurrentQuestion, isChoiceQuestion, mode, session]);

  useEffect(() => {
    if (!submitPending) {
      setSubmitElapsedSeconds(0);
      return;
    }

    const startedAt = Date.now();
    setSubmitElapsedSeconds(0);

    const timer = window.setInterval(() => {
      setSubmitElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [submitPending]);

  async function startSession() {
    const missingRequired = project.respondentFields.filter((field) => field.required && !formValues[field.key]?.trim());

    if (!consented) {
      setError("\u8bf7\u5148\u52fe\u9009\u540c\u610f\u540e\u518d\u5f00\u59cb\u8bbf\u8c08\u3002");
      return;
    }

    if (missingRequired.length) {
      setError(`\u8bf7\u5148\u586b\u5199\u5fc5\u586b\u5b57\u6bb5\uff1a${missingRequired.map((field) => field.label).join("\u3001")}`);
      return;
    }

    setStartPending(true);
    setError(null);

    try {
      const response = await fetch("/api/interview/session/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shareCode,
          respondentName: formValues.name || null,
          respondentMeta: formValues,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as { error?: string; session?: SessionState };
      if (!response.ok || !data.session) {
        setError(data.error ?? "\u65e0\u6cd5\u5f00\u59cb\u8bbf\u8c08\uff0c\u8bf7\u7a0d\u540e\u91cd\u8bd5\u3002");
        return;
      }

      window.localStorage.setItem(storageKey, data.session.publicToken);
      setSession(data.session);
    } catch {
      setError("\u7f51\u7edc\u5f02\u5e38\uff0c\u6682\u65f6\u65e0\u6cd5\u5f00\u59cb\u8bbf\u8c08\u3002");
    } finally {
      setStartPending(false);
    }
  }

  function toggleOption(option: string) {
    if (!currentQuestion) return;

    setSelectedOptions((current) => {
      if (currentQuestion.questionType === "SINGLE") {
        return current.includes(option) ? [] : [option];
      }

      return current.includes(option) ? current.filter((item) => item !== option) : [...current, option];
    });
  }

  async function startRecording() {
    if (!session) return;
    if (!("mediaDevices" in navigator) || !("AudioContext" in window)) {
      setError("\u5f53\u524d\u6d4f\u89c8\u5668\u4e0d\u652f\u6301\u5f55\u97f3\u529f\u80fd\u3002");
      return;
    }

    setError(null);
    audioChunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const context = new window.AudioContext();
      const source = context.createMediaStreamSource(stream);
      const processor = context.createScriptProcessor(4096, 1, 1);
      recorderRefs.current = {
        context,
        source,
        processor,
        stream,
        sampleRate: context.sampleRate,
      };

      processor.onaudioprocess = (event) => {
        const channelData = event.inputBuffer.getChannelData(0);
        audioChunksRef.current.push(new Float32Array(channelData));
      };

      source.connect(processor);
      processor.connect(context.destination);
      setRecording(true);
    } catch {
      cleanupRecorder();
      setError("\u9ea6\u514b\u98ce\u6743\u9650\u88ab\u62d2\u7edd\uff0c\u6216\u5f55\u97f3\u542f\u52a8\u5931\u8d25\u3002");
    }
  }

  async function stopRecording() {
    if (!session) return;

    const refs = recorderRefs.current;
    setRecording(false);
    cleanupRecorder();

    const merged = mergeFloat32Arrays(audioChunksRef.current);
    if (!merged.length) {
      setError("\u672a\u5f55\u5230\u6709\u6548\u97f3\u9891\uff0c\u8bf7\u91cd\u8bd5\u3002");
      return;
    }

    const downsampled = downsampleBuffer(merged, refs.sampleRate || 16000, 16000);
    const wavBuffer = encodeWav(downsampled, 16000);
    const blob = new Blob([wavBuffer], { type: "audio/wav" });
    const file = new File([blob], `recording-${Date.now()}.wav`, { type: "audio/wav" });

    const formData = new FormData();
    formData.append("audio", file);
    formData.append("sessionToken", session.publicToken);

    setTranscribing(true);
    setError(null);

    try {
      const response = await fetch("/api/interview/transcribe", {
        method: "POST",
        body: formData,
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        audioAssetId?: string;
        transcript?: string;
      };

      if (!response.ok || !data.audioAssetId) {
        setError(data.error ?? "\u65e0\u6cd5\u8f6c\u5199\u8fd9\u6bb5\u5f55\u97f3\uff0c\u8bf7\u91cd\u8bd5\u6216\u6539\u7528\u6587\u5b57\u8f93\u5165\u3002");
        return;
      }

      setDraft(data.transcript ?? "");
      setAudioAssetId(data.audioAssetId);
    } catch {
      setError("\u7f51\u7edc\u5f02\u5e38\uff0c\u6682\u65f6\u65e0\u6cd5\u4e0a\u4f20\u5f55\u97f3\u5e76\u8f6c\u5199\u3002");
    } finally {
      setTranscribing(false);
    }
  }

  async function submitAnswer() {
    if (!session || !currentQuestion) return;

    const isOpenQuestion = currentQuestion.questionType === "OPEN";
    const hasChoiceAnswer = selectedOptions.length > 0;
    const hasTextAnswer = Boolean(draft.trim());

    if (!hasChoiceAnswer && !hasTextAnswer) {
      setError("\u8bf7\u5148\u8f93\u5165\u56de\u7b54\u6216\u9009\u62e9\u9009\u9879\u3002");
      return;
    }

    setSubmitPending(true);
    setError(null);

    try {
      const response = await fetch("/api/interview/session/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionToken: session.publicToken,
          answerText: isOpenQuestion ? draft.trim() : null,
          selectedOptions,
          audioAssetId: isOpenQuestion ? audioAssetId : null,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as { error?: string; session?: SessionState };
      if (!response.ok || !data.session) {
        setError(data.error ?? "\u65e0\u6cd5\u63d0\u4ea4\u5f53\u524d\u56de\u7b54\uff0c\u8bf7\u7a0d\u540e\u91cd\u8bd5\u3002");
        return;
      }

      setSession(data.session);
      setDraft("");
      setSelectedOptions([]);
      setAudioAssetId(null);

      if (data.session.status === "COMPLETED") {
        window.localStorage.removeItem(storageKey);
        router.replace(`/i/${shareCode}/done`);
      }
    } catch {
      setError("\u7f51\u7edc\u5f02\u5e38\uff0c\u6682\u65f6\u65e0\u6cd5\u63d0\u4ea4\u56de\u7b54\u3002");
    } finally {
      setSubmitPending(false);
    }
  }

  const safeError = error ?? null;
  const thinkingHint = submitElapsedSeconds > 0
    ? `\u6b63\u5728\u601d\u8003\u5e76\u751f\u6210\u4e0b\u4e00\u9898 \u00b7 \u5df2\u7b49\u5f85 ${submitElapsedSeconds} \u79d2`
    : "\u6b63\u5728\u601d\u8003\u5e76\u751f\u6210\u4e0b\u4e00\u9898";

  if (!available) {
    return (
      <div className="interview-page interview-dark">
        <main className="interview-stage interview-center-stage">
          <section className="question-focus">
            <div>
              <span className="badge-chip">{"\u8bbf\u8c08\u6682\u4e0d\u53ef\u7528"}</span>
              <h1>{project.name}</h1>
              <p>{unavailableMessage ?? "\u5f53\u524d\u5206\u4eab\u94fe\u63a5\u6682\u65f6\u4e0d\u53ef\u7528\u3002"}</p>
            </div>
          </section>
        </main>
      </div>
    );
  }

  if (sessionChecking) {
    return (
      <div className="interview-page interview-dark">
        <main className="interview-stage interview-center-stage">
          <section className="question-focus">
            <div className="stack-gap align-center">
              <LoaderCircle className="spin" size={24} />
              <p>{"\u6b63\u5728\u6062\u590d\u8bbf\u8c08\u8fdb\u5ea6..."}</p>
            </div>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="interview-page interview-dark">
      <main className="interview-stage">
        {!session ? (
          <>
            <section className="minimal-toolbar">
              <span className="badge-chip">{project.name}</span>
            </section>
            <section className="question-focus">
              <div className="stack-gap align-center" style={{ width: "100%", maxWidth: 760 }}>
                <h1>{project.introText}</h1>
                <p className="helper-text">{project.consentText}</p>
                <div className="section-card stack-gap" style={{ width: "100%", textAlign: "left" }}>
                  {project.respondentFields.map((field) => (
                    <label className="form-field" key={field.key}>
                      <span className="form-label">
                        {field.label}
                        {field.required ? " *" : ""}
                      </span>
                      {field.type === "TEXTAREA" ? (
                        <textarea
                          className="text-area compact"
                          onChange={(event) => setFormValues((current) => ({ ...current, [field.key]: event.target.value }))}
                          placeholder={field.placeholder ?? ""}
                          value={formValues[field.key] ?? ""}
                        />
                      ) : field.type === "SELECT" ? (
                        <select
                          className="select-input"
                          onChange={(event) => setFormValues((current) => ({ ...current, [field.key]: event.target.value }))}
                          value={formValues[field.key] ?? ""}
                        >
                          <option value="">{"\u8bf7\u9009\u62e9"}</option>
                          {field.options.map((option) => (
                            <option key={option} value={option}>{option}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          className="text-input"
                          onChange={(event) => setFormValues((current) => ({ ...current, [field.key]: event.target.value }))}
                          placeholder={field.placeholder ?? ""}
                          type={fieldInputType(field)}
                          value={formValues[field.key] ?? ""}
                        />
                      )}
                    </label>
                  ))}

                  <label className="switch-line">
                    <span>{"\u6211\u5df2\u77e5\u6653\u5e76\u540c\u610f\u7ee7\u7eed"}</span>
                    <input checked={consented} onChange={(event) => setConsented(event.target.checked)} type="checkbox" />
                  </label>

                  {safeError ? <p className="helper-text danger-text wrap-anywhere" role="alert">{safeError}</p> : null}

                  <button className="primary-button" disabled={startPending} onClick={startSession} type="button">
                    {startPending ? "\u63d0\u4ea4\u4e2d..." : "\u5f00\u59cb\u8bbf\u8c08"}
                  </button>
                </div>
              </div>
            </section>
          </>
        ) : (
          <>
            <section className="minimal-toolbar row-between wrap-row">
              <span className="badge-chip">{project.name}</span>
              <span className="helper-text">{"\u6bcf\u8f6e\u56de\u7b54\u90fd\u4f1a\u81ea\u52a8\u4fdd\u5b58"}</span>
            </section>

            {session.turns.length ? (
              <section className="history-stack history-narrow history-compact">
                {session.turns.map((turn) => (
                  <article className="history-card chat-bubble" key={turn.id}>
                    <div className="question-bubble">
                      <span className="tiny-pill">{turn.promptType === "MAIN" ? "\u4e3b\u95ee\u9898" : "AI \u8ffd\u95ee"}</span>
                      <p className="prompt-text">{turn.askedPrompt}</p>
                    </div>
                    <div className="answer-bubble">
                      <p>{turn.answerText}</p>
                      {turn.audioUrl ? <audio controls src={turn.audioUrl} style={{ marginTop: 12, width: "100%" }} /> : null}
                    </div>
                  </article>
                ))}
              </section>
            ) : null}

            <section className="question-focus interview-question-card active-question-stage" ref={currentQuestionRef}>
              <div className={`stack-gap align-center question-stage-body prompt-stage-enter ${questionLayoutClass}`} key={promptMotionKey} style={{ width: "100%" }}>
                <span className="badge-chip question-stage-badge">
                  {session.currentPromptType === "MAIN" ? `\u95ee\u9898 ${session.currentQuestionIndex + 1}` : "AI \u8ffd\u95ee"}
                </span>
                <div className={`current-question-shell ${questionLayoutClass}`}>
                  <h2 className="current-question">
                    {(promptLines.length ? promptLines : [session.currentPromptText]).map((line, index) => (
                      <span className="question-line" key={`${promptMotionKey}-${index}`}>
                        {line}
                      </span>
                    ))}
                  </h2>
                  {submitPending ? (
                    <div aria-live="polite" className="thinking-panel" role="status">
                      <div className="thinking-panel__row">
                        <span aria-hidden="true" className="thinking-dots">
                          <span />
                          <span />
                          <span />
                        </span>
                        <strong>{"思考中"}</strong>
                      </div>
                      <p>{"已收到你的回答，正在整理并生成下一题，请稍候。"}</p>
                      <span className="thinking-panel__timer">{thinkingHint}</span>
                    </div>
                  ) : null}
                </div>
                {currentQuestion?.imageUrl && session.currentPromptType === "MAIN" ? (
                  <AdaptivePreviewImage
                    alt={"\u95ee\u9898\u56fe\u7247"}
                    className="question-preview-image"
                    height={540}
                    onLoad={() => centerCurrentQuestion("auto")}
                    sizes="(max-width: 768px) 90vw, 320px"
                    src={currentQuestion.imageUrl}
                    style={{ maxWidth: 320, height: "auto" }}
                    width={960}
                  />
                ) : null}
                {isChoiceQuestion && currentQuestion ? (
                  <div className="option-grid interview-option-grid">
                    {currentQuestion.options.map((option) => {
                      const active = selectedOptions.includes(option);
                      return (
                        <button
                          className={`option-card ${active ? "active" : ""}`}
                          key={option}
                          onClick={() => toggleOption(option)}
                          type="button"
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </section>
          </>
        )}
      </main>

      {session ? (
        <div className="composer-shell">
          <section className="composer composer-dark interview-composer" ref={composerRef}>
            {isChoiceQuestion ? (
              <div className="choice-composer">
                <p className="helper-text">{"\u9009\u62e9\u9898\u63d0\u4ea4\u540e\u4f1a\u76f4\u63a5\u8fdb\u5165\u4e0b\u4e00\u9898\uff0c\u4e0d\u4f1a\u89e6\u53d1 AI \u8ffd\u95ee\u3002"}</p>
                <button className="primary-button" disabled={submitPending || selectedOptions.length === 0} onClick={submitAnswer} type="button">
                  <Send size={16} />
                  {submitPending ? "\u601d\u8003\u4e2d..." : "\u63d0\u4ea4\u7b54\u6848"}
                </button>
              </div>
            ) : (
              <>
                <div className="composer-tabs">
                  <button className={`toggle-button ${mode === "voice" ? "active" : ""}`} onClick={() => setMode("voice")} type="button">
                    <Mic size={16} />
                    {"\u8bed\u97f3\u8f93\u5165"}
                  </button>
                  <button className={`toggle-button ${mode === "text" ? "active" : ""}`} onClick={() => setMode("text")} type="button">
                    <Keyboard size={16} />
                    {"\u6587\u5b57\u8f93\u5165"}
                  </button>
                </div>

                {mode === "voice" ? (
                  <div className="record-panel">
                    <div className="composer-row">
                      <textarea
                        className="text-area"
                        onChange={(event) => setDraft(event.target.value)}
                        placeholder={transcribing ? "\u6b63\u5728\u8f6c\u5199\u8bed\u97f3..." : "\u5f55\u97f3\u7ed3\u675f\u540e\uff0c\u8f6c\u5199\u5185\u5bb9\u4f1a\u51fa\u73b0\u5728\u8fd9\u91cc\uff0c\u4f60\u53ef\u4ee5\u68c0\u67e5\u5e76\u4fee\u6539\u3002"}
                        value={draft}
                      />
                      <div className="stack-gap small-gap button-column">
                        {!recording ? (
                          <button className="secondary-button" disabled={transcribing || submitPending} onClick={startRecording} type="button">
                            <Mic size={16} />
                            {"\u5f00\u59cb\u5f55\u97f3"}
                          </button>
                        ) : (
                          <button className="ghost-button danger-ghost" onClick={stopRecording} type="button">
                            <Square size={16} />
                            {"\u505c\u6b62\u5f55\u97f3"}
                          </button>
                        )}
                        <button className="primary-button" disabled={submitPending || transcribing || !draft.trim()} onClick={submitAnswer} type="button">
                          <Send size={16} />
                          {submitPending ? "\u601d\u8003\u4e2d..." : "\u63d0\u4ea4\u56de\u7b54"}
                        </button>
                      </div>
                    </div>
                    <p className="helper-text">{"\u5f55\u97f3\u4f1a\u5148\u4fdd\u5b58\u4e3a\u672c\u5730 WAV\uff0c\u518d\u4e0a\u4f20\u5e76\u901a\u8fc7\u8baf\u98de IAT \u8f6c\u5199\uff1b\u5982\u679c\u5f55\u97f3\u4e0d\u53ef\u7528\uff0c\u53ef\u5207\u6362\u5230\u6587\u5b57\u8f93\u5165\u3002"}</p>
                  </div>
                ) : (
                  <div className="composer-row">
                    <textarea className="text-area composer-textarea" onChange={(event) => setDraft(event.target.value)} placeholder={"\u8bf7\u8f93\u5165\u4f60\u7684\u56de\u7b54..."} value={draft} />
                    <button className="primary-button" disabled={submitPending || !draft.trim()} onClick={submitAnswer} type="button">
                      <Send size={16} />
                      {submitPending ? "\u601d\u8003\u4e2d..." : "\u53d1\u9001"}
                    </button>
                  </div>
                )}
              </>
            )}

            {safeError ? <p className="helper-text danger-text wrap-anywhere" role="alert">{safeError}</p> : null}
          </section>
        </div>
      ) : null}
    </div>
  );
}
