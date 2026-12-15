import type { ClassicDataset } from "../lib/classic-library";

// Rehearsal data is deliberately independent of the full library and its audio.
const poems = [
  {
    id: "chunyexiyu",
    title: "春夜喜雨",
    author: "杜甫",
    intro: "把每五个字读成一句，留意从听雨到想象清晨花开的变化。",
    lines: [
      ["好雨知时节，", "hǎo yǔ zhī shí jié"],
      ["当春乃发生。", "dāng chūn nǎi fā shēng"],
      ["随风潜入夜，", "suí fēng qián rù yè"],
      ["润物细无声。", "rùn wù xì wú shēng"],
      ["野径云俱黑，", "yě jìng yún jù hēi"],
      ["江船火独明。", "jiāng chuán huǒ dú míng"],
      ["晓看红湿处，", "xiǎo kàn hóng shī chù"],
      ["花重锦官城。", "huā zhòng jǐn guān chéng"]
    ]
  },
  {
    id: "dengguanquelou",
    title: "登鹳雀楼",
    author: "王之涣",
    intro: "先读前两句的景色，再试试把后两句一气读完。",
    lines: [
      ["白日依山尽，", "bái rì yī shān jìn"],
      ["黄河入海流。", "huáng hé rù hǎi liú"],
      ["欲穷千里目，", "yù qióng qiān lǐ mù"],
      ["更上一层楼。", "gèng shàng yī céng lóu"]
    ]
  },
  {
    id: "jiangxue",
    title: "江雪",
    author: "柳宗元",
    intro: "在每句末尾停一拍，试着用声音读出江面的安静。",
    lines: [
      ["千山鸟飞绝，", "qiān shān niǎo fēi jué"],
      ["万径人踪灭。", "wàn jìng rén zōng miè"],
      ["孤舟蓑笠翁，", "gū zhōu suō lì wēng"],
      ["独钓寒江雪。", "dú diào hán jiāng xuě"]
    ]
  }
] as const;

export const defaultClassicId: string = poems[0].id;
export const comingSoonClassics: string[] = [];
export const classicDatasets: ClassicDataset[] = poems.map(({ id, title, author, intro, lines }, index) => {
  const chapterId = `${id}-chapter-1`;
  const sectionId = `${id}-section-1`;
  const sentences = lines.map(([text, pinyin], line) => {
    const syllables = pinyin.split(" ");
    const sentenceId = `${id}-sentence-1-${line + 1}`;
    const tokens = [...text.slice(0, -1)].map((hanzi, i) => ({
      id: `${sentenceId}-${i}`,
      hanzi,
      pinyin: syllables[i],
      punctuation: i === text.length - 2 ? text.slice(-1) : undefined
    }));
    if (tokens.length !== syllables.length) throw new Error(sentenceId);
    return {
      id: sentenceId, section_id: sectionId, sentence_no: line + 1, text, pinyin, tokens,
      pinyin_verified: false, pronunciation_note: null, audio_url: null, audio_slow_url: null, duration_ms: 3500
    };
  });
  return {
    classic: {
      id, title, author, dynasty: "唐", intro, description: "唐诗试读 · 每次跟读一句，可自行切换拼音。",
      cover_url: null, total_chapters: 1, reading_type: "SHORT_FULL", status: "active", sort_order: index
    },
    chapters: [{ id: chapterId, classic_id: id, chapter_no: 1, title: "唐", subtitle: author, description: intro }],
    sections: [{
      id: sectionId, chapter_id: chapterId, section_no: 1, original_text: lines.map(([text]) => text).join(""),
      word_count: lines.length * 5, estimated_seconds: lines.length * 4, difficulty: "easy", unlock_order: 1
    }],
    sentences,
    insights: [],
    pronunciationOverrides: []
  };
});
