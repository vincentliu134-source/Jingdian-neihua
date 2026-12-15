import type { ClassicToken } from "@jingdian/types";

const openingMarks = /[“‘「『（(《〈【〔〖]+$/u;

// Older imports put all punctuation on the preceding character, or in
// a separate first token. Keep the stored token IDs and pronunciation notes.
export function readingUnits(tokens: ClassicToken[]) {
  const units: { token: ClassicToken; before: string; after: string }[] = [];
  let before = "";
  tokens.forEach((token, index) => {
    const punctuation = token.punctuation ?? "";
    const hasNext = index + 1 < tokens.length;
    if (hasNext && (token.hanzi + punctuation).match(openingMarks)?.index === 0) {
      before += token.hanzi + punctuation;
      return;
    }
    const nextPrefix = hasNext ? punctuation.match(openingMarks)?.[0] ?? "" : "";
    units.push({ token, before, after: punctuation.slice(0, punctuation.length - nextPrefix.length) });
    before = nextPrefix;
  });
  return units;
}
