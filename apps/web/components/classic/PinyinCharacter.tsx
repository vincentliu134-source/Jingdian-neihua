import type { ClassicToken, PinyinMode, UserPreferences } from "@jingdian/types";
import clsx from "clsx";

interface PinyinCharacterProps {
  after: string;
  before: string;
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
  after,
  before,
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

  const interactive = hasNote || selectable;
  const Element = interactive ? "button" : "span";
  return (
    <Element
      aria-label={interactive ? `${before}${token.hanzi}${after}${isPinyin && token.pinyin ? `，${token.pinyin}` : ""}` : undefined}
      className={clsx(
        "inline-flex items-end whitespace-nowrap rounded-md border-0 bg-transparent p-0 font-classic tracking-[0]",
        isPinyin && "pinyin-character mb-4 px-[0.08em] align-bottom",
        selected && "bg-[#dfe7de]",
        interactive && "cursor-pointer hover:bg-[#eef1ea] focus-visible:bg-[#eef1ea]"
      )}
      onClick={interactive ? (event) => {
        event.stopPropagation();
        onSelect?.(token);
      } : undefined}
      onTouchCancel={onLongPress ? cancelLongPress : undefined}
      onTouchEnd={onLongPress ? cancelLongPress : undefined}
      onTouchStart={onLongPress ? startLongPress : undefined}
      type={interactive ? "button" : undefined}
    >
      {before && <span className={clsx(isPinyin && [hanziSize, "leading-none"])}>{before}</span>}
      {isPinyin ? (
        <span className="inline-flex min-w-[1.55em] flex-col items-center">
          <span className={clsx("pinyin min-h-[1.35em] font-ui leading-none text-muted", pinyinSize)}>{token.pinyin ?? ""}</span>
          <span className={clsx("hanzi mt-[5px] leading-none", hanziSize)}>{token.hanzi}</span>
        </span>
      ) : token.hanzi}
      {after && <span className={clsx(isPinyin && [hanziSize, "leading-none"])}>{after}</span>}
    </Element>
  );
}
