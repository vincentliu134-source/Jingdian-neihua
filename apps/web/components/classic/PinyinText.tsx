"use client";

import type { ClassicToken, PinyinMode, Sentence, UserPreferences } from "@jingdian/types";
import clsx from "clsx";
import { Volume2, X } from "lucide-react";
import { useRef, useState } from "react";
import { selectPreferredChineseVoice } from "../../lib/speech-voice";
import { PinyinSentence } from "./PinyinSentence";

interface PinyinTextProps {
  activeSentenceIndex?: number;
  fontSize?: UserPreferences["font_size"];
  lineSpacing?: UserPreferences["line_spacing"];
  mode: PinyinMode;
  onLongPressToken?: (sentence: Sentence, token: ClassicToken) => void;
  onSelectSentence?: (sentence: Sentence) => void;
  selectableSentenceIds?: string[];
  selectedSentenceIds?: string[];
  selectedTokenIds?: string[];
  sentences: Sentence[];
  tokenSelectionMode?: boolean;
  onToggleToken?: (sentence: Sentence, token: ClassicToken) => void;
  variant?: "reading" | "preview" | "immersive";
}

export function PinyinText({
  activeSentenceIndex = -1,
  fontSize = "comfortable",
  lineSpacing = "comfortable",
  mode,
  onLongPressToken,
  onSelectSentence,
  onToggleToken,
  selectableSentenceIds = [],
  selectedSentenceIds = [],
  selectedTokenIds = [],
  sentences,
  tokenSelectionMode = false,
  variant = "reading"
}: PinyinTextProps) {
  const [selectedToken, setSelectedToken] = useState<ClassicToken | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const sentenceGap = lineSpacing === "wide" ? "space-y-7" : lineSpacing === "compact" ? "space-y-3" : "space-y-5";

  function playToken(token: ClassicToken) {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(token.hanzi);
    utteranceRef.current = utterance;
    utterance.lang = "zh-CN";
    utterance.rate = 0.82;
    utterance.pitch = 1;
    const voice = selectPreferredChineseVoice(window.speechSynthesis.getVoices());
    if (voice) utterance.voice = voice;
    utterance.onend = () => {
      utteranceRef.current = null;
    };
    window.speechSynthesis.speak(utterance);
  }

  return (
    <div className={clsx("relative", variant === "preview" ? "space-y-1" : sentenceGap)}>
      {sentences.map((sentence, index) => (
        <PinyinSentence
          active={activeSentenceIndex === index}
          fontSize={fontSize}
          key={sentence.id}
          lineSpacing={lineSpacing}
          mode={mode}
          onSelectSentence={onSelectSentence}
          onSelectToken={(token) => {
            setSelectedToken(token);
            playToken(token);
          }}
          onLongPressToken={onLongPressToken}
          onToggleToken={onToggleToken}
          selectable={tokenSelectionMode || selectableSentenceIds.includes(sentence.id)}
          selected={selectedSentenceIds.includes(sentence.id)}
          selectedTokenIds={selectedTokenIds}
          sentence={sentence}
          variant={variant}
        />
      ))}

      {selectedToken?.pronunciationNote ? (
        <div
          className="fixed inset-x-4 bottom-20 z-40 mx-auto max-w-[420px] rounded-lg border border-line bg-card p-4 shadow-calm"
          data-reader-control="true"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-classic text-4xl leading-none">{selectedToken.pronunciationNote.title}</p>
              <p className="mt-2 text-lg text-moss">{selectedToken.pronunciationNote.pinyin}</p>
              <p className="mt-2 text-sm leading-6 text-muted">{selectedToken.pronunciationNote.note}</p>
            </div>
            <button
              aria-label="关闭"
              className="grid size-10 place-items-center rounded-full text-muted"
              onClick={() => setSelectedToken(null)}
              type="button"
            >
              <X size={18} />
            </button>
          </div>
          <button
            className="mt-4 flex h-11 items-center gap-2 rounded-lg border border-line px-4 text-sm text-moss"
            onClick={() => playToken(selectedToken)}
            type="button"
          >
            <Volume2 size={17} />
            播放
          </button>
        </div>
      ) : null}
    </div>
  );
}
