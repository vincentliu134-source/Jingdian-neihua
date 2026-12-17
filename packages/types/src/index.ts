export type ReadingMode = "LISTEN" | "FOLLOW" | "VISUAL_READ" | "INDEPENDENT" | "REVIEW";

export type PinyinMode = "original" | "pinyin" | "large";

export type Mastery = "初见" | "渐熟" | "熟悉" | "熟读" | "相伴";

export type ReadingType = "SHORT_FULL" | "CONTINUOUS" | "CHAPTER_BASED";

export type ContinuousSessionMode = "READ" | "LISTEN" | "FOLLOW";

export interface ClassicToken {
  id: string;
  hanzi: string;
  pinyin?: string;
  punctuation?: string;
  pronunciationNote?: {
    title: string;
    pinyin: string;
    note: string;
  };
}

export interface PronunciationNote {
  text: string;
  pinyin: string;
  note: string;
}

export interface Classic {
  id: string;
  title: string;
  author: string;
  dynasty: string;
  intro: string;
  description: string;
  cover_url: string | null;
  total_chapters: number;
  reading_type: ReadingType;
  status: "active" | "coming_soon";
  sort_order: number;
}

export interface Chapter {
  id: string;
  classic_id: string;
  chapter_no: number;
  title: string;
  subtitle: string;
  description: string;
}

export interface Section {
  id: string;
  chapter_id: string;
  section_no: number;
  original_text: string;
  word_count: number;
  estimated_seconds: number;
  difficulty: "easy" | "normal" | "hard";
  unlock_order: number;
}

export interface Sentence {
  id: string;
  section_id: string;
  sentence_no: number;
  text: string;
  pinyin: string;
  tokens: ClassicToken[];
  pinyin_verified: boolean;
  pronunciation_note: string | null;
  pronunciation_notes?: PronunciationNote[];
  audio_url: string | null;
  audio_male_url?: string | null;
  audio_female_url?: string | null;
  audio_slow_url: string | null;
  duration_ms: number;
}

export interface Insight {
  id: string;
  section_id: string;
  unlock_repeat_count: number;
  type: "question" | "reminder" | "reflection" | "commentary";
  content: string;
  question: string;
  sort_order: number;
}

export interface PronunciationOverride {
  id: string;
  classic_id: string;
  source_text: string;
  context: string;
  display_pinyin: string;
  tts_text: string;
  note: string;
  verified: boolean;
}

export interface UserPreferences {
  pinyin_mode: PinyinMode;
  font_size: "small" | "comfortable" | "large" | "extra";
  line_spacing: "compact" | "comfortable" | "wide";
  default_read_mode: ReadingMode;
  daily_goal_minutes: number | "free";
  playback_speed: 0.8 | 1 | 1.2;
  voice_gender: "male" | "female";
  follow_mode?: "manual" | "auto";
  follow_gap?: 1 | 1.5 | 2;
  holding_hand: "left" | "right";
  theme: "light" | "dark";
  reminder_enabled: boolean;
}

export interface ReadingPosition {
  classic_id: string;
  chapter_id: string;
  sentence_id: string;
  token_index: number;
  updated_at: string;
}

export interface ReadingCycle {
  id: string;
  classic_id: string;
  cycle_no: number;
  started_at: string;
  completed_at: string | null;
  progress_percent: number;
  active_duration_seconds: number;
  completed: boolean;
}

export interface FocusPassage {
  id: string;
  classic_id: string;
  start_sentence_id: string;
  end_sentence_id: string;
  created_at: string;
}

export interface FocusPassageProgress {
  focus_passage_id: string;
  repeat_count: number;
  listen_count: number;
  follow_count: number;
  independent_count: number;
  mastery: Mastery;
  last_read_at: string | null;
}

export interface SectionProgress {
  section_id: string;
  listen_count: number;
  follow_read_count: number;
  visual_read_count: number;
  independent_read_count: number;
  total_repeat_count: number;
  days_practiced: number;
  mastery: Mastery;
  last_read_at: string | null;
  next_review_at: string | null;
  completed: boolean;
}

export interface ReadingSession {
  id: string;
  section_id: string;
  mode: ReadingMode;
  started_at: string;
  finished_at: string;
  duration_seconds: number;
  recognized_text: string | null;
  completion_rate: number | null;
  client_session_id: string;
}

export interface TranscriptResult {
  text: string;
  duration_seconds?: number;
}

export interface ReadingComparison {
  completionRate: number;
  missingSegments: string[];
  possibleMismatches: string[];
}
