import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "esbuild";
import postcss from "postcss";
import tailwind from "tailwindcss";
import autoprefixer from "autoprefixer";

const output = resolve("../../发布包/经典内化/直播演练");
const bundle = await build({
  stdin: {
    contents: `import { createRoot } from "react-dom/client";
      import HomePage from "./app/page";
      createRoot(document.getElementById("root")).render(<HomePage />);`,
    resolveDir: process.cwd(),
    loader: "tsx"
  },
  bundle: true,
  write: false,
  metafile: true,
  jsx: "automatic",
  minify: true,
  target: "es2022",
  charset: "utf8",
  define: {
    "process.env.NODE_ENV": '"production"',
    "process.env.NEXT_PUBLIC_REHEARSAL": JSON.stringify("true"),
    "process.env.NEXT_PUBLIC_BASE_PATH": '""'
  },
  plugins: [{
    name: "poems-only",
    setup(builder) {
      builder.onResolve({ filter: /^\.\/classic-library$/ }, () => ({ path: resolve("scripts/rehearsal-library.ts") }));
    }
  }]
});
const inputs = Object.keys(bundle.metafile.inputs);
if (inputs.some((entry) => entry.includes("data/classics/")) || !inputs.includes("scripts/rehearsal-library.ts")) {
  throw new Error("Unexpected rehearsal library");
}

const css = await postcss([tailwind("./tailwind.config.ts"), autoprefixer()])
  .process(await readFile("app/globals.css", "utf8"), { from: "app/globals.css" });
const licenses = await Promise.all(["react/LICENSE", "react-dom/LICENSE", "clsx/license", "lucide-react/LICENSE", "tailwindcss/LICENSE"]
  .map(async (file) => file + "\n" + await readFile(resolve("node_modules", file), "utf8")));
const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>经典内化 · 唐诗试读</title>
<style>${css.css}</style></head>
<body><div id="root"></div>
<script>${bundle.outputFiles[0].text.replaceAll("</script", "<\\/script")}</script>
<!--\n${licenses.join("\n")}\n-->
</body></html>`;
await mkdir(output, { recursive: true });
await writeFile(resolve(output, "经典内化-唐诗试读.html"), html);
console.log("已生成唐诗试读页", output);
