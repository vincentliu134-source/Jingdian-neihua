import type { AudioInput, AudioResult, STTProvider, TTSProvider } from "./types";

export class OpenAITTSProvider implements TTSProvider {
  constructor(
    private readonly apiKey = process.env.OPENAI_API_KEY,
    private readonly model = process.env.OPENAI_TTS_MODEL ?? "gpt-4o-mini-tts"
  ) {}

  async synthesize(input: { text: string; gender?: "male" | "female"; style?: string; speed?: number }): Promise<AudioResult> {
    if (!this.apiKey) {
      throw new Error("OPENAI_API_KEY is required for audio generation.");
    }

    const response = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: this.model,
        voice: "alloy",
        input: input.text,
        speed: input.speed ?? 1,
        response_format: "mp3",
        instructions:
          input.style ??
          (input.gender === "female"
            ? "普通话，女性声音，温和自然，字音清晰，略慢，不表演，停顿自然，适合经典朗读。"
            : "普通话，男性声音，沉稳自然，字音清晰，略慢，不表演，停顿自然，适合经典朗读。")
      })
    });

    if (!response.ok) {
      throw new Error(`OpenAI TTS failed: ${response.status} ${await response.text()}`);
    }

    return {
      audioBuffer: await response.arrayBuffer(),
      mimeType: "audio/mpeg"
    };
  }
}

export class OpenAISTTProvider implements STTProvider {
  constructor(
    private readonly apiKey = process.env.OPENAI_API_KEY,
    private readonly model = process.env.OPENAI_STT_MODEL ?? "gpt-4o-mini-transcribe"
  ) {}

  async transcribe(file: AudioInput) {
    if (!this.apiKey) {
      throw new Error("OPENAI_API_KEY is required for transcription.");
    }
    if (!file.blob) {
      throw new Error("A Blob audio input is required for browser transcription.");
    }

    const form = new FormData();
    form.append("model", this.model);
    form.append("file", file.blob, file.filename ?? "reading.webm");

    const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}` },
      body: form
    });

    if (!response.ok) {
      throw new Error(`OpenAI STT failed: ${response.status} ${await response.text()}`);
    }

    const json = (await response.json()) as { text: string; duration?: number };
    return { text: json.text, duration_seconds: json.duration };
  }
}
