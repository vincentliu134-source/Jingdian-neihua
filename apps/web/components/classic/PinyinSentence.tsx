import type { ClassicToken, PinyinMode, Sentence, UserPreferences } from "@jingdian/types";
import clsx from "clsx";
import { PinyinCharacter } from "./PinyinCharacter";

interface PinyinSentenceProps {
  active?: boolean;
  fontSize?: UserPreferences["font_size"];
  lineSpacing?: UserPreferences["line_spacing"];
  mode: PinyinMode;
  onSelectSentence?: (sentence: Sentence) => void;
  onSelectToken?: (token: ClassicToken) => void;
  onLongPressToken?: (sentence: Sentence, token: ClassicToken) => void;
  onToggleToken?: (sentence: Sentence, token: ClassicToken) => void;
  selectable?: boolean;
  selected?: boolean;
  selectedTokenIds?: string[];
  sentence: Sentence;
  variant?: "reading" | "preview" | "immersive";
}

export function PinyinSentence({
  active,
  fontSize = "comfortable",
  lineSpacing = "comfortable",
  mode,
  onSelectSentence,
  onSelectToken,
  onLongPressToken,
  onToggleToken,
  selectable = false,
  selected = false,
  selectedTokenIds = [],
  sentence,
  variant = "reading"
}: PinyinSentenceProps) {
  const resolvedSize = mode === "large" || fontSize === "extra" ? "large" : fontSize;
  const originalSize =
    resolvedSize === "large"
      ? "text-[36px] sm:text-[40px]"
      : resolvedSize === "comfortable"
        ? "text-[29px] sm:text-[31px]"
        : "text-[25px] sm:text-[27px]";
  const originalLeading =
    lineSpacing === "wide" ? "leading-[2.28]" : lineSpacing === "compact" ? "leading-[1.82]" : "leading-[2.05]";
  const pinyinGap = lineSpacing === "wide" ? "gap-y-4 py-3" : lineSpacing === "compact" ? "gap-y-0 py-1" : "gap-y-1 py-2";

  if (mode === "original" || mode === "large") {
    return (
      <p
        className={clsx(
          "rounded-lg px-1 font-classic tracking-[0] transition-colors duration-300",
          originalSize,
          originalLeading,
          selectable && "cursor-pointer",
          selected && "bg-[#eef1ea]",
          active && "text-moss"
        )}
        onClick={(event) => {
          if (!selectable) return;
          event.stopPropagation();
          onSelectSentence?.(sentence);
        }}
      >
        {sentence.tokens.map((token) => (
          <PinyinCharacter
            fontSize={fontSize}
            key={token.id}
            mode={mode}
            onLongPress={(pressedToken) => onLongPressToken?.(sentence, pressedToken)}
            onSelect={(pressedToken) => {
              if (selectable) {
                onToggleToken?.(sentence, pressedToken);
                return;
              }
              onSelectToken?.(pressedToken);
            }}
            selectable={selectable}
            selected={selectedTokenIds.includes(token.id)}
            token={token}
            variant={variant}
          />
        ))}
      </p>
    );
  }

  return (
    <div
      className={clsx(
        "flex flex-wrap items-end content-start gap-x-[0.16em] rounded-lg px-1 transition-colors duration-300",
        pinyinGap,
        selectable && "cursor-pointer",
        selected && "bg-[#eef1ea]",
        active && "bg-[#eef1ea]"
      )}
      onClick={(event) => {
        if (!selectable) return;
        event.stopPropagation();
        onSelectSentence?.(sentence);
      }}
    >
      {sentence.tokens.map((token) => (
        <PinyinCharacter
          fontSize={fontSize}
          key={token.id}
          mode={mode}
          onLongPress={(pressedToken) => onLongPressToken?.(sentence, pressedToken)}
          onSelect={(pressedToken) => {
            if (selectable) {
              onToggleToken?.(sentence, pressedToken);
              return;
            }
            onSelectToken?.(pressedToken);
          }}
          selectable={selectable}
          selected={selectedTokenIds.includes(token.id)}
          token={token}
          variant={variant}
        />
      ))}
    </div>
  );
}
