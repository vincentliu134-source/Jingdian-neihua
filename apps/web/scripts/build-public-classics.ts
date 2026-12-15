import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Chapter, Classic, ClassicToken, PronunciationOverride, Section, Sentence } from "@jingdian/types";
import { XMLParser } from "fast-xml-parser";
import { Converter } from "opencc-js";
import { pinyin } from "pinyin-pro";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "../../..");
const dataRoot = join(repoRoot, "data/classics");
const toSimplified = Converter({ from: "tw", to: "cn" });

const sources = {
  xinjing: "https://raw.githubusercontent.com/cbeta-org/xml-p5/master/T/T08/T08n0251.xml",
  jingangjing: "https://raw.githubusercontent.com/cbeta-org/xml-p5/master/T/T08/T08n0235.xml",
  daodejing:
    "https://zh.wikisource.org/w/api.php?action=query&prop=revisions&titles=%E9%81%93%E5%BE%B7%E7%B6%93_%28%E7%8E%8B%E5%BC%BC%E6%9C%AC%29&rvprop=content&format=json"
} as const;

const phrasePinyinOverrides = [
  ["般若", ["bō", "rě"], "佛教音译，诵读时读 bō rě。"],
  ["波罗蜜多", ["bō", "luó", "mì", "duō"], "佛教音译。"],
  ["菩萨", ["pú", "sà"], "佛教常用读音。"],
  ["菩提", ["pú", "tí"], "佛教常用读音。"],
  ["菩提萨埵", ["pú", "tí", "sà", "duǒ"], "佛教音译。"],
  ["阿耨多罗三藐三菩提", ["ā", "nòu", "duō", "luó", "sān", "miǎo", "sān", "pú", "tí"], "佛教音译。"],
  ["须菩提", ["xū", "pú", "tí"], "佛弟子名。"],
  ["舍利子", ["shè", "lì", "zǐ"], "佛弟子名。"],
  ["摩诃", ["mó", "hē"], "佛教音译。"],
  ["僧伽", ["sēng", "qié"], "佛教音译。"],
  ["祇树", ["qí", "shù"], "佛教地名。"],
  ["给孤独", ["jǐ", "gū", "dú"], "佛教人名。"],
  ["莎婆诃", ["suō", "pó", "hē"], "咒语音译。"],
  ["筏喻", ["fá", "yù"], "佛典语境读音。"],
  ["数取趣", ["shuò", "qǔ", "qù"], "佛典术语。"],
  ["乐阿兰那行", ["yào", "ā", "lán", "nà", "xíng"], "佛典语境读音。"],
  ["阿兰那", ["ā", "lán", "nà"], "佛教音译。"]
] as const;

const punctuation = new Set(Array.from("，。；：！？、,.!?;:“”‘’「」『』（）()《》〈〉—…"));
const sentenceEnd = new Set(Array.from("。！？；"));
const closingPunctuation = new Set(Array.from("”’」』）)》〉"));

type RawSection = Pick<Section, "section_no" | "original_text" | "difficulty">;

interface ClassicBuildInput {
  classic: Classic;
  chapters: Chapter[];
  sectionsByChapter: Record<string, RawSection[]>;
  overrides?: PronunciationOverride[];
}

async function fetchText(url: string) {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": "Codex classic data builder" },
        signal: controller.signal
      });
      if (!response.ok) throw new Error(`Failed to fetch ${url}: ${response.status}`);
      return await response.text();
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1200));
    } finally {
      clearTimeout(timeout);
    }
  }
  throw lastError;
}

function compactText(value: string) {
  return value.replace(/\s+/g, "").replace(/　+/g, "");
}

function normalizeText(value: string) {
  return compactText(toSimplified(value))
    .replaceAll("「", "“").replaceAll("」", "”")
    .replaceAll("『", "‘").replaceAll("』", "’")
    .replaceAll("鉢", "钵")
    .replaceAll("蘊", "蕴")
    .replaceAll("呪", "咒")
    .replaceAll("罣", "挂");
}

function asArray<T>(value: T | T[] | undefined): T[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function extractTextNode(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (!value || typeof value !== "object") return "";
  const record = value as Record<string, unknown>;
  return String(record["#text"] ?? "");
}

function getCbetaJingParagraphs(xml: string) {
  const parser = new XMLParser({
    attributeNamePrefix: "@_",
    ignoreAttributes: false,
    textNodeName: "#text"
  });
  const parsed = parser.parse(xml) as {
    TEI: { text: { body: { "cb:div": Array<Record<string, unknown>> | Record<string, unknown> } } };
  };
  const divs = asArray(parsed.TEI.text.body["cb:div"]);
  const jing = divs.find((div) => div["@_type"] === "jing");
  if (!jing) throw new Error("CBETA XML has no jing div.");
  return asArray(jing.p)
    .map((item) => {
      const paragraph = normalizeText(extractTextNode(item));
      // A quotation can span several source paragraphs, each with a new
      // opening mark. Here every paragraph is read as a separate passage.
      const openings = paragraph.split("“").length - 1;
      const closings = paragraph.split("”").length - 1;
      return openings === closings + 1 ? paragraph + "”" : paragraph;
    })
    .filter(Boolean);
}

function stripWikiMarkup(value: string) {
  return value
    .replace(/-\{[^{}]*zh-hans:([^;{}]+);[^{}]*\}-/g, "$1")
    .replace(/-\{([^{}]+)\}-/g, "$1")
    .replace(/\{\{[^{}]*\}\}/g, "")
    .replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, "$1")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/'''?/g, "")
    .trim();
}

function extractDaodejingChapters(wikitext: string) {
  const matches = Array.from(wikitext.matchAll(/^==([^=]+章)==\s*$/gm));
  return matches.map((match, index) => {
    const title = normalizeText(match[1] ?? "");
    const start = (match.index ?? 0) + match[0].length;
    const nextChapterStart = matches[index + 1]?.index ?? wikitext.length;
    const chapterBlock = wikitext.slice(start, nextChapterStart);
    const nextTopLevelHeading = chapterBlock.search(/^=[^=].*=+\s*$/m);
    const end = nextTopLevelHeading >= 0 ? start + nextTopLevelHeading : nextChapterStart;
    const body = wikitext
      .slice(start, end)
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith(":") && !line.startsWith("=") && !line.startsWith("{{") && !line.startsWith("|"))
      .map(stripWikiMarkup)
      .filter(Boolean)
      .join("");

    return {
      title,
      text: normalizeText(body)
    };
  });
}

function splitSentences(text: string) {
  const pieces: string[] = [];
  let current = "";
  const chars = Array.from(text);
  for (let index = 0; index < chars.length; index += 1) {
    const char = chars[index]!;
    current += char;
    if (!sentenceEnd.has(char)) continue;
    while (chars[index + 1] && closingPunctuation.has(chars[index + 1]!)) {
      index += 1;
      current += chars[index]!;
    }
    pieces.push(current);
    current = "";
  }
  if (current) pieces.push(current);
  return pieces.filter(Boolean);
}

function startsWithPhrase(text: string, index: number) {
  return phrasePinyinOverrides.find(([phrase]) => text.startsWith(phrase, index));
}

function getCharPinyin(char: string, contextualPinyin?: string) {
  if (punctuation.has(char)) return undefined;
  if (contextualPinyin && contextualPinyin !== char && !punctuation.has(contextualPinyin)) return contextualPinyin;
  const result = pinyin(char, { toneType: "symbol", type: "array" })[0];
  if (!result || result === char || punctuation.has(result)) return undefined;
  return result;
}

function createTokens(text: string, sentenceId: string): ClassicToken[] {
  const tokens: ClassicToken[] = [];
  const chars = Array.from(text);
  const contextualPinyins = pinyin(text, { toneType: "symbol", type: "array" });
  let tokenIndex = 1;
  let index = 0;

  while (index < chars.length) {
    const char = chars[index]!;
    if (punctuation.has(char)) {
      const previous = tokens[tokens.length - 1];
      if (previous) {
        previous.punctuation = `${previous.punctuation ?? ""}${char}`;
      } else {
        tokens.push({ id: `${sentenceId}-t-${tokenIndex}`, hanzi: char });
        tokenIndex += 1;
      }
      index += 1;
      continue;
    }

    const phraseOverride = startsWithPhrase(text, index);
    if (phraseOverride) {
      const [phrase, pinyins, note] = phraseOverride;
      Array.from(phrase).forEach((phraseChar, phraseIndex) => {
        tokens.push({
          id: `${sentenceId}-t-${tokenIndex}`,
          hanzi: phraseChar,
          pinyin: pinyins[phraseIndex],
          pronunciationNote:
            phraseIndex === 0
              ? {
                  title: phrase,
                  pinyin: pinyins.join(" "),
                  note
                }
              : undefined
        });
        tokenIndex += 1;
      });
      index += Array.from(phrase).length;
      continue;
    }

    tokens.push({
      id: `${sentenceId}-t-${tokenIndex}`,
      hanzi: char,
      pinyin: getCharPinyin(char, contextualPinyins[index])
    });
    tokenIndex += 1;
    index += 1;
  }

  return tokens;
}

function getTokenTextLength(text: string) {
  return Array.from(text).filter((char) => !punctuation.has(char)).length;
}

function buildClassicData(input: ClassicBuildInput) {
  const sections: Section[] = [];
  const sentences: Sentence[] = [];

  for (const chapter of input.chapters) {
    const rawSections = input.sectionsByChapter[chapter.id] ?? [];
    for (const rawSection of rawSections) {
      const sectionId = `${input.classic.id}-section-${rawSection.section_no}`;
      const originalText = normalizeText(rawSection.original_text);
      const wordCount = getTokenTextLength(originalText);
      sections.push({
        id: sectionId,
        chapter_id: chapter.id,
        section_no: rawSection.section_no,
        original_text: originalText,
        word_count: wordCount,
        estimated_seconds: Math.max(12, Math.round(wordCount * 0.75)),
        difficulty: rawSection.difficulty,
        unlock_order: rawSection.section_no
      });

      splitSentences(originalText).forEach((sentenceText, sentenceIndex) => {
        const sentenceId = `${input.classic.id}-sentence-${rawSection.section_no}-${sentenceIndex + 1}`;
        const tokens = createTokens(sentenceText, sentenceId);
        sentences.push({
          id: sentenceId,
          section_id: sectionId,
          sentence_no: sentenceIndex + 1,
          text: sentenceText,
          pinyin: tokens.map((token) => `${token.pinyin ?? token.hanzi}${token.punctuation ?? ""}`).join(" "),
          tokens,
          pinyin_verified: false,
          pronunciation_note: "自动生成拼音初稿，正式发布前需人工校订。",
          pronunciation_notes: [],
          audio_url: null,
          audio_slow_url: null,
          duration_ms: Math.max(2500, Math.round(getTokenTextLength(sentenceText) * 720))
        });
      });
    }
  }

  return {
    classic: input.classic,
    chapters: input.chapters,
    sections,
    sentences,
    insights: [],
    overrides: input.overrides ?? []
  };
}

async function writeClassicFolder(classicId: string, data: ReturnType<typeof buildClassicData>) {
  const folder = join(dataRoot, classicId);
  await mkdir(folder, { recursive: true });
  await writeJson(join(folder, "classic.json"), data.classic);
  await writeJson(join(folder, "chapters.json"), data.chapters);
  await writeJson(join(folder, "sections.json"), data.sections);
  await writeJson(join(folder, "sentences.json"), data.sentences);
  await writeJson(join(folder, "insights.json"), data.insights);
  await writeJson(join(folder, "pronunciation-overrides.json"), data.overrides);
}

async function writeJson(path: string, value: unknown) {
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`);
}

async function buildXinjing() {
  const paragraphs = getCbetaJingParagraphs(await fetchText(sources.xinjing));
  return buildClassicData({
    classic: {
      id: "xinjing",
      title: "心经",
      author: "玄奘译",
      dynasty: "唐",
      intro: "讲“空”。世间万事万物都在因缘变化之中，没有永恒固定的存在。看清这一点，就能减少执著、焦虑与恐惧，达到“心无挂碍”。",
      description: "玄奘译《般若波罗蜜多心经》正本文字，适合短时安静反复诵读。",
      cover_url: null,
      total_chapters: 1,
      reading_type: "CONTINUOUS",
      status: "active",
      sort_order: 2
    },
    chapters: [
      {
        id: "xinjing-chapter-1",
        classic_id: "xinjing",
        chapter_no: 1,
        title: "心经",
        subtitle: "般若波罗蜜多心经",
        description: "玄奘译本正文。"
      }
    ],
    sectionsByChapter: {
      "xinjing-chapter-1": [
        {
          section_no: 1,
          original_text: paragraphs.join(""),
          difficulty: "normal"
        }
      ]
    },
    overrides: createPronunciationOverrides("xinjing")
  });
}

async function buildJingangjing() {
  const paragraphs = getCbetaJingParagraphs(await fetchText(sources.jingangjing));
  return buildClassicData({
    classic: {
      id: "jingangjing",
      title: "金刚经",
      author: "鸠摩罗什译",
      dynasty: "姚秦",
      intro: "讲“无住”。认真做人做事，但不要执著于身份、得失、评价和结果。核心是“应无所住，而生其心”：全力去做，却不被所做之事绑住。",
      description: "鸠摩罗什译《金刚般若波罗蜜经》正本文字，按 CBETA 正文段落切分。",
      cover_url: null,
      total_chapters: 1,
      reading_type: "CONTINUOUS",
      status: "active",
      sort_order: 4
    },
    chapters: [
      {
        id: "jingangjing-chapter-1",
        classic_id: "jingangjing",
        chapter_no: 1,
        title: "金刚般若波罗蜜经",
        subtitle: "金刚经",
        description: "鸠摩罗什译本正文。"
      }
    ],
    sectionsByChapter: {
      "jingangjing-chapter-1": paragraphs.map((paragraph, index) => ({
        section_no: index + 1,
        original_text: paragraph,
        difficulty: "normal"
      }))
    },
    overrides: createPronunciationOverrides("jingangjing")
  });
}

async function buildDaodejing() {
  const wiki = JSON.parse(await fetchText(sources.daodejing)) as {
    query: { pages: Record<string, { revisions: Array<{ "*": string }> }> };
  };
  const page = Object.values(wiki.query.pages)[0];
  const chapters = extractDaodejingChapters(page?.revisions[0]?.["*"] ?? "");
  if (chapters.length !== 81) throw new Error(`Expected 81 Dao De Jing chapters, got ${chapters.length}.`);

  return buildClassicData({
    classic: {
      id: "daodejing",
      title: "道德经",
      author: "老子",
      dynasty: "先秦",
      intro: "讲“顺道”。世界有其自身规律，人最好的状态不是强行控制，而是认识规律、顺势而为、少一些人为造作。核心是“无为而无不为”：不是不作为，而是不妄为、不强求，以最小的对抗取得更自然持久的结果。",
      description: "王弼本《道德经》正文，按八十一章诵读。",
      cover_url: null,
      total_chapters: 81,
      reading_type: "CONTINUOUS",
      status: "active",
      sort_order: 3
    },
    chapters: chapters.map((chapter, index) => ({
      id: `daodejing-chapter-${index + 1}`,
      classic_id: "daodejing",
      chapter_no: index + 1,
      title: `第 ${index + 1} 章`,
      subtitle: chapter.title,
      description: `王弼本《道德经》${chapter.title}。`
    })),
    sectionsByChapter: Object.fromEntries(
      chapters.map((chapter, index) => [
        `daodejing-chapter-${index + 1}`,
        [
          {
            section_no: index + 1,
            original_text: chapter.text,
            difficulty: "normal"
          }
        ]
      ])
    ),
    overrides: createPronunciationOverrides("daodejing")
  });
}

function createPronunciationOverrides(classicId: string): PronunciationOverride[] {
  return phrasePinyinOverrides.map(([sourceText, displayPinyin, note], index) => ({
    id: `${classicId}-override-${index + 1}`,
    classic_id: classicId,
    source_text: sourceText,
    context: "经典正文",
    display_pinyin: displayPinyin.join(" "),
    tts_text: sourceText,
    note,
    verified: false
  }));
}

async function main() {
  const [xinjing, daodejing, jingangjing] = await Promise.all([buildXinjing(), buildDaodejing(), buildJingangjing()]);
  await writeClassicFolder("xinjing", xinjing);
  await writeClassicFolder("daodejing", daodejing);
  await writeClassicFolder("jingangjing", jingangjing);
  console.log(`心经：${xinjing.sentences.length} 句，${xinjing.sections.length} 段`);
  console.log(`道德经：${daodejing.sentences.length} 句，${daodejing.sections.length} 段`);
  console.log(`金刚经：${jingangjing.sentences.length} 句，${jingangjing.sections.length} 段`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
