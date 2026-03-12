"use client";

import { LoaderCircle, RotateCcw, Volume2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

const INTERVIEW_TTS_STORAGE_KEY = "grassroots-interview-tts-enabled";

type InterviewClosingSpeechProps = {
  text: string;
};

export function InterviewClosingSpeech({ text }: InterviewClosingSpeechProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);

  const releaseAudioUrl = useCallback(() => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  }, []);

  const stopAudio = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }

    releaseAudioUrl();
    setPlaying(false);
    setLoading(false);
  }, [releaseAudioUrl]);

  const play = useCallback(async () => {
    if (!text.trim()) {
      return;
    }

    stopAudio();

    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);

    try {
      const response = await fetch("/api/interview/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        signal: controller.signal,
      });

      if (!response.ok) {
        return;
      }

      const blob = await response.blob();
      if (controller.signal.aborted) {
        return;
      }

      const audioUrl = URL.createObjectURL(blob);
      const audio = new Audio(audioUrl);

      audioRef.current = audio;
      audioUrlRef.current = audioUrl;

      audio.addEventListener("ended", () => {
        setPlaying(false);
        releaseAudioUrl();
        audioRef.current = null;
      });

      audio.addEventListener("error", () => {
        setPlaying(false);
        releaseAudioUrl();
        audioRef.current = null;
      });

      await audio.play();
      setPlaying(true);
    } catch {
      setPlaying(false);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }

      setLoading(false);
    }
  }, [releaseAudioUrl, stopAudio, text]);

  useEffect(() => {
    const autoPlayEnabled = window.localStorage.getItem(INTERVIEW_TTS_STORAGE_KEY) !== "0";
    if (autoPlayEnabled && text.trim()) {
      void play();
    }

    return () => {
      stopAudio();
    };
  }, [play, stopAudio, text]);

  if (!text.trim()) {
    return null;
  }

  return (
    <button className="btn-secondary" disabled={loading} onClick={() => void play()} type="button">
      {loading ? <LoaderCircle className="spin" size={16} /> : playing ? <RotateCcw size={16} /> : <Volume2 size={16} />}
      {loading ? "生成结束语中..." : playing ? "重播结束语" : "播放结束语"}
    </button>
  );
}
