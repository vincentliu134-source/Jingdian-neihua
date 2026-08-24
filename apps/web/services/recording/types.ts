export interface RecordingResult {
  id: string;
  blob: Blob;
  durationSeconds: number;
  mimeType: string;
  localUrl: string;
  storageUrl?: string;
  sizeBytes: number;
}

export interface RecordingSession {
  id: string;
  startedAt: number;
  stop: () => Promise<RecordingResult>;
  discard: () => void;
}

export interface RecordingProvider {
  isSupported: () => boolean;
  start: () => Promise<RecordingSession>;
}
