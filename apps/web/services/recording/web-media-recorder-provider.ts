import type { RecordingProvider, RecordingResult, RecordingSession } from "./types";

export class WebMediaRecorderProvider implements RecordingProvider {
  isSupported() {
    return typeof window !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia)
      && typeof MediaRecorder !== "undefined";
  }

  async start(): Promise<RecordingSession> {
    if (!this.isSupported()) throw new Error("recording_not_supported");

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const tracks = stream.getAudioTracks();
    const release = () => stream.getTracks().forEach((track) => track.stop());
    // Start muted. A single recording joins only the reader's turns.
    tracks.forEach((track) => { track.enabled = false; });
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream);
    } catch (error) {
      release();
      throw error;
    }
    const chunks: BlobPart[] = [];
    const startedAt = Date.now();
    const id = `recording-${startedAt}`;
    let since: number | null = null;
    let elapsed = 0;
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };

    function setCapturing(enabled: boolean) {
      if (enabled === (since !== null)) return;
      tracks.forEach((track) => { track.enabled = enabled; });
      if (enabled) {
        if (recorder.state === "inactive") recorder.start();
        else recorder.resume();
        since = performance.now();
      } else {
        elapsed += performance.now() - since!;
        since = null;
        if (recorder.state === "recording") recorder.pause();
      }
    }
    return {
      id, startedAt, setCapturing,
      elapsedMs: () => elapsed + (since === null ? 0 : performance.now() - since),
      discard: release,
      stop: () =>
        new Promise<RecordingResult>((resolve, reject) => {
          setCapturing(false);
          const finish = () => {
            release();
            const mimeType = recorder.mimeType || "audio/webm";
            const blob = new Blob(chunks, { type: mimeType });
            if (!elapsed || !blob.size) {
              reject(new Error("empty_recording"));
              return;
            }
            resolve({
              id, blob, mimeType,
              durationSeconds: Math.max(1, Math.round(elapsed / 1000)),
              localUrl: URL.createObjectURL(blob),
              sizeBytes: blob.size
            });
          };
          recorder.onstop = finish;
          recorder.onerror = () => { release(); reject(new Error("recording_error")); };
          if (recorder.state === "inactive") finish();
          else recorder.stop();
        })
    };
  }
}
