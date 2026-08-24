import type { Chapter, Classic, Insight, PronunciationOverride, Section, Sentence } from "@jingdian/types";
import daodejingChaptersJson from "../../../data/classics/daodejing/chapters.json";
import daodejingClassicJson from "../../../data/classics/daodejing/classic.json";
import daodejingInsightsJson from "../../../data/classics/daodejing/insights.json";
import daodejingOverridesJson from "../../../data/classics/daodejing/pronunciation-overrides.json";
import daodejingSectionsJson from "../../../data/classics/daodejing/sections.json";
import daodejingSentencesJson from "../../../data/classics/daodejing/sentences.json";
import jingangjingChaptersJson from "../../../data/classics/jingangjing/chapters.json";
import jingangjingClassicJson from "../../../data/classics/jingangjing/classic.json";
import jingangjingInsightsJson from "../../../data/classics/jingangjing/insights.json";
import jingangjingOverridesJson from "../../../data/classics/jingangjing/pronunciation-overrides.json";
import jingangjingSectionsJson from "../../../data/classics/jingangjing/sections.json";
import jingangjingSentencesJson from "../../../data/classics/jingangjing/sentences.json";
import liaofanChaptersJson from "../../../data/classics/liaofan/chapters.json";
import liaofanClassicJson from "../../../data/classics/liaofan/classic.json";
import liaofanInsightsJson from "../../../data/classics/liaofan/insights.json";
import liaofanOverridesJson from "../../../data/classics/liaofan/pronunciation-overrides.json";
import liaofanSectionsJson from "../../../data/classics/liaofan/sections.json";
import liaofanSentencesJson from "../../../data/classics/liaofan/sentences.json";
import xinjingChaptersJson from "../../../data/classics/xinjing/chapters.json";
import xinjingClassicJson from "../../../data/classics/xinjing/classic.json";
import xinjingInsightsJson from "../../../data/classics/xinjing/insights.json";
import xinjingOverridesJson from "../../../data/classics/xinjing/pronunciation-overrides.json";
import xinjingSectionsJson from "../../../data/classics/xinjing/sections.json";
import xinjingSentencesJson from "../../../data/classics/xinjing/sentences.json";

export interface ClassicDataset {
  classic: Classic;
  chapters: Chapter[];
  sections: Section[];
  sentences: Sentence[];
  insights: Insight[];
  pronunciationOverrides: PronunciationOverride[];
}

export const defaultClassicId = "liaofan";

export const classicDatasets: ClassicDataset[] = [
  {
    classic: liaofanClassicJson as Classic,
    chapters: liaofanChaptersJson as Chapter[],
    sections: liaofanSectionsJson as Section[],
    sentences: liaofanSentencesJson as Sentence[],
    insights: liaofanInsightsJson as Insight[],
    pronunciationOverrides: liaofanOverridesJson as PronunciationOverride[]
  },
  {
    classic: xinjingClassicJson as Classic,
    chapters: xinjingChaptersJson as Chapter[],
    sections: xinjingSectionsJson as Section[],
    sentences: xinjingSentencesJson as Sentence[],
    insights: xinjingInsightsJson as Insight[],
    pronunciationOverrides: xinjingOverridesJson as PronunciationOverride[]
  },
  {
    classic: daodejingClassicJson as Classic,
    chapters: daodejingChaptersJson as Chapter[],
    sections: daodejingSectionsJson as Section[],
    sentences: daodejingSentencesJson as Sentence[],
    insights: daodejingInsightsJson as Insight[],
    pronunciationOverrides: daodejingOverridesJson as PronunciationOverride[]
  },
  {
    classic: jingangjingClassicJson as Classic,
    chapters: jingangjingChaptersJson as Chapter[],
    sections: jingangjingSectionsJson as Section[],
    sentences: jingangjingSentencesJson as Sentence[],
    insights: jingangjingInsightsJson as Insight[],
    pronunciationOverrides: jingangjingOverridesJson as PronunciationOverride[]
  }
].sort((a, b) => a.classic.sort_order - b.classic.sort_order);

export const classicDatasetById: Record<string, ClassicDataset | undefined> = Object.fromEntries(
  classicDatasets.map((dataset) => [dataset.classic.id, dataset])
);
const fallbackDataset: ClassicDataset = (() => {
  const dataset = classicDatasets.find((item) => item.classic.id === defaultClassicId) ?? classicDatasets[0];
  if (!dataset) throw new Error("No classic datasets found.");
  return dataset;
})();

export const activeClassics = classicDatasets.filter((dataset) => dataset.classic.status === "active").map((dataset) => dataset.classic);

export const liaofanClassic = getClassicDataset("liaofan").classic;
export const liaofanChapters = getClassicDataset("liaofan").chapters;
export const liaofanSections = getClassicDataset("liaofan").sections;
export const liaofanSentences = getClassicDataset("liaofan").sentences;
export const liaofanInsights = getClassicDataset("liaofan").insights;
export const liaofanPronunciationOverrides = getClassicDataset("liaofan").pronunciationOverrides;

export function getClassicDataset(classicId: string | null | undefined): ClassicDataset {
  return classicDatasetById[classicId ?? defaultClassicId] ?? fallbackDataset;
}

export function getSectionBundle(sectionId: string, classicId?: string) {
  const dataset =
    classicId !== undefined
      ? getClassicDataset(classicId)
      : classicDatasets.find((item) => item.sections.some((section) => section.id === sectionId)) ?? getClassicDataset(defaultClassicId);
  const section = dataset.sections.find((item) => item.id === sectionId) ?? dataset.sections[0];
  if (!section) throw new Error("No section data found.");

  const chapter = dataset.chapters.find((item) => item.id === section.chapter_id);
  const sectionSentences = dataset.sentences
    .filter((item) => item.section_id === section.id)
    .sort((a, b) => a.sentence_no - b.sentence_no);
  const sectionInsights = dataset.insights
    .filter((item) => item.section_id === section.id)
    .sort((a, b) => a.sort_order - b.sort_order);

  return {
    classic: dataset.classic,
    chapter,
    section,
    sentences: sectionSentences,
    insights: sectionInsights
  };
}

export const comingSoonClassics = ["论语", "大学", "中庸", "孟子"];
