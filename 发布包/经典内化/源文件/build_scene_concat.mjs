import fs from "node:fs/promises";
import path from "node:path";

const frameDir = "scene-frames";
const out = path.resolve("发布包/经典内化/视频工程/frames_concat_aligned.txt");

const durations = [
  5.812,
  11.213,
  16.112,
  15.013,
  22.1,
  5.587,
  15.925,
  18.95
];

const lines = [];
for (let i = 0; i < durations.length; i += 1) {
  const frame = path.join(frameDir, `scene-${String(i).padStart(2, "0")}.png`);
  lines.push(`file '${frame.replaceAll("'", "'\\''")}'`);
  lines.push(`duration ${durations[i].toFixed(3)}`);
}
const last = path.join(frameDir, "scene-07.png");
lines.push(`file '${last.replaceAll("'", "'\\''")}'`);

await fs.writeFile(out, `${lines.join("\n")}\n`);
console.log(out);
