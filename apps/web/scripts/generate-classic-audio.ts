import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Sentence } from "@jingdian/types";
import overrides from "../../../data/classics/liaofan/pronunciation-overrides.json";
import sentences from "../../../data/classics/liaofan/sentences.json";
import { OpenAITTSProvider } from "../services/speech/openai-provider";
import { LocalAudioStorageProvider } from "../services/storage/local-storage-provider";

interface CliOptions {
  dryRun: boolean;
  force: boolean;
}

function parseOptions(): CliOptions {
  const args = new Set(process.argv.slice(2));
  return {
    dryRun: args.has("--dry-run"),
    force: args.has("--force")
  };
}

function applyPronunciationOverrides(text: string) {
  return overrides.reduce((current, item) => current.replaceAll(item.source_text, item.tts_text), text);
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
  const tts = new OpenAITTSProvider();
  const storage = new LocalAudioStorageProvider(join(process.cwd(), "public"));
  const updatedSentences = [...(sentences as Sentence[])];

  for (const sentence of updatedSentences) {
    for (const speed of [1, 0.8] as const) {
      const suffix = speed === 1 ? "standard" : "slow";
      const key = `audio/generated/liaofan/${sentence.id}-${suffix}.mp3`;
      const targetPath = join(process.cwd(), "public", key);
      const field = speed === 1 ? "audio_url" : "audio_slow_url";

      if (!options.force && (await objectExists(targetPath))) {
        sentence[field] = `/${key}`;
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
      sentence[field] = stored.url;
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
