import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { StorageProvider } from "./types";

export class LocalAudioStorageProvider implements StorageProvider {
  constructor(private readonly publicDir = join(process.cwd(), "public")) {}

  async putObject(input: { key: string; body: ArrayBuffer; contentType: string }) {
    const normalizedKey = input.key.replace(/^\/+/, "");
    const target = join(this.publicDir, normalizedKey);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, Buffer.from(input.body));
    return {
      key: normalizedKey,
      url: `/${normalizedKey}`
    };
  }
}
