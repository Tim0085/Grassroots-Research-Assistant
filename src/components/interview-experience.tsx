"use client";

import { Keyboard, LoaderCircle, Mic, Power, RotateCcw, Send, Square, Volume2, VolumeX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
  respondentIp?: string | null;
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
    saveInterviewAudio: boolean;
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

type TencentRealtimeMessage = {
  code?: number;
  message?: string;
  final?: number;
  result?: {
    index?: number | string;
    slice_type?: number;
    voice_text_str?: string;
  };
};

const INTERVIEW_TTS_STORAGE_KEY = "grassroots-interview-tts-enabled";
const TARGET_SAMPLE_RATE = 16000;

function encodePcmChunk(samples: Float32Array, inputSampleRate: number, outputSampleRate = TARGET_SAMPLE_RATE) {
  const downsampled = downsampleBuffer(samples, inputSampleRate, outputSampleRate);
  const buffer = new ArrayBuffer(downsampled.length * 2);
  const view = new DataView(buffer);

  for (let index = 0; index < downsampled.length; index += 1) {
    const value = Math.max(-1, Math.min(1, downsampled[index]));
    view.setInt16(index * 2, value < 0 ? value * 0x8000 : value * 0x7fff, true);
  }

  return buffer;
}

function joinRealtimeSegments(segments: Map<number, string>) {
  return [...segments.entries()]
    .sort((left, right) => left[0] - right[0])
    .map(([, text]) => text.trim())
    .filter(Boolean)
    .join("");
}

function buildRecordedDraft(prefix: string, transcript: string) {
  const trimmedPrefix = prefix.trim();
  const trimmedTranscript = transcript.trim();

  if (trimmedPrefix && trimmedTranscript) {
    return `${trimmedPrefix}\n${trimmedTranscript}`;
  }

  return trimmedPrefix || trimmedTranscript;
}

function buildPromptSpeechText(session: SessionState | null, currentQuestion: ProjectQuestion | null) {
  const baseText = session?.currentPromptText?.trim() || "";
  if (!baseText) {
    return "";
  }

  if (
    session?.currentPromptType === "MAIN" &&
    currentQuestion &&
    currentQuestion.questionType !== "OPEN" &&
    currentQuestion.options.length
  ) {
    const optionsText = currentQuestion.options.map((option, index) => `选项${index + 1}，${option}`).join("。");
    return optionsText ? `${baseText.replace(/[。！？!?]$/, "")}。${optionsText}。` : baseText;
  }

  return baseText;
}

export function InterviewExperience({ shareCode, available, unavailableMessage, project }: InterviewExperienceProps) {
  const router = useRouter();
  const storageKey = buildSessionStorageKey(shareCode);
  const recorderRefs = useRef<RecorderRefs>({
    context: null,
    source: null,
    processor: null,
    stream: null,
    sampleRate: TARGET_SAMPLE_RATE,
  });
  const audioChunksRef = useRef<Float32Array[]>([]);
  const asrSocketRef = useRef<WebSocket | null>(null);
  const asrPendingChunksRef = useRef<ArrayBuffer[]>([]);
  const asrSegmentsRef = useRef<Map<number, string>>(new Map());
  const asrFinalizePromiseRef = useRef<Promise<void> | null>(null);
  const asrFinalizeResolveRef = useRef<(() => void) | null>(null);
  const asrStreamingEnabledRef = useRef(false);
  const recordingDraftPrefixRef = useRef("");
  const liveTranscriptRef = useRef("");
  const audioUploadPromiseRef = useRef<Promise<string | null> | null>(null);
  const promptAudioRef = useRef<HTMLAudioElement | null>(null);
  const promptAudioUrlRef = useRef<string | null>(null);
  const promptFetchAbortRef = useRef<AbortController | null>(null);
  const promptPlaybackRequestRef = useRef(0);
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
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [audioAssetId, setAudioAssetId] = useState<string | null>(null);
  const [asrConnecting, setAsrConnecting] = useState(false);
  const [asrFinalizing, setAsrFinalizing] = useState(false);
  const [audioSaving, setAudioSaving] = useState(false);
  const [audioSaveWarning, setAudioSaveWarning] = useState<string | null>(null);
  const [promptTtsEnabled, setPromptTtsEnabled] = useState(true);
  const [promptTtsReady, setPromptTtsReady] = useState(false);
  const [promptLoading, setPromptLoading] = useState(false);
  const [promptPlaying, setPromptPlaying] = useState(false);
  const [promptError, setPromptError] = useState<string | null>(null);
  const [promptMotionKey, setPromptMotionKey] = useState(0);
  const [submitElapsedSeconds, setSubmitElapsedSeconds] = useState(0);
  const [terminatePending, setTerminatePending] = useState(false);
  const [toolbarMounted, setToolbarMounted] = useState(false);
  const [doneRedirectingStatus, setDoneRedirectingStatus] = useState<SessionState["status"] | null>(null);

  const navigateToDone = useCallback((status: SessionState["status"]) => {
    const nextUrl = status === "ABANDONED" ? `/i/${shareCode}/done?state=abandoned` : `/i/${shareCode}/done`;
    router.replace(nextUrl);
  }, [router, shareCode]);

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
      sampleRate: TARGET_SAMPLE_RATE,
    };
  }

  const resolveAsrFinalization = useCallback(() => {
    asrFinalizeResolveRef.current?.();
    asrFinalizeResolveRef.current = null;
    asrFinalizePromiseRef.current = null;
  }, []);

  const resetRealtimeAsr = useCallback((skipStateReset = false) => {
    asrStreamingEnabledRef.current = false;
    asrPendingChunksRef.current = [];
    asrSegmentsRef.current = new Map();

    if (asrSocketRef.current && asrSocketRef.current.readyState < WebSocket.CLOSING) {
      try {
        asrSocketRef.current.close();
      } catch {}
    }

    asrSocketRef.current = null;

    if (!skipStateReset) {
      setAsrConnecting(false);
      setAsrFinalizing(false);
    }

    resolveAsrFinalization();
  }, [resolveAsrFinalization]);

  const releasePromptAudioUrl = useCallback(() => {
    if (promptAudioUrlRef.current) {
      URL.revokeObjectURL(promptAudioUrlRef.current);
      promptAudioUrlRef.current = null;
    }
  }, []);

  const stopPromptPlayback = useCallback((clearPromptError = false, skipStateReset = false) => {
    promptPlaybackRequestRef.current += 1;
    promptFetchAbortRef.current?.abort();
    promptFetchAbortRef.current = null;

    if (promptAudioRef.current) {
      promptAudioRef.current.pause();
      promptAudioRef.current.src = "";
      promptAudioRef.current = null;
    }

    releasePromptAudioUrl();

    if (!skipStateReset) {
      setPromptLoading(false);
      setPromptPlaying(false);
    }

    if (clearPromptError && !skipStateReset) {
      setPromptError(null);
    }
  }, [releasePromptAudioUrl]);

  function applyRealtimeTranscript(transcript: string) {
    liveTranscriptRef.current = transcript;
    setDraft(buildRecordedDraft(recordingDraftPrefixRef.current, transcript));
  }

  function flushPendingAsrAudio() {
    const socket = asrSocketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      return;
    }

    while (asrPendingChunksRef.current.length) {
      const chunk = asrPendingChunksRef.current.shift();
      if (!chunk) {
        continue;
      }

      socket.send(chunk);
    }
  }

  async function finalizeRealtimeSocket() {
    const socket = asrSocketRef.current;
    const finalizePromise = asrFinalizePromiseRef.current;

    if (!socket) {
      resolveAsrFinalization();
      return;
    }

    let timeoutId = 0;

    try {
      const timeoutPromise = new Promise<void>((resolve) => {
        timeoutId = window.setTimeout(() => {
          try {
            socket.close();
          } catch {}
          resolve();
        }, 1200);
      });

      if (socket.readyState === WebSocket.OPEN) {
        flushPendingAsrAudio();
        try {
          socket.send(JSON.stringify({ type: "end" }));
        } catch {
          try {
            socket.close();
          } catch {}
        }
      } else if (socket.readyState === WebSocket.CONNECTING) {
        try {
          socket.close();
        } catch {}
      }

      await Promise.race([finalizePromise ?? Promise.resolve(), timeoutPromise]);
    } finally {
      window.clearTimeout(timeoutId);
      asrSocketRef.current = null;
      asrPendingChunksRef.current = [];
      asrStreamingEnabledRef.current = false;
      resolveAsrFinalization();
    }
  }

  async function uploadRecordedAudio(file: File, transcriptText: string, sessionToken: string) {
    const formData = new FormData();
    formData.append("audio", file);
    formData.append("sessionToken", sessionToken);
    formData.append("provider", "tencent-realtime-asr");

    if (transcriptText.trim()) {
      formData.append("transcript", transcriptText.trim());
    }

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
      throw new Error(data.error ?? "无法保存当前录音。");
    }

    return data.audioAssetId;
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

      if (data.session.status !== "ACTIVE") {
        window.localStorage.removeItem(storageKey);
        setDoneRedirectingStatus(data.session.status);
        navigateToDone(data.session.status);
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
  }, [navigateToDone, storageKey]);

  useEffect(() => {
    return () => {
      cleanupRecorder();
      resetRealtimeAsr(true);
      stopPromptPlayback(false, true);
    };
  }, [resetRealtimeAsr, stopPromptPlayback]);

  useEffect(() => {
    const saved = window.localStorage.getItem(INTERVIEW_TTS_STORAGE_KEY);
    setPromptTtsEnabled(saved !== "0");
    setPromptTtsReady(true);
  }, []);

  useEffect(() => {
    setToolbarMounted(true);
    return () => setToolbarMounted(false);
  }, []);

  useEffect(() => {
    if (!promptTtsReady) {
      return;
    }

    window.localStorage.setItem(INTERVIEW_TTS_STORAGE_KEY, promptTtsEnabled ? "1" : "0");
  }, [promptTtsEnabled, promptTtsReady]);

  const currentQuestion = useMemo(() => {
    const questions = session?.project.questions ?? project.questions;
    const index = session?.currentQuestionIndex ?? 0;
    return questions[index] ?? null;
  }, [project.questions, session?.currentQuestionIndex, session?.project.questions]);

  const promptLines = useMemo(() => splitPromptForDisplay(session?.currentPromptText ?? ""), [session?.currentPromptText]);
  const promptSpeechText = useMemo(() => buildPromptSpeechText(session, currentQuestion), [currentQuestion, session]);

  const playPromptAudio = useCallback(async () => {
    const speechText = buildPromptSpeechText(session, currentQuestion);
    if (!speechText.trim()) {
      return;
    }

    stopPromptPlayback(true);

    const playbackRequestId = promptPlaybackRequestRef.current;

    const controller = new AbortController();
    promptFetchAbortRef.current = controller;
    setPromptLoading(true);

    try {
      const response = await fetch("/api/interview/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: speechText }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "当前题目暂时无法语音播报。");
      }

      const audioBlob = await response.blob();
      if (controller.signal.aborted || promptPlaybackRequestRef.current !== playbackRequestId) {
        return;
      }

      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);

      promptAudioRef.current = audio;
      promptAudioUrlRef.current = audioUrl;

      audio.addEventListener("ended", () => {
        if (promptPlaybackRequestRef.current !== playbackRequestId) {
          return;
        }

        setPromptPlaying(false);
        releasePromptAudioUrl();
        promptAudioRef.current = null;
      });

      audio.addEventListener("error", () => {
        if (promptPlaybackRequestRef.current !== playbackRequestId) {
          return;
        }

        setPromptPlaying(false);
        setPromptError("题目播报失败，请稍后重试。");
        releasePromptAudioUrl();
        promptAudioRef.current = null;
      });

      await audio.play();

      if (promptPlaybackRequestRef.current !== playbackRequestId) {
        audio.pause();
        return;
      }

      setPromptPlaying(true);
    } catch (error) {
      if (
        controller.signal.aborted ||
        promptPlaybackRequestRef.current !== playbackRequestId ||
        (error instanceof Error && error.name === "AbortError")
      ) {
        return;
      }

      if (error instanceof Error && error.name === "NotAllowedError") {
        setPromptError("浏览器拦截了自动播报，你可以点击“重播题目”。");
      } else {
        setPromptError(error instanceof Error ? error.message : "题目播报失败，请稍后重试。");
      }

      setPromptPlaying(false);
    } finally {
      if (promptFetchAbortRef.current === controller) {
        promptFetchAbortRef.current = null;
      }

      if (promptPlaybackRequestRef.current === playbackRequestId) {
        setPromptLoading(false);
      }
    }
  }, [currentQuestion, releasePromptAudioUrl, session, stopPromptPlayback]);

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
    const delta = targetTop - window.scrollY;

    if (Math.abs(delta) < 12) {
      return;
    }

    window.scrollTo({
      top: Math.max(0, targetTop),
      behavior: Math.abs(delta) < 72 && behavior === "smooth" ? "auto" : behavior,
    });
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
    if (!promptTtsReady || !promptSignature) {
      return;
    }

    setPromptError(null);
    stopPromptPlayback(true);

    if (!promptTtsEnabled || !promptSpeechText.trim()) {
      return;
    }

    const timer = window.setTimeout(() => {
      void playPromptAudio();
    }, 220);

    return () => {
      window.clearTimeout(timer);
    };
  }, [playPromptAudio, promptSignature, promptSpeechText, promptTtsEnabled, promptTtsReady, stopPromptPlayback]);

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
    if (recording || submitPending) {
      stopPromptPlayback();
    }
  }, [recording, stopPromptPlayback, submitPending]);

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

  useEffect(() => {
    if (!session || !submitPending) {
      return;
    }

    let frameA = 0;
    let frameB = 0;
    const timers = [
      window.setTimeout(() => {
        centerCurrentQuestion("smooth");
      }, 180),
      window.setTimeout(() => {
        centerCurrentQuestion("auto");
      }, 420),
      window.setTimeout(() => {
        centerCurrentQuestion("auto");
      }, 720),
    ];

    frameA = window.requestAnimationFrame(() => {
      frameB = window.requestAnimationFrame(() => {
        centerCurrentQuestion("smooth");
      });
    });

    return () => {
      window.cancelAnimationFrame(frameA);
      window.cancelAnimationFrame(frameB);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [centerCurrentQuestion, session, submitPending]);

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
    const AudioContextConstructor = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!("mediaDevices" in navigator) || !AudioContextConstructor) {
      setError("\u5f53\u524d\u6d4f\u89c8\u5668\u4e0d\u652f\u6301\u5f55\u97f3\u529f\u80fd\u3002");
      return;
    }

    setError(null);
    setPromptError(null);
    setAudioSaveWarning(null);
    stopPromptPlayback(true);
    audioChunksRef.current = [];
    asrSegmentsRef.current = new Map();
    asrPendingChunksRef.current = [];
    asrStreamingEnabledRef.current = true;
    liveTranscriptRef.current = "";
    recordingDraftPrefixRef.current = draft.trim();
    setAudioAssetId(null);

    let stream: MediaStream | null = null;

    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const tokenResponse = await fetch(`/api/interview/asr/token?sessionToken=${encodeURIComponent(session.publicToken)}`, {
        cache: "no-store",
      });
      const tokenData = (await tokenResponse.json().catch(() => ({}))) as {
        error?: string;
        url?: string;
        sampleRate?: number;
      };

      if (!tokenResponse.ok || !tokenData.url) {
        stream.getTracks().forEach((track) => track.stop());
        asrStreamingEnabledRef.current = false;
        setError(tokenData.error ?? "无法连接腾讯云实时识别，请稍后重试或改用文字输入。");
        return;
      }

      const context = new AudioContextConstructor();
      if (context.state === "suspended") {
        await context.resume();
      }
      const source = context.createMediaStreamSource(stream);
      const processor = context.createScriptProcessor(4096, 1, 1);

      asrFinalizePromiseRef.current = new Promise<void>((resolve) => {
        asrFinalizeResolveRef.current = resolve;
      });

      const socket = new WebSocket(tokenData.url);
      asrSocketRef.current = socket;
      setAsrConnecting(true);

      socket.addEventListener("open", () => {
        setAsrConnecting(false);
        flushPendingAsrAudio();
      });

      socket.addEventListener("message", (event) => {
        try {
          const payload = JSON.parse(String(event.data)) as TencentRealtimeMessage;

          if (payload.code && payload.code !== 0) {
            asrStreamingEnabledRef.current = false;
            asrSocketRef.current = null;
            asrPendingChunksRef.current = [];
            setAsrConnecting(false);
            setError(payload.message || "实时识别连接中断，本次录音停止后会尝试整段转写。");
            resolveAsrFinalization();
            return;
          }

          const rawIndex = payload.result?.index;
          const segmentIndex = typeof rawIndex === "string" ? Number(rawIndex) : rawIndex;
          const segmentText = payload.result?.voice_text_str?.trim() || "";

          if (typeof segmentIndex === "number" && Number.isFinite(segmentIndex)) {
            asrSegmentsRef.current.set(segmentIndex, segmentText);
            applyRealtimeTranscript(joinRealtimeSegments(asrSegmentsRef.current));
          }

          if (payload.final === 1) {
            resolveAsrFinalization();
          }
        } catch {}
      });

      socket.addEventListener("error", () => {
        asrStreamingEnabledRef.current = false;
        asrSocketRef.current = null;
        asrPendingChunksRef.current = [];
        setAsrConnecting(false);
        setError("实时识别连接中断，本次录音停止后会尝试整段转写，也可以切换为文字输入。");
        resolveAsrFinalization();
      });

      socket.addEventListener("close", () => {
        setAsrConnecting(false);
        resolveAsrFinalization();
      });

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

        if (!asrStreamingEnabledRef.current) {
          return;
        }

        const pcmChunk = encodePcmChunk(channelData, context.sampleRate, tokenData.sampleRate ?? TARGET_SAMPLE_RATE);
        const activeSocket = asrSocketRef.current;

        if (activeSocket?.readyState === WebSocket.OPEN) {
          activeSocket.send(pcmChunk);
          return;
        }

        if (activeSocket?.readyState === WebSocket.CONNECTING) {
          asrPendingChunksRef.current.push(pcmChunk);
        }
      };

      source.connect(processor);
      processor.connect(context.destination);
      setRecording(true);
    } catch {
      cleanupRecorder();
      resetRealtimeAsr();
      stream?.getTracks().forEach((track) => track.stop());
      setError("\u9ea6\u514b\u98ce\u6743\u9650\u88ab\u62d2\u7edd\uff0c\u6216\u5f55\u97f3\u542f\u52a8\u5931\u8d25\u3002");
    }
  }

  async function stopRecording() {
    if (!session) return;

    const refs = recorderRefs.current;
    setRecording(false);
    setAsrFinalizing(true);
    cleanupRecorder();

    const merged = mergeFloat32Arrays(audioChunksRef.current);
    if (!merged.length) {
      setAsrFinalizing(false);
      setError("\u672a\u5f55\u5230\u6709\u6548\u97f3\u9891\uff0c\u8bf7\u91cd\u8bd5\u3002");
      return;
    }

    await finalizeRealtimeSocket();
    setAsrFinalizing(false);

    const finalTranscript = buildRecordedDraft(recordingDraftPrefixRef.current, liveTranscriptRef.current) || draft.trim();
    if (finalTranscript) {
      setDraft(finalTranscript);
    }

    if (!project.saveInterviewAudio) {
      setAudioAssetId(null);
      setAudioSaveWarning(null);
      audioUploadPromiseRef.current = null;
      return;
    }

    const downsampled = downsampleBuffer(merged, refs.sampleRate || TARGET_SAMPLE_RATE, TARGET_SAMPLE_RATE);
    const wavBuffer = encodeWav(downsampled, TARGET_SAMPLE_RATE);
    const blob = new Blob([wavBuffer], { type: "audio/wav" });
    const file = new File([blob], `recording-${Date.now()}.wav`, { type: "audio/wav" });

    setAudioSaving(true);
    setAudioSaveWarning(null);

    const uploadPromise = uploadRecordedAudio(file, finalTranscript, session.publicToken)
      .then((nextAudioAssetId) => {
        setAudioAssetId(nextAudioAssetId);
        return nextAudioAssetId;
      })
      .catch((uploadError) => {
        setAudioAssetId(null);
        setAudioSaveWarning(
          uploadError instanceof Error
            ? `${uploadError.message}，但你仍可直接提交文字答案。`
            : "录音保存失败，但你仍可直接提交文字答案。",
        );
        return null;
      })
      .finally(() => {
        audioUploadPromiseRef.current = null;
        setAudioSaving(false);
      });

    audioUploadPromiseRef.current = uploadPromise;
  }

  async function submitAnswer() {
    if (!session || !currentQuestion) return;

    if (recording) {
      setError("请先停止录音，再提交回答。");
      return;
    }

    const isOpenQuestion = currentQuestion.questionType === "OPEN";
    const hasChoiceAnswer = selectedOptions.length > 0;
    const hasTextAnswer = Boolean(draft.trim());

    if (!hasChoiceAnswer && !hasTextAnswer) {
      setError("\u8bf7\u5148\u8f93\u5165\u56de\u7b54\u6216\u9009\u62e9\u9009\u9879\u3002");
      return;
    }

    setSubmitPending(true);
    setError(null);
    setPromptError(null);
    stopPromptPlayback();

    try {
      let pendingAudioAssetId = audioAssetId;

      if (isOpenQuestion && audioUploadPromiseRef.current) {
        pendingAudioAssetId = await audioUploadPromiseRef.current;
      }

      const response = await fetch("/api/interview/session/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionToken: session.publicToken,
          answerText: isOpenQuestion ? draft.trim() : null,
          selectedOptions,
          audioAssetId: isOpenQuestion ? pendingAudioAssetId : null,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as { error?: string; session?: SessionState };
      if (!response.ok || !data.session) {
        setError(data.error ?? "\u65e0\u6cd5\u63d0\u4ea4\u5f53\u524d\u56de\u7b54\uff0c\u8bf7\u7a0d\u540e\u91cd\u8bd5\u3002");
        return;
      }

      if (data.session.status !== "ACTIVE") {
        window.localStorage.removeItem(storageKey);
        setDoneRedirectingStatus(data.session.status);
        navigateToDone(data.session.status);
        return;
      }

      setSession(data.session);
      setDraft("");
      setSelectedOptions([]);
      setAudioAssetId(null);
      setAudioSaveWarning(null);
    } catch {
      setError("\u7f51\u7edc\u5f02\u5e38\uff0c\u6682\u65f6\u65e0\u6cd5\u63d0\u4ea4\u56de\u7b54\u3002");
    } finally {
      setSubmitPending(false);
    }
  }

  async function terminateInterview() {
    if (!session || terminatePending || submitPending || startPending) {
      return;
    }

    const confirmed = window.confirm("确认提前终止本次访谈吗？终止后将结束当前会话，并返回结束页。");
    if (!confirmed) {
      return;
    }

    setTerminatePending(true);
    setError(null);
    setPromptError(null);
    stopPromptPlayback(true);

    if (recording) {
      cleanupRecorder();
      resetRealtimeAsr(true);
      setRecording(false);
      setAsrConnecting(false);
      setAsrFinalizing(false);
    }

    try {
      const response = await fetch("/api/interview/session/end", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionToken: session.publicToken }),
      });

      const data = (await response.json().catch(() => ({}))) as { error?: string; session?: SessionState };
      if (!response.ok || !data.session) {
        setError(data.error ?? "暂时无法终止当前访谈，请稍后重试。");
        return;
      }

      window.localStorage.removeItem(storageKey);
      setDoneRedirectingStatus(data.session.status);
      navigateToDone(data.session.status);
    } catch {
      setError("网络异常，暂时无法终止当前访谈。");
    } finally {
      setTerminatePending(false);
    }
  }

  const safeError = error ?? null;
  const thinkingHint = submitElapsedSeconds > 0
    ? `\u6b63\u5728\u751f\u6210\u4e0b\u4e00\u9898 \u00b7 \u5df2\u7b49\u5f85 ${submitElapsedSeconds} \u79d2`
    : "\u6b63\u5728\u751f\u6210\u4e0b\u4e00\u9898";
  const voicePanelHint = recording
    ? "正在实时转写，你说的内容会同步整理到草稿里。"
    : asrConnecting
      ? "正在连接语音识别..."
      : asrFinalizing
        ? "正在整理最后一段录音..."
        : audioSaving
          ? "录音已结束，正在保存音频和转写结果..."
          : null;

  const floatingToolbar = session && toolbarMounted
    ? createPortal(
        <div className="interview-floating-toolbar-shell">
          <section className="minimal-toolbar interview-floating-toolbar">
            <div className="interview-toolbar-side interview-toolbar-side-left">
              <button
                className="ghost-button danger-ghost interview-toolbar-button"
                disabled={terminatePending || submitPending || startPending}
                onClick={terminateInterview}
                type="button"
              >
                <Power size={16} />
                {terminatePending ? "终止中..." : "终止访谈"}
              </button>
            </div>

            <div className="interview-toolbar-center">
              <span className="badge-chip interview-toolbar-badge">{project.name}</span>
            </div>

            <div className="interview-toolbar-side interview-toolbar-side-right">
              <button
                className={`toggle-button interview-toolbar-button ${promptTtsEnabled ? "active" : ""}`}
                onClick={() => {
                  if (promptTtsEnabled) {
                    stopPromptPlayback();
                  }
                  setPromptTtsEnabled((current) => !current);
                }}
                type="button"
              >
                {promptTtsEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
                {promptTtsEnabled ? "语音播报开" : "语音播报关"}
              </button>
            </div>
          </section>
        </div>,
        document.body,
      )
    : null;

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

  if (doneRedirectingStatus) {
    return (
      <div className="interview-page interview-dark">
        <main className="interview-stage interview-center-stage">
          <section className="question-focus">
            <div className="stack-gap align-center">
              <LoaderCircle className="spin" size={24} />
              <p>{doneRedirectingStatus === "ABANDONED" ? "正在结束访谈..." : "正在完成访谈..."}</p>
            </div>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="interview-page interview-dark">
      {floatingToolbar}

      <main className={`interview-stage ${session ? "interview-stage-with-toolbar" : ""}`}>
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
                  <div className="question-stage-actions">
                    <button className="ghost-button" disabled={promptLoading || submitPending} onClick={() => void playPromptAudio()} type="button">
                      {promptLoading ? <LoaderCircle className="spin" size={16} /> : <RotateCcw size={16} />}
                      {promptLoading ? "生成播报中..." : "重播题目"}
                    </button>
                    <span className="helper-text question-stage-status">
                      {promptTtsEnabled
                        ? promptPlaying
                          ? "题目播报中"
                          : "已开启自动播报"
                        : "自动播报已关闭"}
                    </span>
                  </div>
                  {promptError ? <p className="helper-text danger-text wrap-anywhere" role="status">{promptError}</p> : null}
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
                      <p>{"已收到你的回答，正在生成下一题，请稍候。"}</p>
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
                  <button className={`toggle-button ${mode === "voice" ? "active" : ""}`} disabled={recording || asrFinalizing} onClick={() => setMode("voice")} type="button">
                    <Mic size={16} />
                    {"\u8bed\u97f3\u8f93\u5165"}
                  </button>
                  <button className={`toggle-button ${mode === "text" ? "active" : ""}`} disabled={recording || asrFinalizing} onClick={() => setMode("text")} type="button">
                    <Keyboard size={16} />
                    {"\u6587\u5b57\u8f93\u5165"}
                  </button>
                </div>

                {mode === "voice" ? (
                  <div className="record-panel">
                    <div className="composer-row">
                      <textarea
                        className="text-area interview-draft-textarea"
                        onChange={(event) => setDraft(event.target.value)}
                        placeholder={recording || asrConnecting ? "\u6b63\u5728\u5b9e\u65f6\u8f6c\u5199\uff0c\u4f60\u8bf4\u7684\u5185\u5bb9\u4f1a\u51fa\u73b0\u5728\u8fd9\u91cc..." : "\u8bf4\u8bdd\u5185\u5bb9\u4f1a\u5b9e\u65f6\u663e\u793a\u5728\u8fd9\u91cc\uff0c\u505c\u6b62\u540e\u4f60\u53ef\u4ee5\u7ee7\u7eed\u4fee\u6539\u3002"}
                        readOnly={recording || asrFinalizing}
                        value={draft}
                      />
                      <div className="stack-gap small-gap button-column">
                        {!recording ? (
                          <button className="secondary-button" disabled={asrConnecting || asrFinalizing || audioSaving || submitPending} onClick={startRecording} type="button">
                            <Mic size={16} />
                            {"\u5f00\u59cb\u5f55\u97f3"}
                          </button>
                        ) : (
                          <button className="ghost-button danger-ghost" disabled={asrFinalizing} onClick={stopRecording} type="button">
                            <Square size={16} />
                            {"\u505c\u6b62\u5f55\u97f3"}
                          </button>
                        )}
                        <button className="primary-button" disabled={submitPending || recording || asrConnecting || asrFinalizing || !draft.trim()} onClick={submitAnswer} type="button">
                          <Send size={16} />
                          {submitPending ? "\u601d\u8003\u4e2d..." : "\u63d0\u4ea4\u56de\u7b54"}
                        </button>
                      </div>
                    </div>
                    {voicePanelHint ? <p className="helper-text voice-panel-hint">{voicePanelHint}</p> : null}
                    {audioSaveWarning ? <p className="helper-text danger-text wrap-anywhere" role="status">{audioSaveWarning}</p> : null}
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
