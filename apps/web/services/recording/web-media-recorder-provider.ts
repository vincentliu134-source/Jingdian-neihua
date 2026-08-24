import type { RecordingProvider, RecordingResult, RecordingSession } from "./types";

export class WebMediaRecorderProvider implements RecordingProvider {
  isSupported() {
    return (
      typeof window !== "undefined" &&
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== "undefined"
    );
  }

  async start(): Promise<RecordingSession> {
    if (!this.isSupported()) {
      throw new Error("recording_not_supported");
    }

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream);
    const chunks: BlobPart[] = [];
    const startedAt = Date.now();
    const id = `recording-${startedAt}`;

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.start();

    const stopTracks = () => {
      stream.getTracks().forEach((track) => track.stop());
    };

    return {
      id,
      startedAt,
      discard: stopTracks,
      stop: () =>
        new Promise<RecordingResult>((resolve) => {
          const finish = () => {
            stopTracks();
            const mimeType = recorder.mimeType || "audio/webm";
            const blob = new Blob(chunks, { type: mimeType });
            resolve({
              id,
              blob,
              durationSeconds: Math.max(1, Math.round((Date.now() - startedAt) / 1000)),
              mimeType,
              localUrl: URL.createObjectURL(blob),
              sizeBytes: blob.size
            });
          };
          recorder.onstop = finish;
          if (recorder.state === "inactive") {
            finish();
          } else {
            recorder.stop();
          }
        })
    };
  }
}
