import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { classicDatasets } from "../lib/classic-data";
import { readingUnits } from "../lib/reading-punctuation";

for (const { classic, sections, sentences } of classicDatasets) {
  const textBySection = new Map<string, string>();
  for (const sentence of sentences) {
    const units = readingUnits(sentence.tokens);
    const text = units.map(({ token, before, after }) => before + token.hanzi + after).join("");
    assert.equal(text, sentence.text, sentence.id);
    for (const { token, after } of units) {
      assert.doesNotMatch(token.hanzi, /^[“”‘’「」『』《》]$/u, token.id);
      assert.doesNotMatch(after, /[“‘「『《]$/u, token.id);
    }
    for (const url of [sentence.audio_male_url, sentence.audio_female_url]) {
      if (url?.startsWith("/audio/")) assert.ok(existsSync(join("public", url)), url);
    }
    const key = sentence.section_id;
    textBySection.set(key, (textBySection.get(key) ?? "") + text);
  }
  for (const section of sections) {
    assert.equal(textBySection.get(section.id), section.original_text, section.id);
    const stack: string[] = [];
    for (const char of section.original_text) {
      if (char === "“" || char === "‘") {
        assert.equal(char, stack.length === 0 ? "“" : "‘", section.id);
        stack.push(char === "“" ? "”" : "’");
      } else if (char === "”" || char === "’") {
        assert.equal(char, stack.pop(), section.id);
      }
    }
    assert.equal(stack.length, 0, section.id);
  }
  console.log(`《${classic.title}》${sections.length} 段、${sentences.length} 句通过正文、引号及音频路径检查`);
}
