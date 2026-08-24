import type { ClassicToken, PinyinMode, UserPreferences } from "@jingdian/types";
import clsx from "clsx";

interface PinyinCharacterProps {
  fontSize?: UserPreferences["font_size"];
  mode: PinyinMode;
  onSelect?: (token: ClassicToken) => void;
  onLongPress?: (token: ClassicToken) => void;
  selectable?: boolean;
  selected?: boolean;
  token: ClassicToken;
  variant?: "reading" | "preview" | "immersive";
}

export function PinyinCharacter({
  fontSize = "comfortable",
  mode,
  onLongPress,
  onSelect,
  selectable = false,
  selected = false,
  token,
  variant = "reading"
}: PinyinCharacterProps) {
  const isPinyin = mode === "pinyin";
  const isLarge = mode === "large";
  const hasNote = Boolean(token.pronunciationNote);
  let longPressTimer: number | null = null;
  const resolvedSize = isLarge || fontSize === "extra" ? "large" : fontSize;
  const hanziSize =
    variant === "preview"
      ? "text-[18px]"
      : resolvedSize === "large"
        ? "text-[34px] sm:text-[37px]"
        : resolvedSize === "comfortable"
          ? "text-[30px] sm:text-[32px]"
          : "text-[27px] sm:text-[29px]";
  const pinyinSize =
    variant === "preview"
      ? "text-[11px]"
      : resolvedSize === "large"
        ? "text-[15px] sm:text-[16px]"
        : "text-[13px] sm:text-[14px]";

  function startLongPress() {
    if (!onLongPress) return;
    longPressTimer = window.setTimeout(() => onLongPress(token), 420);
  }

  function cancelLongPress() {
    if (longPressTimer) window.clearTimeout(longPressTimer);
    longPressTimer = null;
  }

  if (!isPinyin) {
    return (
      <button
        className={clsx(
          "rounded-md border-0 bg-transparent p-0 font-classic tracking-[0]",
          hanziSize,
          selected && "bg-[#dfe7de]"
        )}
        onClick={(event) => {
          if (!selectable && !hasNote) return;
          event.stopPropagation();
          onSelect?.(token);
        }}
        onTouchCancel={cancelLongPress}
        onTouchEnd={cancelLongPress}
        onTouchStart={startLongPress}
        type="button"
      >
        {token.hanzi}
        {token.punctuation}
      </button>
    );
  }

  return (
    <button
      aria-label={`${token.hanzi}${token.punctuation ?? ""}${token.pinyin ? `，${token.pinyin}` : ""}`}
      className={clsx(
        "pinyin-character",
        "group relative mb-4 inline-flex min-w-[1.55em] appearance-none flex-col items-center whitespace-nowrap rounded-md border-0 bg-transparent px-[0.08em] align-bottom",
        "transition-colors duration-200",
        selected && "bg-[#dfe7de]",
        hasNote || selectable ? "cursor-pointer hover:bg-[#eef1ea] focus-visible:bg-[#eef1ea] focus-visible:outline-none" : "cursor-default"
      )}
      onClick={(event) => {
        if (!hasNote && !selectable) return;
        event.stopPropagation();
        onSelect?.(token);
      }}
      onTouchCancel={cancelLongPress}
      onTouchEnd={cancelLongPress}
      onTouchStart={startLongPress}
      type="button"
    >
      <span className={clsx("pinyin min-h-[1.35em] leading-none text-muted", pinyinSize)}>{token.pinyin ?? ""}</span>
      <span className={clsx("hanzi mt-[5px] font-classic leading-none tracking-[0]", hanziSize)}>
        {token.hanzi}
        {token.punctuation}
      </span>
    </button>
  );
}
