import type { ReadingComparison, TranscriptResult } from "@jingdian/types";

export interface AudioInput {
  blob?: Blob;
  buffer?: ArrayBuffer;
  mimeType?: string;
  filename?: string;
}

export interface AudioResult {
  audioBuffer: ArrayBuffer;
  mimeType: string;
  durationMs?: number;
}

export interface TTSProvider {
  synthesize(input: { text: string; style?: string; speed?: number }): Promise<AudioResult>;
}

export interface STTProvider {
  transcribe(file: AudioInput): Promise<TranscriptResult>;
}

export interface ReadingTranscriptionResult extends ReadingComparison {
  transcript: string;
}
