import type { Chapter, Classic, Insight, PronunciationOverride, Section, Sentence } from "@jingdian/types";
import classic from "../../../data/classics/liaofan/classic.json";
import chapters from "../../../data/classics/liaofan/chapters.json";
import insights from "../../../data/classics/liaofan/insights.json";
import overrides from "../../../data/classics/liaofan/pronunciation-overrides.json";
import sections from "../../../data/classics/liaofan/sections.json";
import sentences from "../../../data/classics/liaofan/sentences.json";

export const liaofanClassic = classic as Classic;
export const liaofanChapters = chapters as Chapter[];
export const liaofanSections = sections as Section[];
export const liaofanSentences = sentences as Sentence[];
export const liaofanInsights = insights as Insight[];
export const liaofanPronunciationOverrides = overrides as PronunciationOverride[];

export function getSectionBundle(sectionId: string) {
  const section = liaofanSections.find((item) => item.id === sectionId) ?? liaofanSections[0];
  if (!section) throw new Error("No section data found.");

  const chapter = liaofanChapters.find((item) => item.id === section.chapter_id);
  const sectionSentences = liaofanSentences
    .filter((item) => item.section_id === section.id)
    .sort((a, b) => a.sentence_no - b.sentence_no);
  const sectionInsights = liaofanInsights
    .filter((item) => item.section_id === section.id)
    .sort((a, b) => a.sort_order - b.sort_order);

  return {
    classic: liaofanClassic,
    chapter,
    section,
    sentences: sectionSentences,
    insights: sectionInsights
  };
}

export const comingSoonClassics = ["道德经", "论语", "金刚经", "心经"];
