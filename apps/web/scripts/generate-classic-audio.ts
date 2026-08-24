import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type { Classic, PronunciationOverride, Sentence } from "@jingdian/types";
import { OpenAITTSProvider } from "../services/speech/openai-provider";
import { LocalAudioStorageProvider } from "../services/storage/local-storage-provider";

const execFileAsync = promisify(execFile);
const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "../../..");
const dataRoot = join(repoRoot, "data/classics");
const publicRoot = join(repoRoot, "apps/web/public");

interface CliOptions {
  classicId: string | "all";
  dryRun: boolean;
  force: boolean;
  provider: "local" | "openai";
}

function parseOptions(): CliOptions {
  const rawArgs = process.argv.slice(2);
  const args = new Set(rawArgs);
  const classicArg = rawArgs.find((arg) => arg.startsWith("--classic="));
  return {
    classicId: classicArg?.split("=")[1] ?? "all",
    dryRun: args.has("--dry-run"),
    force: args.has("--force"),
    provider: args.has("--openai") ? "openai" : "local"
  };
}

function applyPronunciationOverrides(text: string, overrides: PronunciationOverride[]) {
  return overrides.reduce((current, item) => current.replaceAll(item.source_text, item.tts_text), text);
}

async function synthesizeWithMacVoice(text: string, aiffPath: string, rate: number) {
  const voices = ["Tingting", "Shelley (中文（中国大陆）)", "Flo (中文（中国大陆）)", "Meijia"];
  const textPath = `${aiffPath}.txt`;
  await writeFile(textPath, text);
  let lastError: unknown;
  for (const voice of voices) {
    try {
      await execFileAsync("/usr/bin/say", ["-v", voice, "-r", String(rate), "-o", aiffPath, "-f", textPath], {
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

async function readJson<T>(path: string) {
  return JSON.parse(await readFile(path, "utf8")) as T;
}

async function getClassicIds(option: string | "all") {
  if (option !== "all") return [option];
  const ids = await readdir(dataRoot);
  const activeIds: string[] = [];
  for (const id of ids) {
    try {
      const classic = await readJson<Classic>(join(dataRoot, id, "classic.json"));
      if (classic.status === "active") activeIds.push(id);
    } catch {
      // Ignore non-classic folders.
    }
  }
  return activeIds.sort((a, b) => {
    const order = ["liaofan", "xinjing", "daodejing", "jingangjing"];
    return order.indexOf(a) - order.indexOf(b);
  });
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
  const storage = new LocalAudioStorageProvider(publicRoot);
  const extension = options.provider === "openai" ? "mp3" : "m4a";
  const classicIds = await getClassicIds(options.classicId);

  for (const classicId of classicIds) {
    const classicFolder = join(dataRoot, classicId);
    const overrides = await readJson<PronunciationOverride[]>(join(classicFolder, "pronunciation-overrides.json"));
    const updatedSentences = await readJson<Sentence[]>(join(classicFolder, "sentences.json"));
    await mkdir(join(publicRoot, "audio/generated", classicId), { recursive: true });

    for (const sentence of updatedSentences) {
      for (const speed of [1] as const) {
        const key = `audio/generated/${classicId}/${sentence.id}.${extension}`;
        const targetPath = join(publicRoot, key);

        if (!options.force && (await objectExists(targetPath))) {
          sentence.audio_url = `/${key}`;
          console.log(`skip existing ${key}`);
          continue;
        }

        const ttsText = applyPronunciationOverrides(sentence.text, overrides);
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
      await writeFile(join(classicFolder, "sentences.json"), `${JSON.stringify(updatedSentences, null, 2)}\n`);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
