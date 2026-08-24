import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { Sentence } from "@jingdian/types";
import overrides from "../../../data/classics/liaofan/pronunciation-overrides.json";
import sentences from "../../../data/classics/liaofan/sentences.json";
import { OpenAITTSProvider } from "../services/speech/openai-provider";
import { LocalAudioStorageProvider } from "../services/storage/local-storage-provider";

const execFileAsync = promisify(execFile);

interface CliOptions {
  dryRun: boolean;
  force: boolean;
  provider: "local" | "openai";
}

function parseOptions(): CliOptions {
  const args = new Set(process.argv.slice(2));
  return {
    dryRun: args.has("--dry-run"),
    force: args.has("--force"),
    provider: args.has("--openai") ? "openai" : "local"
  };
}

function applyPronunciationOverrides(text: string) {
  return overrides.reduce((current, item) => current.replaceAll(item.source_text, item.tts_text), text);
}

async function synthesizeWithMacVoice(text: string, aiffPath: string, rate: number) {
  const voices = ["Tingting", "Shelley (中文（中国大陆）)", "Flo (中文（中国大陆）)", "Meijia"];
  let lastError: unknown;
  for (const voice of voices) {
    try {
      await execFileAsync("/usr/bin/say", ["-v", voice, "-r", String(rate), "-o", aiffPath, text], {
        timeout: 120000
      });
      return;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

async function objectExists(path: string) {
  try {
    await readFile(path);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const options = parseOptions();
  const tts =
    options.provider === "openai"
      ? new OpenAITTSProvider()
      : {
          async synthesize(input: { text: string; speed?: number }) {
            const tempDir = await mkdtemp(join(tmpdir(), "jingdian-audio-"));
            const aiffPath = join(tempDir, "speech.aiff");
            const m4aPath = join(tempDir, "speech.m4a");
            const rate = Math.round(150 * Math.max(0.8, Math.min(1.2, input.speed ?? 1)));
            try {
              await synthesizeWithMacVoice(input.text, aiffPath, rate);
              await execFileAsync("/usr/bin/afconvert", ["-f", "m4af", "-d", "aac", aiffPath, m4aPath], {
                timeout: 30000
              });
              return {
                audioBuffer: await readFile(m4aPath),
                mimeType: "audio/mp4"
              };
            } finally {
              await rm(tempDir, { force: true, recursive: true }).catch(() => undefined);
            }
          }
        };
  const storage = new LocalAudioStorageProvider(join(process.cwd(), "public"));
  const updatedSentences = [...(sentences as Sentence[])];
  const extension = options.provider === "openai" ? "mp3" : "m4a";

  for (const sentence of updatedSentences) {
    for (const speed of [1] as const) {
      const key = `audio/generated/liaofan/${sentence.id}.${extension}`;
      const targetPath = join(process.cwd(), "public", key);

      if (!options.force && (await objectExists(targetPath))) {
        sentence.audio_url = `/${key}`;
        console.log(`skip existing ${key}`);
        continue;
      }

      const ttsText = applyPronunciationOverrides(sentence.text);
      if (options.dryRun) {
        console.log(`[dry-run] ${sentence.id} ${speed}x -> ${key}: ${ttsText}`);
        continue;
      }

      const audio = await tts.synthesize({ text: ttsText, speed });
      const stored = await storage.putObject({ key, body: audio.audioBuffer, contentType: audio.mimeType });
      sentence.audio_url = stored.url;
      console.log(`generated ${stored.url}`);
    }
  }

  if (!options.dryRun) {
    await writeFile(
      join(process.cwd(), "../../data/classics/liaofan/sentences.json"),
      `${JSON.stringify(updatedSentences, null, 2)}\n`
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
