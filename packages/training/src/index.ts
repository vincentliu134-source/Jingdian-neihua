import type { Mastery, ReadingComparison, ReadingMode, SectionProgress } from "@jingdian/types";

export const REVIEW_INTERVAL_DAYS = [1, 2, 4, 7, 14, 30, 60] as const;

export function getRecommendedPlan(daysPracticed: number): Array<{ mode: ReadingMode; count: number }> {
  if (daysPracticed <= 3) {
    return [
      { mode: "LISTEN", count: 1 },
      { mode: "FOLLOW", count: 2 },
      { mode: "VISUAL_READ", count: 3 }
    ];
  }

  if (daysPracticed <= 7) {
    return [{ mode: "VISUAL_READ", count: 3 }];
  }

  return [{ mode: "REVIEW", count: 1 }];
}

export function getMastery(totalRepeatCount: number, daysPracticed: number): Mastery {
  if (totalRepeatCount >= 60) return "相伴";
  if (totalRepeatCount >= 31) return "熟读";
  if (totalRepeatCount >= 16) return "熟悉";
  if (totalRepeatCount >= 6) return "渐熟";
  return "初见";
}

export function getNextReviewDate(from: Date, successfulReviews: number): string {
  const interval = REVIEW_INTERVAL_DAYS[Math.min(successfulReviews, REVIEW_INTERVAL_DAYS.length - 1)] ?? 60;
  const next = new Date(from);
  next.setDate(next.getDate() + interval);
  return next.toISOString();
}

export function getUnlockedInsightCounts(totalRepeatCount: number): number[] {
  return [10, 30, 50, 100].filter((count) => totalRepeatCount >= count);
}

export function applyReadingCompletion(
  progress: SectionProgress,
  mode: ReadingMode,
  now = new Date()
): SectionProgress {
  const nextProgress = { ...progress };

  if (mode === "LISTEN") nextProgress.listen_count += 1;
  if (mode === "FOLLOW") nextProgress.follow_read_count += 1;
  if (mode === "VISUAL_READ") nextProgress.independent_read_count += 1;
  if (mode === "REVIEW") nextProgress.visual_read_count += 1;
  if (mode === "INDEPENDENT") nextProgress.independent_read_count += 1;

  const lastReadDay = progress.last_read_at ? new Date(progress.last_read_at).toDateString() : null;
  const today = now.toDateString();
  nextProgress.total_repeat_count += 1;
  nextProgress.days_practiced = lastReadDay === today ? progress.days_practiced : progress.days_practiced + 1;
  nextProgress.mastery = getMastery(nextProgress.total_repeat_count, nextProgress.days_practiced);
  nextProgress.last_read_at = now.toISOString();
  nextProgress.next_review_at = getNextReviewDate(now, Math.max(nextProgress.days_practiced - 1, 0));
  nextProgress.completed = nextProgress.total_repeat_count >= 100;

  return nextProgress;
}

export function normalizeChineseReading(input: string): string {
  return input
    .replace(/[\s，。、《》“”‘’：；！？,.!?;:"'()\[\]{}—-]/g, "")
    .trim();
}

export function compareReading(reference: string, transcript: string): ReadingComparison {
  const normalizedReference = normalizeChineseReading(reference);
  const normalizedTranscript = normalizeChineseReading(transcript);

  if (!normalizedReference) {
    return { completionRate: 0, missingSegments: [], possibleMismatches: [] };
  }

  let matched = 0;
  let cursor = 0;
  const missingSegments: string[] = [];
  let currentMissing = "";

  for (const char of normalizedReference) {
    const foundAt = normalizedTranscript.indexOf(char, cursor);
    if (foundAt >= 0) {
      matched += 1;
      cursor = foundAt + 1;
      if (currentMissing) {
        missingSegments.push(currentMissing);
        currentMissing = "";
      }
    } else {
      currentMissing += char;
    }
  }

  if (currentMissing) missingSegments.push(currentMissing);

  const completionRate = Math.round((matched / normalizedReference.length) * 100);
  return {
    completionRate,
    missingSegments: missingSegments.slice(0, 5),
    possibleMismatches: completionRate < 96 ? missingSegments.slice(0, 3) : []
  };
}
