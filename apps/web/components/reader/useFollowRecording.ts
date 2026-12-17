import { useEffect, useRef, useState } from "react";
import type { RecordingResult, RecordingSession } from "../../services/recording/types";
import { WebMediaRecorderProvider } from "../../services/recording/web-media-recorder-provider";

const provider = new WebMediaRecorderProvider();

export function useFollowRecording() {
  const session = useRef<RecordingSession | null>(null);
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [draft, setDraft] = useState<RecordingResult | null>(null);
  const [message, setMessage] = useState("");
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      session.current?.discard();
    };
  }, []);

  useEffect(() => () => {
    if (draft) URL.revokeObjectURL(draft.localUrl);
  }, [draft]);

  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      setSeconds(Math.floor((session.current?.elapsedMs() ?? 0) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [active]);

  async function start() {
    if (busy || session.current || draft) return false;
    setMessage("");
    if (!provider.isSupported()) {
      setMessage("请使用支持录音的浏览器，在安全连接下打开。");
      return false;
    }
    setBusy(true);
    try {
      const result = await provider.start();
      if (!mounted.current || document.hidden) {
        result.discard();
        return false;
      }
      session.current = result;
      setSeconds(0);
      setActive(true);
      return true;
    } catch {
      setMessage("无法开启录音，请确认麦克风权限。");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function setTurn(enabled: boolean) {
    try {
      session.current?.setCapturing(enabled && !document.hidden);
    } catch {
      session.current?.discard();
      session.current = null;
      setActive(false);
      setMessage("录音已中断，请检查麦克风后重试。");
    }
  }

  async function finish() {
    const current = session.current;
    if (!current) return;
    session.current = null;
    setActive(false);
    if (!current.elapsedMs()) {
      current.discard();
      setMessage("还没有录到跟读声音。");
      return;
    }
    setBusy(true);
    try {
      const result = await current.stop();
      if (mounted.current) setDraft(result);
      else URL.revokeObjectURL(result.localUrl);
    } catch {
      current.discard();
      setMessage("未能生成录音，请重新跟读。");
    } finally {
      setBusy(false);
    }
  }

  return {
    active, busy, seconds, draft, message, start, setTurn, finish, setMessage,
    pending: active || busy || !!draft,
    clear: () => { setDraft(null); setMessage(""); }
  };
}
