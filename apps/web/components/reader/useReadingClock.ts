import { useEffect, useLayoutEffect, useRef, useState } from "react";

// Use elapsed foreground time, not a daily total or the number of interval
// callbacks. Taps, playback updates and changes to the page must not reset it.
export function useReadingClock(
  initialSeconds: number,
  goalSeconds: number | null,
  onTick: (seconds: number) => void,
  onGoal: () => void
) {
  const [offset] = useState(initialSeconds);
  const [seconds, setSeconds] = useState(initialSeconds);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const waiting = useRef(false);
  const callbacks = useRef({ onTick, onGoal });
  useLayoutEffect(() => {
    callbacks.current = { onTick, onGoal };
  });

  useEffect(() => {
    let elapsedMs = offset * 1000;
    let reportedSeconds = offset;
    let lastTime = performance.now();
    let visible = document.visibilityState === "visible";
    let notified = goalSeconds !== null && offset >= goalSeconds;

    const tick = () => {
      const now = performance.now();
      if (visible && !waiting.current) elapsedMs += now - lastTime;
      lastTime = now;
      const total = Math.floor(elapsedMs / 1000);
      if (total > reportedSeconds) {
        callbacks.current.onTick(total - reportedSeconds);
        setSeconds(total);
        reportedSeconds = total;
      }
      if (!notified && goalSeconds !== null && total >= goalSeconds && document.visibilityState === "visible") {
        notified = true;
        waiting.current = true;
        setNoticeOpen(true);
        callbacks.current.onGoal();
      }
    };
    const handleVisibilityChange = () => {
      tick();
      visible = document.visibilityState === "visible";
    };
    const interval = window.setInterval(tick, 250);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [goalSeconds, offset]);

  function dismiss() {
    waiting.current = false;
    setNoticeOpen(false);
  }

  return { seconds, noticeOpen, dismiss };
}

// Mobile browsers may require the audio context to start during a tap.
export function useReminderChime(inReader: boolean) {
  const context = useRef<AudioContext | null>(null);
  const close = () => {
    void context.current?.close().catch(() => {});
    context.current = null;
  };
  useEffect(() => {
    if (inReader) return close;
  }, [inReader]);

  function prepare() {
    if (!window.AudioContext) return;
    try {
      context.current ??= new AudioContext();
      void context.current.resume().catch(() => {});
    } catch {
      // The visible reminder works even if sound is blocked.
    }
  }

  function ring() {
    const audio = context.current;
    if (!audio || audio.state !== "running") return;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    const start = audio.currentTime;
    tone.frequency.value = 740;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(0.12, start + 0.025);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.7);
    tone.connect(volume).connect(audio.destination);
    tone.start(start);
    tone.stop(start + 0.72);
  }

  return { prepare, ring };
}
