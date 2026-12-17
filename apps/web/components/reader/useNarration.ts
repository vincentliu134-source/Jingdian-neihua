import type { Sentence, UserPreferences } from "@jingdian/types";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { selectPreferredChineseVoice } from "../../lib/speech-voice";

type Scope = "page" | "continuous" | "follow";
type Phase = "idle" | "demo" | "turn" | "paused";
type Cursor = { page: number; index: number };
interface NarrationOptions {
  pages: { sentences: Sentence[] }[];
  preferences: UserPreferences;
  onPosition: (page: number, index: number) => void;
  onComplete: () => void;
  onTurn: (enabled: boolean) => void;
}

function publicAssetUrl(url: string | null | undefined) {
  if (!url) return null;
  if (/^(https?:|data:|blob:)/.test(url)) return url;
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const normalized = url.startsWith("/") ? url : `/${url}`;
  if (!basePath || normalized.startsWith(`${basePath}/`)) return normalized;
  return `${basePath}${normalized}`;
}

function sentenceAudioUrl(sentence: Sentence, preferences: UserPreferences) {
  const genderAudioUrl = preferences.voice_gender === "female" ? (sentence.audio_female_url ?? sentence.audio_url) : sentence.audio_male_url;
  return publicAssetUrl(genderAudioUrl);
}

// Measure only audible playback. File loading, speech synthesis startup and
// retries must not make the user's turn longer.
function playSentence(sentence: Sentence, prefs: UserPreferences, signal: AbortSignal) {
  return new Promise<number>((resolve, reject) => {
    let audio: HTMLAudioElement | null = null;
    let utterance: SpeechSynthesisUtterance | null = null;
    let retryTimer: number | undefined;
    let started = performance.now();
    const cleanup = () => {
      signal.removeEventListener("abort", cancel);
      window.clearTimeout(retryTimer);
      if (audio) {
        audio.onended = audio.onerror = audio.onplaying = null;
        audio.pause();
        audio = null;
      }
      if (utterance) {
        utterance.onstart = utterance.onend = utterance.onerror = null;
        utterance = null;
      }
    };
    function cancel() {
      const speaking = !!utterance;
      cleanup();
      if (speaking) window.speechSynthesis?.cancel();
      reject(new Error("cancelled"));
    }
    signal.addEventListener("abort", cancel, { once: true });
    const start = () => { started = performance.now(); };
    const finish = () => {
      const duration = performance.now() - started;
      cleanup();
      resolve(duration);
    };
    function synthesize(attempt = 0) {
      if (signal.aborted) return;
      const engine = window.speechSynthesis;
      if (!engine || !window.SpeechSynthesisUtterance || attempt > 2) {
        cleanup();
        reject(new Error("speech_unavailable"));
        return;
      }
      const voice = new SpeechSynthesisUtterance(sentence.text);
      utterance = voice;
      voice.lang = "zh-CN";
      voice.rate = prefs.playback_speed;
      if (!attempt) voice.voice = selectPreferredChineseVoice(engine.getVoices(), prefs.voice_gender);
      voice.onstart = start;
      voice.onend = finish;
      voice.onerror = () => {
        voice.onend = voice.onerror = null;
        retryTimer = window.setTimeout(() => synthesize(attempt + 1), 300);
      };
      start();
      engine.resume();
      engine.speak(voice);
    }
    const url = sentenceAudioUrl(sentence, prefs);
    if (!url) return synthesize();
    const player = new Audio(url);
    audio = player;
    const fallback = () => {
      if (audio !== player) return;
      player.onended = player.onerror = player.onplaying = null;
      player.pause();
      audio = null;
      synthesize();
    };
    player.defaultPlaybackRate = player.playbackRate = prefs.playback_speed;
    player.preservesPitch = true;
    player.onplaying = start;
    player.onended = finish;
    player.onerror = fallback;
    void player.play().catch(fallback);
  });
}

export function useNarration(options: NarrationOptions) {
  const latest = useRef(options);
  useLayoutEffect(() => { latest.current = options; });
  const controller = useRef<AbortController | null>(null);
  const gapTimer = useRef<number | undefined>(undefined);
  const deadline = useRef(0);
  const remaining = useRef(0);
  const [phase, setPhase] = useState<Phase>("idle");
  const [scope, setScope] = useState<Scope | null>(null);
  const [sentenceId, setSentenceId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const cancel = useCallback(() => {
    window.clearTimeout(gapTimer.current);
    controller.current?.abort();
    controller.current = null;
    latest.current.onTurn(false);
  }, []);

  const stop = useCallback((keepSentence = false) => {
    cancel();
    remaining.current = 0;
    setPhase("idle");
    setScope(null);
    setMessage("");
    if (!keepSentence) setSentenceId(null);
  }, [cancel]);

  function pause() {
    remaining.current = phase === "turn" ? Math.max(1, deadline.current - performance.now()) : 0;
    cancel();
    setPhase("paused");
  }

  useEffect(() => () => {
    window.clearTimeout(gapTimer.current);
    controller.current?.abort();
  }, []);

  useEffect(() => {
    function handleVisibility() {
      if (document.hidden && scope === "follow") stop(true);
    }
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [scope, stop]);

  function next(cursor: Cursor, kind: Scope) {
    const { pages, onComplete } = latest.current;
    if (cursor.index + 1 < pages[cursor.page]!.sentences.length) {
      play(kind, { ...cursor, index: cursor.index + 1 });
    } else if (kind === "page") {
      stop();
    } else if (cursor.page + 1 < pages.length) {
      play(kind, { page: cursor.page + 1, index: 0 });
    } else {
      stop();
      onComplete();
    }
  }

  function readerTurn(cursor: Cursor, delay?: number) {
    setPhase("turn");
    latest.current.onTurn(true);
    if (delay === undefined) return;
    deadline.current = performance.now() + delay;
    gapTimer.current = window.setTimeout(() => next(cursor, "follow"), delay);
  }

  function resume(cursor: Cursor) {
    if (!remaining.current) return play("follow", cursor);
    readerTurn(cursor, remaining.current);
    remaining.current = 0;
  }

  async function play(kind: Scope, cursor: Cursor) {
    stop();
    const { page, index } = cursor;
    const { pages, onPosition, preferences } = latest.current;
    const sentence = pages[page]?.sentences[index];
    if (!sentence) return;
    const run = new AbortController();
    controller.current = run;
    setScope(kind);
    setPhase("demo");
    setSentenceId(sentence.id);
    onPosition(page, index);
    let duration: number;
    try {
      duration = await playSentence(sentence, preferences, run.signal);
    } catch {
      if (run.signal.aborted) return;
      stop(true);
      setMessage("这句播放失败，请检查设备中文语音后重试。");
      return;
    }
    if (run.signal.aborted) return;
    if (kind !== "follow") return next(cursor, kind);
    const { follow_mode, follow_gap } = latest.current.preferences;
    readerTurn(cursor, follow_mode === "auto" ? duration * (follow_gap ?? 1.5) : undefined);
  }

  return { phase, scope, sentenceId, message, play, pause, resume, stop, next };
}
