import { classicDatasets, defaultClassicId } from "./classic-library";
import type { ClassicDataset } from "./classic-library";

export { classicDatasets, defaultClassicId, comingSoonClassics, type ClassicDataset } from "./classic-library";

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
