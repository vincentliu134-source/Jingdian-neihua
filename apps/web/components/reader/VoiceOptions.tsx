import type { UserPreferences } from "@jingdian/types";
import { ChevronDown } from "lucide-react";

function Choice<T extends string | number>({ label, value, choices, onChange }: {
  label: string;
  value: T;
  choices: [T, string][];
  onChange: (value: T) => void;
}) {
  return (
    <label className="relative flex h-10 min-w-0 items-center justify-center gap-0.5 whitespace-nowrap px-0.5 focus-within:ring-2 focus-within:ring-moss">
      {choices.find(([key]) => key === value)?.[1]} <ChevronDown size={12} />
      <select aria-label={label} className="absolute inset-0 h-full w-full min-w-0 max-w-full cursor-pointer appearance-none border-0 p-0 text-base opacity-0" value={value}
        onChange={(event) => onChange(choices[event.target.selectedIndex]![0])}>
        {choices.map(([key, text]) => <option value={key} key={key}>{text}</option>)}
      </select>
    </label>
  );
}

export function VoiceOptions({ follow, preferences, onChange }: {
  follow: boolean;
  preferences: UserPreferences;
  onChange: (next: Partial<UserPreferences>) => void;
}) {
  return (
    <>
      <Choice<UserPreferences["voice_gender"]> label="朗读声音" value={preferences.voice_gender}
        choices={[["male", "男声"], ["female", "女声"]]} onChange={(voice_gender) => onChange({ voice_gender })} />
      <Choice<UserPreferences["playback_speed"]> label="朗读语速" value={preferences.playback_speed}
        choices={[[0.8, "0.8×"], [1, "1.0×"], [1.2, "1.2×"]]} onChange={(playback_speed) => onChange({ playback_speed })} />
      {follow && (
        <Choice<"manual" | "auto"> label="跟读方式" value={preferences.follow_mode ?? "manual"}
          choices={[["manual", "手动"], ["auto", "自动"]]} onChange={(follow_mode) => onChange({ follow_mode })} />
      )}
      {follow && preferences.follow_mode === "auto" && (
        <Choice<1 | 1.5 | 2> label="跟读留白" value={preferences.follow_gap ?? 1.5}
          choices={[[1, "留白1倍"], [1.5, "留白1.5倍"], [2, "留白2倍"]]} onChange={(follow_gap) => onChange({ follow_gap })} />
      )}
    </>
  );
}
