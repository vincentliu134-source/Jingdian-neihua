"use client";

import { getMastery } from "@jingdian/training";
import type {
  Chapter,
  Classic,
  FocusPassage,
  PinyinMode,
  ReadingCycle,
  SectionProgress,
  Sentence,
  UserPreferences
} from "@jingdian/types";
import clsx from "clsx";
import {
  Bell,
  BellOff,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Edit,
  Headphones,
  Home,
  Library,
  List,
  MessageCircle,
  Mic,
  Play,
  SlidersHorizontal,
  Sparkles,
  Square,
  TrendingUp,
  UserRound
} from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ReaderDialog } from "../components/reader/ReaderDialog";
import { useReadingClock, useReminderChime } from "../components/reader/useReadingClock";
import { PinyinText } from "../components/classic/PinyinText";
import {
  activeClassics,
  comingSoonClassics,
  defaultClassicId,
  getClassicDataset,
  getSectionBundle,
  type ClassicDataset
} from "../lib/classic-data";
import { selectPreferredChineseVoice } from "../lib/speech-voice";
import type { RecordingResult, RecordingSession } from "../services/recording/types";
import { WebMediaRecorderProvider } from "../services/recording/web-media-recorder-provider";

type MainTab = "today" | "classic" | "journey" | "mine";
type Screen = "main" | "reader" | "cycle-complete" | "focus";
type ImmersiveReadingMode = "SELF_READ" | "FOLLOW_READ" | "LISTEN";
type RecordableReadingMode = "SELF_READ" | "FOLLOW_READ";
type ReaderPanel = "text" | "toc" | "sound" | "record" | null;

interface DailyReadingSession {
  id: string;
  classicId: string;
  date: string;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
}

interface SavedRecording {
  id: string;
  classicId: string;
  mode: RecordableReadingMode;
  createdAt: string;
  durationSeconds: number;
  pageLabel: string;
  audioDataUrl: string;
}

interface StoredReadingPosition {
  sentenceId: string;
  tokenIndex: number;
  cycleNo: number;
}

interface ReadingPage {
  id: string;
  chapterId: string;
  sectionId: string;
  sentenceIds: string[];
  sentences: Sentence[];
  tokenCount: number;
}

interface LocalState {
  displayName: string;
  currentClassicId: string;
  currentSentenceId: string;
  currentTokenIndex: number;
  currentCycleNo: number;
  cycles: ReadingCycle[];
  focusPassages: FocusPassage[];
  focusProgressBySection: Record<string, SectionProgress>;
  fullReadCount: number;
  currentCycleFullReadEligible: boolean;
  lastReadAt: string | null;
  preferences: UserPreferences;
  streakDays: number;
  dailyActiveSeconds: Record<string, number>;
  dailyActiveSecondsByClassic: Record<string, Record<string, number>>;
  dailyReadingSessions: DailyReadingSession[];
  savedRecordings: SavedRecording[];
  todayActiveSeconds: number;
  totalActiveSeconds: number;
  readingPositionsByClassic: Record<string, StoredReadingPosition>;
}

const rehearsal = process.env.NEXT_PUBLIC_REHEARSAL === "true";
const STORAGE_KEY = rehearsal ? "jingdian-rehearsal" : "jingdian-neihua-v3-personal";
const FEEDBACK_FORM_URL = rehearsal ? "" : "https://v.wjx.cn/vm/w0QDCYl.aspx";

const defaultPreferences: UserPreferences = {
  pinyin_mode: "pinyin",
  font_size: "comfortable",
  line_spacing: "comfortable",
  default_read_mode: "VISUAL_READ",
  daily_goal_minutes: 10,
  playback_speed: 1,
  voice_gender: "male",
  theme: "light",
  holding_hand: "left",
  reminder_enabled: true
};

const handChoices: Array<[UserPreferences["holding_hand"], string]> = [
  ["left", "左手持机 · 点右翻"],
  ["right", "右手持机 · 点左翻"]
];

const goalChoices: Array<[string, string]> = [
  ["5", "5分钟"],
  ["10", "10分钟"],
  ["15", "15分钟"],
  ["20", "20分钟"],
  ["free", "不设时长"],
  ["custom", "自定义"]
];

function chooseGoal(value: string, preferences: UserPreferences, update: (next: Partial<UserPreferences>) => void) {
  if (value === "free") {
    update({ daily_goal_minutes: "free", reminder_enabled: false });
    return;
  }
  const current = preferences.daily_goal_minutes;
  const input = value === "custom" ? window.prompt("想诵读几分钟？（1–180）", current === "free" ? "10" : String(current)) : value;
  if (!input?.trim()) return;
  const minutes = Math.round(Number(input));
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 180) {
    window.alert("请输入 1 到 180 之间的分钟数。");
    return;
  }
  update({ daily_goal_minutes: minutes, reminder_enabled: true });
}

const defaultSectionProgress: SectionProgress = {
  section_id: `${defaultClassicId}-section-1`,
  listen_count: 0,
  follow_read_count: 0,
  visual_read_count: 0,
  independent_read_count: 0,
  total_repeat_count: 0,
  days_practiced: 0,
  mastery: "初见",
  last_read_at: null,
  next_review_at: null,
  completed: false
};

const defaultDataset = getClassicDataset(defaultClassicId);
const firstSentenceId = defaultDataset.sentences[0]?.id ?? `${defaultClassicId}-sentence-1-1`;
const firstSectionId = defaultDataset.sections[0]?.id ?? `${defaultClassicId}-section-1`;

function getDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function normalizeDailyActiveSeconds(value: unknown, fallbackTodaySeconds = 0): Record<string, number> {
  const records: Record<string, number> = {};
  if (value && typeof value === "object") {
    for (const [date, seconds] of Object.entries(value as Record<string, unknown>)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      if (typeof seconds !== "number" || seconds <= 0) continue;
      records[date] = Math.floor(seconds);
    }
  }
  if (!Object.keys(records).length && fallbackTodaySeconds > 0) {
    records[getDateKey()] = Math.floor(fallbackTodaySeconds);
  }
  return records;
}

function isKnownClassicId(classicId: unknown): classicId is string {
  return typeof classicId === "string" && getClassicDataset(classicId).classic.id === classicId;
}

function normalizeDailyActiveSecondsByClassic(
  value: unknown,
  legacyRecords: Record<string, number>
): Record<string, Record<string, number>> {
  const records: Record<string, Record<string, number>> = {};
  if (value && typeof value === "object") {
    for (const [classicId, dailyRecords] of Object.entries(value as Record<string, unknown>)) {
      if (!isKnownClassicId(classicId)) continue;
      const normalized = normalizeDailyActiveSeconds(dailyRecords);
      if (Object.keys(normalized).length) records[classicId] = normalized;
    }
  }
  if (!records[defaultClassicId] && Object.keys(legacyRecords).length) {
    records[defaultClassicId] = legacyRecords;
  }
  return records;
}

function normalizeDailyReadingSessions(value: unknown): DailyReadingSession[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Omit<DailyReadingSession, "classicId"> & Partial<Pick<DailyReadingSession, "classicId">> => {
      if (!item || typeof item !== "object") return false;
      const candidate = item as Partial<DailyReadingSession>;
      return (
        typeof candidate.id === "string" &&
        typeof candidate.date === "string" &&
        typeof candidate.startedAt === "string" &&
        typeof candidate.endedAt === "string" &&
        typeof candidate.durationSeconds === "number"
      );
    })
    .map((item) => ({
      ...item,
      classicId: isKnownClassicId(item.classicId) ? item.classicId : defaultClassicId,
      durationSeconds: Math.max(1, Math.floor(item.durationSeconds))
    }));
}

function normalizeSavedRecordings(value: unknown): SavedRecording[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Omit<SavedRecording, "classicId"> & Partial<Pick<SavedRecording, "classicId">> => {
      if (!item || typeof item !== "object") return false;
      const candidate = item as Partial<SavedRecording>;
      return (
        typeof candidate.id === "string" &&
        (candidate.mode === "SELF_READ" || candidate.mode === "FOLLOW_READ") &&
        typeof candidate.createdAt === "string" &&
        typeof candidate.durationSeconds === "number" &&
        typeof candidate.pageLabel === "string" &&
        typeof candidate.audioDataUrl === "string"
      );
    })
    .map((item) => ({
      ...item,
      classicId: isKnownClassicId(item.classicId) ? item.classicId : defaultClassicId
    }));
}

function calculateStreakDays(records: Record<string, number>) {
  let streak = 0;
  const cursor = new Date();
  while ((records[getDateKey(cursor)] ?? 0) > 0) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

// "同行" counts every calendar day spent with this selected classic. "连续"
// remains the unbroken run ending today; both values use the same daily ledger.
function calculateCompanionDays(records: Record<string, number>) {
  return Object.values(records).filter((seconds) => seconds > 0).length;
}

function normalizeReadingPositions(value: unknown): Record<string, StoredReadingPosition> {
  const positions: Record<string, StoredReadingPosition> = {};
  if (!value || typeof value !== "object") return positions;
  for (const [classicId, position] of Object.entries(value as Record<string, unknown>)) {
    if (!isKnownClassicId(classicId) || !position || typeof position !== "object") continue;
    const candidate = position as Partial<StoredReadingPosition>;
    const dataset = getClassicDataset(classicId);
    const sentenceId =
      typeof candidate.sentenceId === "string" && dataset.sentences.some((sentence) => sentence.id === candidate.sentenceId)
        ? candidate.sentenceId
        : dataset.sentences[0]?.id;
    if (!sentenceId) continue;
    positions[classicId] = {
      sentenceId,
      tokenIndex: typeof candidate.tokenIndex === "number" ? Math.max(0, Math.floor(candidate.tokenIndex)) : 0,
      cycleNo: typeof candidate.cycleNo === "number" && candidate.cycleNo > 0 ? Math.floor(candidate.cycleNo) : 1
    };
  }
  return positions;
}

function sumDailyActiveSeconds(records: Record<string, number>) {
  return Object.values(records).reduce((sum, seconds) => sum + seconds, 0);
}

function getClassicDailyActiveSeconds(
  dailyActiveSecondsByClassic: Record<string, Record<string, number>>,
  classicId: string
) {
  return dailyActiveSecondsByClassic[classicId] ?? {};
}

const defaultState: LocalState = {
  displayName: "静读者",
  currentClassicId: defaultClassicId,
  currentSentenceId: firstSentenceId,
  currentTokenIndex: 0,
  currentCycleNo: 1,
  cycles: [
    {
      id: "local-cycle-1",
      classic_id: defaultClassicId,
      cycle_no: 1,
      started_at: new Date().toISOString(),
      completed_at: null,
      progress_percent: 0,
      active_duration_seconds: 0,
      completed: false
    }
  ],
  focusPassages: [],
  focusProgressBySection: {
    [firstSectionId]: defaultSectionProgress
  },
  fullReadCount: 0,
  currentCycleFullReadEligible: true,
  lastReadAt: null,
  preferences: defaultPreferences,
  streakDays: 0,
  dailyActiveSeconds: {},
  dailyActiveSecondsByClassic: {},
  dailyReadingSessions: [],
  savedRecordings: [],
  todayActiveSeconds: 0,
  totalActiveSeconds: 0,
  readingPositionsByClassic: {
    [defaultClassicId]: {
      sentenceId: firstSentenceId,
      tokenIndex: 0,
      cycleNo: 1
    }
  }
};

const ACTIVE_READING_WINDOW_MS = 90 * 1000;

function createEmptySectionProgress(sectionId = firstSectionId): SectionProgress {
  return {
    ...defaultSectionProgress,
    section_id: sectionId,
    listen_count: 0,
    follow_read_count: 0,
    visual_read_count: 0,
    independent_read_count: 0,
    total_repeat_count: 0,
    days_practiced: 0,
    mastery: "初见",
    last_read_at: null,
    next_review_at: null,
    completed: false
  };
}

function createClearedHistoryState(preferences: UserPreferences): LocalState {
  const now = new Date().toISOString();
  return {
    displayName: "静读者",
    currentClassicId: defaultClassicId,
    currentSentenceId: firstSentenceId,
    currentTokenIndex: 0,
    currentCycleNo: 1,
    cycles: [
      {
        id: "local-cycle-1",
        classic_id: defaultClassicId,
        cycle_no: 1,
        started_at: now,
        completed_at: null,
        progress_percent: 0,
        active_duration_seconds: 0,
        completed: false
      }
    ],
    focusPassages: [],
    focusProgressBySection: {
      [firstSectionId]: createEmptySectionProgress()
    },
    fullReadCount: 0,
    currentCycleFullReadEligible: true,
    lastReadAt: null,
    preferences,
    streakDays: 0,
    dailyActiveSeconds: {},
    dailyActiveSecondsByClassic: {},
    dailyReadingSessions: [],
    savedRecordings: [],
    todayActiveSeconds: 0,
    totalActiveSeconds: 0,
    readingPositionsByClassic: {
      [defaultClassicId]: {
        sentenceId: firstSentenceId,
        tokenIndex: 0,
        cycleNo: 1
      }
    }
  };
}

function readStoredState(): LocalState {
  if (typeof window === "undefined") return defaultState;
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return defaultState;
  try {
    const parsed = JSON.parse(raw) as Partial<LocalState>;
    const preferences = { ...defaultPreferences, ...parsed.preferences };
    if (preferences.pinyin_mode === "large") {
      preferences.pinyin_mode = "original";
      preferences.font_size = "large";
    }
    if (preferences.font_size === "extra") {
      preferences.font_size = "large";
    }
    const dailyActiveSeconds = normalizeDailyActiveSeconds(parsed.dailyActiveSeconds, parsed.todayActiveSeconds);
    const dailyActiveSecondsByClassic = normalizeDailyActiveSecondsByClassic(parsed.dailyActiveSecondsByClassic, dailyActiveSeconds);
    const dailyReadingSessions = normalizeDailyReadingSessions(parsed.dailyReadingSessions);
    const savedRecordings = normalizeSavedRecordings(parsed.savedRecordings);
    const readingPositionsByClassic = normalizeReadingPositions(parsed.readingPositionsByClassic);
    const currentClassicId = isKnownClassicId(parsed.currentClassicId) ? parsed.currentClassicId : defaultClassicId;
    const currentDataset = getClassicDataset(currentClassicId);
    const currentPosition = readingPositionsByClassic[currentClassicId];
    const currentCycleNo = currentPosition?.cycleNo ?? parsed.currentCycleNo ?? 1;
    const currentSentenceId =
      currentPosition?.sentenceId ??
      (typeof parsed.currentSentenceId === "string" && currentDataset.sentences.some((sentence) => sentence.id === parsed.currentSentenceId)
        ? parsed.currentSentenceId
        : (currentDataset.sentences[0]?.id ?? firstSentenceId));
    const currentClassicDailyActiveSeconds = getClassicDailyActiveSeconds(dailyActiveSecondsByClassic, currentClassicId);
    const parsedCycles = parsed.cycles?.length ? parsed.cycles : defaultState.cycles;
    const hasCurrentClassicCycle = parsedCycles.some((cycle) => cycle.classic_id === currentClassicId && cycle.cycle_no === currentCycleNo);
    const cycles = hasCurrentClassicCycle
      ? parsedCycles
      : [
          ...parsedCycles,
          {
            id: `local-cycle-${currentClassicId}-${currentCycleNo}`,
            classic_id: currentClassicId,
            cycle_no: currentCycleNo,
            started_at: new Date().toISOString(),
            completed_at: null,
            progress_percent: 0,
            active_duration_seconds: 0,
            completed: false
          } satisfies ReadingCycle
        ];
    return {
      ...defaultState,
      ...parsed,
      currentClassicId,
      currentSentenceId,
      currentTokenIndex: currentPosition?.tokenIndex ?? parsed.currentTokenIndex ?? 0,
      currentCycleNo,
      displayName: typeof parsed.displayName === "string" && parsed.displayName.trim() ? parsed.displayName.trim() : defaultState.displayName,
      cycles,
      focusProgressBySection: {
        ...defaultState.focusProgressBySection,
        ...parsed.focusProgressBySection
      },
      preferences,
      dailyActiveSeconds,
      dailyActiveSecondsByClassic,
      dailyReadingSessions,
      savedRecordings,
      readingPositionsByClassic: {
        ...readingPositionsByClassic,
        [currentClassicId]: {
          sentenceId: currentSentenceId,
          tokenIndex: currentPosition?.tokenIndex ?? parsed.currentTokenIndex ?? 0,
          cycleNo: currentCycleNo
        }
      },
      todayActiveSeconds: currentClassicDailyActiveSeconds[getDateKey()] ?? 0,
      totalActiveSeconds: sumDailyActiveSeconds(currentClassicDailyActiveSeconds),
      streakDays: calculateStreakDays(currentClassicDailyActiveSeconds)
    };
  } catch {
    return defaultState;
  }
}

function formatActiveDuration(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (totalSeconds < 60) return `${totalSeconds}秒`;
  if (hours <= 0) return `${minutes}分钟`;
  return `${hours}小时${minutes}分`;
}

function formatReadingMinutes(totalSeconds: number) {
  if (totalSeconds <= 0) return "0分钟";
  return `${Math.max(1, Math.round(totalSeconds / 60))}分钟`;
}

function formatDailyRecordDate(dateKey: string) {
  const [, month = "", day = ""] = dateKey.split("-");
  return `${Number(month)}月${Number(day)}日`;
}

function getDailyRecords(records: Record<string, number>) {
  return Object.entries(records)
    .filter(([, seconds]) => seconds > 0)
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, seconds]) => ({ date, seconds }));
}

function formatTimeOfDay(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
}

function recordingModeLabel(mode: RecordableReadingMode) {
  return mode === "SELF_READ" ? "自读" : "跟读";
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function publicAssetUrl(url: string | null | undefined) {
  if (!url) return null;
  if (/^(https?:|data:|blob:)/.test(url)) return url;
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const normalized = url.startsWith("/") ? url : `/${url}`;
  if (!basePath || normalized.startsWith(`${basePath}/`)) return normalized;
  return `${basePath}${normalized}`;
}

function sentenceAudioUrl(sentence: Sentence, preferences: UserPreferences) {
  const genderAudioUrl = preferences.voice_gender === "female" ? (sentence.audio_female_url ?? sentence.audio_url) : sentence.audio_male_url;
  return publicAssetUrl(genderAudioUrl);
}

function getAudioPlaybackRate(speed: UserPreferences["playback_speed"]) {
  if (speed === 0.8) return 0.75;
  if (speed === 1.2) return 1.25;
  return 1;
}

function applyAudioPlaybackRate(audio: HTMLAudioElement, speed: UserPreferences["playback_speed"]) {
  audio.playbackRate = getAudioPlaybackRate(speed);
  audio.defaultPlaybackRate = getAudioPlaybackRate(speed);
  const pitchAwareAudio = audio as HTMLAudioElement & {
    preservesPitch?: boolean;
    mozPreservesPitch?: boolean;
    webkitPreservesPitch?: boolean;
  };
  pitchAwareAudio.preservesPitch = true;
  pitchAwareAudio.mozPreservesPitch = true;
  pitchAwareAudio.webkitPreservesPitch = true;
}

function excerpt(text: string, maxLength = 12) {
  const compact = text.replace(/[\s“”‘’「」『』]/g, "");
  if (compact.length <= maxLength) return compact;
  return `${compact.slice(0, maxLength)}……`;
}

function getDisplayMode(preferences: UserPreferences): PinyinMode {
  return preferences.pinyin_mode === "pinyin" ? "pinyin" : "original";
}

function getPageCapacity(preferences: UserPreferences, width: number, height: number) {
  const mode = getDisplayMode(preferences);
  const contentWidth = Math.min(640, Math.max(300, width - 48));
  const reservedHeight = width < 520 ? 360 : 330;
  const usableHeight = Math.max(320, height - reservedHeight);
  const fontSize = preferences.font_size === "extra" ? "large" : preferences.font_size;
  const sizeFactor = fontSize === "large" ? 1.16 : fontSize === "small" ? 0.9 : 1;
  const spacingFactor = preferences.line_spacing === "wide" ? 1.16 : preferences.line_spacing === "compact" ? 0.92 : 1;
  if (mode === "original") {
    // Leave room for punctuation, short sentence endings and the open player.
    const pixelSize = (fontSize === "large" ? 36 : fontSize === "small" ? 25 : 29) + (width >= 640 ? 3 : 0);
    const lines = Math.max(2, Math.floor((height - 245) / (pixelSize * 2.05 * spacingFactor)));
    return Math.min(220, Math.floor(lines * (contentWidth / pixelSize) * 0.65));
  }
  const averageTokenWidth = 43 * sizeFactor;
  const rowHeight = 96 * sizeFactor * spacingFactor;
  const tokensPerRow = Math.max(6, Math.floor(contentWidth / averageTokenWidth));
  const rowsPerPage = Math.max(4, Math.floor(usableHeight / rowHeight));
  const rawCapacity = tokensPerRow * rowsPerPage;
  const safeMax = Math.round((width < 520 ? 36 : 50) / sizeFactor / spacingFactor);
  const safeMin = Math.min(safeMax, width < 520 ? 28 : 34);
  return Math.max(safeMin, Math.min(safeMax, rawCapacity));
}

function buildReadingPages(dataset: ClassicDataset, preferences: UserPreferences, width: number, height: number): ReadingPage[] {
  const capacity = getPageCapacity(preferences, width, height);
  const pages: ReadingPage[] = [];
  let current: Sentence[] = [];
  let currentTokenCount = 0;

  for (const sentence of dataset.sentences) {
    const tokenCount = sentence.tokens.length;
    const shouldStartNewPage = rehearsal
      ? current.length === 4
      : current.length > 0 && currentTokenCount + tokenCount > capacity;
    if (shouldStartNewPage) {
      pages.push(makeReadingPage(dataset, current));
      current = [];
      currentTokenCount = 0;
    }
    current.push(sentence);
    currentTokenCount += tokenCount;
  }

  if (current.length) pages.push(makeReadingPage(dataset, current));
  return pages;
}

function makeReadingPage(dataset: ClassicDataset, sentences: Sentence[]): ReadingPage {
  const first = sentences[0]!;
  const section = dataset.sections.find((item) => item.id === first.section_id)!;
  return {
    id: sentences.map((sentence) => sentence.id).join("__"),
    chapterId: section.chapter_id,
    sectionId: section.id,
    sentenceIds: sentences.map((sentence) => sentence.id),
    sentences,
    tokenCount: sentences.reduce((sum, sentence) => sum + sentence.tokens.length, 0)
  };
}

function getPageIndexForSentence(pages: ReadingPage[], sentenceId: string) {
  const index = pages.findIndex((page) => page.sentenceIds.includes(sentenceId));
  return index >= 0 ? index : 0;
}

function getOverallProgress(pages: ReadingPage[], currentPageIndex: number, hasCurrentCycleActivity: boolean) {
  if (!pages.length) return 0;
  if (currentPageIndex <= 0) return hasCurrentCycleActivity ? 1 : 0;
  return Math.min(99, Math.max(1, Math.round((currentPageIndex / pages.length) * 100)));
}

function getChapterProgress(chapters: Chapter[], pages: ReadingPage[], currentPageIndex: number, hasCurrentCycleActivity: boolean) {
  return chapters.map((chapter) => {
    const chapterPages = pages
      .map((page, index) => ({ page, index }))
      .filter((item) => item.page.chapterId === chapter.id);
    if (!chapterPages.length) return 0;
    const done = chapterPages.filter((item) => item.index < currentPageIndex).length;
    const isCurrentChapter = chapterPages.some((item) => item.index === currentPageIndex);
    const progress = Math.min(100, Math.round((done / chapterPages.length) * 100));
    return isCurrentChapter && progress === 0 && hasCurrentCycleActivity ? 1 : progress;
  });
}

function useViewportSize() {
  const [size, setSize] = useState({ width: 390, height: 844 });
  useEffect(() => {
    const update = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return size;
}

export default function HomePage() {
  const [screen, setScreen] = useState<Screen>("main");
  const [activeTab, setActiveTab] = useState<MainTab>("today");
  const [state, setState] = useState<LocalState>(defaultState);
  const [hydrated, setHydrated] = useState(false);
  const [cycleJustCompleted, setCycleJustCompleted] = useState<ReadingCycle | null>(null);
  const [selectedFocusSectionId, setSelectedFocusSectionId] = useState(firstSectionId);
  const viewport = useViewportSize();
  const chime = useReminderChime(screen === "reader");
  const sessionSeconds = useRef(0);

  function startReading() {
    if (screen !== "cycle-complete") sessionSeconds.current = 0;
    if (state.preferences.reminder_enabled && state.preferences.daily_goal_minutes !== "free") chime.prepare();
    setScreen("reader");
  }

  const currentDataset = getClassicDataset(state.currentClassicId);

  const pages = useMemo(
    () => buildReadingPages(currentDataset, state.preferences, viewport.width, viewport.height),
    [currentDataset, state.preferences, viewport.height, viewport.width]
  );
  const currentPageIndex = getPageIndexForSentence(pages, state.currentSentenceId);
  const currentPage = pages[currentPageIndex] ?? pages[0]!;
  const currentChapter = currentDataset.chapters.find((chapter) => chapter.id === currentPage.chapterId) ?? currentDataset.chapters[0]!;
  const currentClassicCycles = state.cycles.filter((cycle) => cycle.classic_id === state.currentClassicId);
  const currentCycle =
    currentClassicCycles.find((cycle) => cycle.cycle_no === state.currentCycleNo) ?? currentClassicCycles.find((cycle) => !cycle.completed) ?? state.cycles[0]!;
  const currentClassicDailyActiveSeconds = getClassicDailyActiveSeconds(state.dailyActiveSecondsByClassic, state.currentClassicId);
  const currentClassicTodayActiveSeconds = currentClassicDailyActiveSeconds[getDateKey()] ?? 0;
  const currentClassicTotalActiveSeconds = sumDailyActiveSeconds(currentClassicDailyActiveSeconds);
  const currentClassicStreakDays = calculateStreakDays(currentClassicDailyActiveSeconds);
  const currentClassicCompanionDays = calculateCompanionDays(currentClassicDailyActiveSeconds);
  const currentClassicFullReadCount = currentClassicCycles.filter((cycle) => cycle.completed).length;
  const currentClassicReadingSessions = state.dailyReadingSessions.filter((session) => session.classicId === state.currentClassicId);
  const currentClassicSavedRecordings = state.savedRecordings.filter((recording) => recording.classicId === state.currentClassicId);
  const hasCurrentCycleActivity = Boolean(
    currentCycle.completed || currentCycle.active_duration_seconds > 0 || currentCycle.progress_percent > 0 || currentClassicFullReadCount > 0
  );
  const progressPercent = getOverallProgress(pages, currentPageIndex, hasCurrentCycleActivity);

  // Do this before the first paint so a cached reading history never flashes
  // the empty server fallback of "0天" when the mobile app opens.
  useLayoutEffect(() => {
    setState(readStoredState());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [hydrated, state]);

  function updatePreferences(next: Partial<UserPreferences>) {
    setState((current) => ({
      ...current,
      preferences: { ...current.preferences, ...next }
    }));
  }

  function updateDisplayName(displayName: string) {
    const trimmed = displayName.trim();
    if (!trimmed) return;
    setState((current) => ({ ...current, displayName: trimmed.slice(0, 12) }));
  }

  function clearReadingHistory() {
    setCycleJustCompleted(null);
    setSelectedFocusSectionId(firstSectionId);
    setState((current) => createClearedHistoryState(current.preferences));
  }

  function switchClassic(classicId: string) {
    const dataset = getClassicDataset(classicId);
    const firstSentence = dataset.sentences[0];
    const firstSection = dataset.sections[0];
    const now = new Date().toISOString();
    if (!firstSentence || !firstSection) return;
    setCycleJustCompleted(null);
    setSelectedFocusSectionId(firstSection.id);
    setState((current) => {
      const outgoingPositions = {
        ...current.readingPositionsByClassic,
        [current.currentClassicId]: {
          sentenceId: current.currentSentenceId,
          tokenIndex: current.currentTokenIndex,
          cycleNo: current.currentCycleNo
        }
      };
      const storedPosition = outgoingPositions[dataset.classic.id];
      const targetSentenceId =
        storedPosition?.sentenceId && dataset.sentences.some((sentence) => sentence.id === storedPosition.sentenceId)
          ? storedPosition.sentenceId
          : firstSentence.id;
      const classicCycles = current.cycles.filter((cycle) => cycle.classic_id === dataset.classic.id);
      const existingOpenCycle =
        classicCycles.find((cycle) => !cycle.completed && cycle.cycle_no === storedPosition?.cycleNo) ??
        classicCycles.find((cycle) => !cycle.completed);
      const targetCycleNo =
        existingOpenCycle?.cycle_no ??
        (storedPosition?.cycleNo && classicCycles.some((cycle) => cycle.cycle_no === storedPosition.cycleNo)
          ? storedPosition.cycleNo
          : Math.max(1, ...classicCycles.map((cycle) => cycle.cycle_no + (cycle.completed ? 1 : 0))));
      const targetOpenCycle: ReadingCycle =
        existingOpenCycle ??
        ({
          id: `local-cycle-${dataset.classic.id}-${Date.now()}`,
          classic_id: dataset.classic.id,
          cycle_no: targetCycleNo,
          started_at: now,
          completed_at: null,
          progress_percent: 0,
          active_duration_seconds: 0,
          completed: false
        } satisfies ReadingCycle);
      const hasTargetCycle = current.cycles.some((cycle) => cycle.id === targetOpenCycle.id);
      return {
        ...current,
        currentClassicId: dataset.classic.id,
        currentSentenceId: targetSentenceId,
        currentTokenIndex: storedPosition?.tokenIndex ?? 0,
        currentCycleNo: targetOpenCycle.cycle_no,
        currentCycleFullReadEligible: targetSentenceId === firstSentence.id,
        cycles: hasTargetCycle ? current.cycles : [...current.cycles, targetOpenCycle],
        focusProgressBySection: {
          ...current.focusProgressBySection,
          [firstSection.id]: current.focusProgressBySection[firstSection.id] ?? createEmptySectionProgress(firstSection.id)
        },
        readingPositionsByClassic: {
          ...outgoingPositions,
          [dataset.classic.id]: {
            sentenceId: targetSentenceId,
            tokenIndex: storedPosition?.tokenIndex ?? 0,
            cycleNo: targetOpenCycle.cycle_no
          }
        }
      };
    });
  }

  function savePosition(pageIndex: number, sentenceIndex = 0) {
    const page = pages[pageIndex] ?? pages[0]!;
    const sentence = page.sentences[sentenceIndex] ?? page.sentences[0]!;
    setState((current) => ({
      ...current,
      currentSentenceId: sentence.id,
      currentTokenIndex: 0,
      readingPositionsByClassic: {
        ...current.readingPositionsByClassic,
        [current.currentClassicId]: {
          sentenceId: sentence.id,
          tokenIndex: 0,
          cycleNo: current.currentCycleNo
        }
      },
      lastReadAt: new Date().toISOString()
    }));
  }

  function jumpToPage(pageIndex: number) {
    const page = pages[pageIndex] ?? pages[0]!;
    const sentence = page.sentences[0]!;
    setState((current) => ({
      ...current,
      currentSentenceId: sentence.id,
      currentTokenIndex: 0,
      currentCycleFullReadEligible: pageIndex === 0,
      readingPositionsByClassic: {
        ...current.readingPositionsByClassic,
        [current.currentClassicId]: {
          sentenceId: sentence.id,
          tokenIndex: 0,
          cycleNo: current.currentCycleNo
        }
      },
      lastReadAt: new Date().toISOString()
    }));
  }

  function addActiveSeconds(seconds: number) {
    sessionSeconds.current += seconds;
    setState((current) => {
      const now = new Date();
      const nowIso = now.toISOString();
      const todayKey = getDateKey();
      const classicId = current.currentClassicId;
      const dailyActiveSeconds = {
        ...current.dailyActiveSeconds,
        [todayKey]: (current.dailyActiveSeconds[todayKey] ?? 0) + seconds
      };
      const currentClassicDailyRecords = current.dailyActiveSecondsByClassic[classicId] ?? {};
      const nextClassicDailyRecords = {
        ...currentClassicDailyRecords,
        [todayKey]: (currentClassicDailyRecords[todayKey] ?? 0) + seconds
      };
      const dailyActiveSecondsByClassic = {
        ...current.dailyActiveSecondsByClassic,
        [classicId]: nextClassicDailyRecords
      };
      const lastSession = current.dailyReadingSessions.at(-1);
      const shouldContinueLastSession =
        lastSession?.classicId === classicId &&
        lastSession?.date === todayKey &&
        current.lastReadAt &&
        now.getTime() - new Date(current.lastReadAt).getTime() <= ACTIVE_READING_WINDOW_MS;
      const dailyReadingSessions =
        shouldContinueLastSession && lastSession
          ? current.dailyReadingSessions.map((session) =>
              session.id === lastSession.id
                ? { ...session, endedAt: nowIso, durationSeconds: session.durationSeconds + seconds }
                : session
            )
          : [
              ...current.dailyReadingSessions,
              {
                id: `reading-${Date.now()}`,
                classicId,
                date: todayKey,
                startedAt: nowIso,
                endedAt: nowIso,
                durationSeconds: seconds
              }
            ];
      const nextCycles = current.cycles.map((cycle) =>
        cycle.classic_id === classicId && cycle.cycle_no === current.currentCycleNo
          ? {
              ...cycle,
              active_duration_seconds: cycle.active_duration_seconds + seconds,
              progress_percent: progressPercent
            }
          : cycle
      );
      return {
        ...current,
        cycles: nextCycles,
        dailyActiveSeconds,
        dailyActiveSecondsByClassic,
        dailyReadingSessions,
        todayActiveSeconds: nextClassicDailyRecords[todayKey] ?? 0,
        totalActiveSeconds: current.totalActiveSeconds + seconds,
        streakDays: calculateStreakDays(nextClassicDailyRecords),
        lastReadAt: nowIso
      };
    });
  }

  function saveRecording(recording: Omit<SavedRecording, "id" | "createdAt" | "classicId">) {
    const createdAt = new Date().toISOString();
    setState((current) => ({
      ...current,
      savedRecordings: [
        {
          ...recording,
          classicId: current.currentClassicId,
          id: `recording-${Date.now()}`,
          createdAt
        },
        ...current.savedRecordings
      ].slice(0, 30)
    }));
  }

  function completeCycle() {
    const now = new Date().toISOString();
    const classicId = state.currentClassicId;
    const completedCycle: ReadingCycle = {
      ...currentCycle,
      completed: true,
      completed_at: now,
      progress_percent: 100
    };
    const nextCycleNo = state.currentCycleNo + 1;
    const nextCycle: ReadingCycle = {
      id: `local-cycle-${classicId}-${nextCycleNo}-${Date.now()}`,
      classic_id: classicId,
      cycle_no: nextCycleNo,
      started_at: now,
      completed_at: null,
      progress_percent: 0,
      active_duration_seconds: 0,
      completed: false
    };

    setCycleJustCompleted(completedCycle);
    setState((current) => ({
      ...current,
      currentCycleNo: nextCycleNo,
      currentCycleFullReadEligible: true,
      currentSentenceId: currentDataset.sentences[0]?.id ?? firstSentenceId,
      currentTokenIndex: 0,
      fullReadCount: current.fullReadCount + (current.currentCycleFullReadEligible ? 1 : 0),
      cycles: [
        ...current.cycles.filter((cycle) => !(cycle.classic_id === classicId && cycle.cycle_no === completedCycle.cycle_no)),
        completedCycle,
        nextCycle
      ],
      readingPositionsByClassic: {
        ...current.readingPositionsByClassic,
        [classicId]: {
          sentenceId: currentDataset.sentences[0]?.id ?? firstSentenceId,
          tokenIndex: 0,
          cycleNo: nextCycleNo
        }
      },
      lastReadAt: now
    }));
    setScreen("cycle-complete");
  }

  function repeatFocusSection(sectionId: string) {
    const now = new Date().toISOString();
    setState((current) => {
      const existing =
        current.focusProgressBySection[sectionId] ??
        ({
          ...defaultSectionProgress,
          section_id: sectionId,
          total_repeat_count: 0,
          days_practiced: 0,
          mastery: "初见"
        } satisfies SectionProgress);
      const repeatCount = existing.total_repeat_count + 1;
      return {
        ...current,
        focusProgressBySection: {
          ...current.focusProgressBySection,
          [sectionId]: {
            ...existing,
            independent_read_count: existing.independent_read_count + 1,
            total_repeat_count: repeatCount,
            mastery: getMastery(repeatCount, existing.days_practiced),
            last_read_at: now
          }
        }
      };
    });
  }

  function openLatestFocusPassage() {
    const latest = state.focusPassages.find((passage) => passage.classic_id === state.currentClassicId);
    if (!latest) return;
    const startSentence = currentDataset.sentences.find((sentence) => sentence.id === latest.start_sentence_id);
    setSelectedFocusSectionId(startSentence?.section_id ?? selectedFocusSectionId);
    setScreen("focus");
  }

  const appClassName = clsx(
    screen === "reader" ? "h-dvh overflow-hidden" : "min-h-screen",
    state.preferences.theme === "dark" && "dark-app bg-[#1f2722] text-[#f4f0e7]"
  );

  return (
    <main className={appClassName}>
      <div className={clsx(
        "mx-auto flex w-full max-w-[720px] flex-col",
        screen === "reader" ? "h-full" : "min-h-screen px-4 pb-20 pt-5 sm:px-6"
      )}>
        {screen === "reader" ? (
          <ContinuousReader
            addActiveSeconds={addActiveSeconds}
            initialSeconds={sessionSeconds.current}
            onTimeReached={chime.ring}
            chapters={currentDataset.chapters}
            classic={currentDataset.classic}
            currentCycleNo={state.currentCycleNo}
            currentPageIndex={currentPageIndex}
            onBack={() => setScreen("main")}
            onCompleteCycle={completeCycle}
            onJumpToPage={jumpToPage}
            onSavePosition={savePosition}
            onSaveRecording={saveRecording}
            pages={pages}
            preferences={state.preferences}
            progressPercent={progressPercent}
            todayActiveSeconds={state.todayActiveSeconds}
            updatePreferences={updatePreferences}
          />
        ) : screen === "cycle-complete" && cycleJustCompleted ? (
          <CycleCompleteScreen
            classic={currentDataset.classic}
            cycle={cycleJustCompleted}
            onContinue={startReading}
            onExit={() => setScreen("main")}
          />
        ) : screen === "focus" ? (
          <FocusReadingView
            classicId={state.currentClassicId}
            onBack={startReading}
            onRepeat={() => repeatFocusSection(selectedFocusSectionId)}
            progress={state.focusProgressBySection[selectedFocusSectionId] ?? defaultSectionProgress}
            sectionId={selectedFocusSectionId}
          />
        ) : (
          <>
            <header className="mb-5 flex items-center justify-between">
              <div>
                <p className="text-sm text-muted">经典内化{rehearsal && " · 唐诗试读"}</p>
                <h1 className="mt-1 text-2xl font-semibold tracking-[0]">熟读经典，让理解自然发生</h1>
              </div>
              {!rehearsal && <FeedbackLink compact />}
            </header>

            {activeTab === "today" && (
              <TodayView
                classic={currentDataset.classic}
                currentChapter={currentChapter}
                currentCycleNo={state.currentCycleNo}
                currentSentenceText={currentPage.sentences[0]?.text ?? ""}
                fullReadCount={currentClassicFullReadCount}
                onStart={startReading}
                preferences={state.preferences}
                progressPercent={progressPercent}
                companionDays={currentClassicCompanionDays}
                todayActiveSeconds={currentClassicTodayActiveSeconds}
                updatePreferences={updatePreferences}
              />
            )}
            {activeTab === "classic" && (
              <ClassicView
                activeClassics={activeClassics}
                chapterProgress={getChapterProgress(currentDataset.chapters, pages, currentPageIndex, progressPercent > 0)}
                chapters={currentDataset.chapters}
                classic={currentDataset.classic}
                currentChapter={currentChapter}
                currentChapterId={currentChapter.id}
                currentCycleNo={state.currentCycleNo}
                fullReadCount={currentClassicFullReadCount}
                onSwitchClassic={switchClassic}
                onJumpChapter={(chapterId) => {
                  const targetPageIndex = pages.findIndex((page) => page.chapterId === chapterId);
                  jumpToPage(Math.max(0, targetPageIndex));
                  startReading();
                }}
                onStart={startReading}
                progressPercent={progressPercent}
              />
            )}
            {activeTab === "journey" && (
              <JourneyView
                chapterProgress={getChapterProgress(currentDataset.chapters, pages, currentPageIndex, progressPercent > 0)}
                chapters={currentDataset.chapters}
                classic={currentDataset.classic}
                currentChapterId={currentChapter.id}
                cycles={currentClassicCycles}
                currentCycleNo={state.currentCycleNo}
                dailyActiveSeconds={currentClassicDailyActiveSeconds}
                dailyReadingSessions={currentClassicReadingSessions}
                progressPercent={progressPercent}
                fullReadCount={currentClassicFullReadCount}
                savedRecordings={currentClassicSavedRecordings}
                companionDays={currentClassicCompanionDays}
                streakDays={currentClassicStreakDays}
                totalActiveSeconds={currentClassicTotalActiveSeconds}
              />
            )}
            {activeTab === "mine" && (
              <MineView
                classic={currentDataset.classic}
                focusCount={state.focusPassages.filter((passage) => passage.classic_id === state.currentClassicId).length}
                displayName={state.displayName}
                onClearHistory={clearReadingHistory}
                onOpenLatestFocus={openLatestFocusPassage}
                onUpdateDisplayName={updateDisplayName}
                feedbackUrl={FEEDBACK_FORM_URL}
                preferences={state.preferences}
                companionDays={currentClassicCompanionDays}
                totalActiveSeconds={currentClassicTotalActiveSeconds}
                updatePreferences={updatePreferences}
              />
            )}

            <BottomNav activeTab={activeTab} setActiveTab={setActiveTab} />
          </>
        )}
      </div>
    </main>
  );
}

function TodayView({
  classic,
  currentChapter,
  currentCycleNo,
  currentSentenceText,
  fullReadCount,
  onStart,
  preferences,
  progressPercent,
  companionDays,
  todayActiveSeconds,
  updatePreferences
}: {
  classic: Classic;
  currentChapter: { subtitle: string; title: string };
  currentCycleNo: number;
  currentSentenceText: string;
  fullReadCount: number;
  onStart: () => void;
  preferences: UserPreferences;
  progressPercent: number;
  companionDays: number;
  todayActiveSeconds: number;
  updatePreferences: (next: Partial<UserPreferences>) => void;
}) {
  const cycleLabel = `第 ${currentCycleNo} 遍`;
  const goalLabel = preferences.daily_goal_minutes === "free" ? "不设时长" : `${preferences.daily_goal_minutes}分钟`;
  const [goalMenuOpen, setGoalMenuOpen] = useState(false);
  return (
    <section className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="shrink-0 rounded-lg border border-line bg-card p-5 shadow-calm">
        <p className="text-sm text-muted">今日诵读</p>
        <h2 className="mt-2 text-2xl font-semibold">{classic.title}</h2>
        <p className="mt-2 text-muted">
          当前：{currentChapter.title} · {currentChapter.subtitle}
        </p>
        <p className="mt-1 text-muted">接着读「{excerpt(currentSentenceText)}」</p>
        <div className="mt-5 grid grid-cols-3 gap-3 border-t border-line pt-5">
          <Metric label="今日相伴" value={todayActiveSeconds > 0 ? formatActiveDuration(todayActiveSeconds) : "未开始"} />
          <Metric label={cycleLabel} value={`${progressPercent}%`} />
          <Metric label="同行" value={`${companionDays}天`} />
        </div>
        <div className="mt-5 grid grid-cols-[0.92fr_1.08fr] gap-2">
          <div className="relative min-w-0" data-reader-control="true">
            <button
              aria-expanded={goalMenuOpen}
              aria-label="本次相伴时间"
              className="flex h-12 w-full min-w-0 items-center justify-center gap-1.5 rounded-lg border border-line bg-[#fffdf8] px-2 text-sm font-medium text-moss shadow-sm sm:px-3"
              onClick={() => setGoalMenuOpen((open) => !open)}
              type="button"
            >
              <span className="hidden whitespace-nowrap min-[380px]:inline">本次</span>
              <span className="shrink-0 whitespace-nowrap font-semibold">{goalLabel}</span>
              <ChevronDown className="shrink-0" size={16} />
            </button>
            {goalMenuOpen && (
              <ReaderDialog title="本次相伴时间" onClose={() => setGoalMenuOpen(false)}>
                <div className="grid grid-cols-2 gap-2">
                  {goalChoices.map(([value, label]) => (
                    <button
                      className={clsx(
                        "h-11 rounded-lg border border-line text-sm",
                        String(preferences.daily_goal_minutes) === value ? "bg-moss/90 text-white" : "text-moss"
                      )}
                      key={value}
                      onClick={() => {
                        setGoalMenuOpen(false);
                        chooseGoal(value, preferences, updatePreferences);
                      }}
                      type="button"
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <p className="text-sm leading-6 text-muted">选择时长会开启提醒。进入阅读页开始计时，切到后台时暂停。</p>
              </ReaderDialog>
            )}
          </div>
          <button
            className="flex h-12 min-w-0 items-center justify-center gap-1.5 rounded-lg bg-moss/90 px-2 text-base font-medium text-white shadow-sm transition hover:bg-[#526459]"
            onClick={onStart}
          >
            <BookOpen className="shrink-0" size={19} />
            <span className="truncate">继续诵读</span>
          </button>
        </div>
        {preferences.daily_goal_minutes !== "free" && (
          <button
            aria-pressed={preferences.reminder_enabled}
            className="mt-2 flex min-h-10 w-full items-center justify-center gap-2 text-sm text-moss"
            onClick={() => updatePreferences({ reminder_enabled: !preferences.reminder_enabled })}
            type="button"
          >
            {preferences.reminder_enabled ? <Bell size={15} /> : <BellOff size={15} />}
            {preferences.reminder_enabled ? "到时提醒已开启" : "提醒已关闭，点此开启"}
          </button>
        )}
        {fullReadCount > 0 ? <p className="mt-4 text-center text-sm text-muted">已完整诵读 {fullReadCount} 遍</p> : null}
      </div>

      <div className="min-h-[132px] flex-1 rounded-lg border border-line bg-card/80 p-5">
        <p className="flex items-center gap-2 text-sm font-medium text-moss">
          <Sparkles size={16} />
          今天只需要继续
        </p>
        <p className="mt-3 max-w-[560px] leading-8 text-muted">
          {rehearsal
            ? "先跟读一句，再关掉拼音自己读。切换到「经典」可以换诗。示范朗读使用浏览器的中文语音，记录保存在本机。"
            : "不必赶进度，也不必完成几遍。读到哪里，就与经典相伴到哪里。"}
        </p>
      </div>

    </section>
  );
}

function ContinuousReader({
  addActiveSeconds,
  initialSeconds,
  onTimeReached,
  chapters,
  classic,
  currentCycleNo,
  currentPageIndex,
  onBack,
  onCompleteCycle,
  onJumpToPage,
  onSavePosition,
  onSaveRecording,
  pages,
  preferences,
  progressPercent,
  todayActiveSeconds,
  updatePreferences
}: {
  addActiveSeconds: (seconds: number) => void;
  initialSeconds: number;
  onTimeReached: () => void;
  chapters: Chapter[];
  classic: Classic;
  currentCycleNo: number;
  currentPageIndex: number;
  onBack: () => void;
  onCompleteCycle: () => void;
  onJumpToPage: (pageIndex: number) => void;
  onSavePosition: (pageIndex: number, sentenceIndex?: number) => void;
  onSaveRecording: (recording: Omit<SavedRecording, "id" | "createdAt" | "classicId">) => void;
  pages: ReadingPage[];
  preferences: UserPreferences;
  progressPercent: number;
  todayActiveSeconds: number;
  updatePreferences: (next: Partial<UserPreferences>) => void;
}) {
  const [activeSentenceId, setActiveSentenceId] = useState<string | null>(null);
  const [activeReadingMode, setActiveReadingMode] = useState<ImmersiveReadingMode>("SELF_READ");
  const [modePanelOpen, setModePanelOpen] = useState(false);
  const [panel, setPanel] = useState<ReaderPanel>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackMode, setPlaybackMode] = useState<"FOLLOW_READ" | "LISTEN" | null>(null);
  const [readerNotice, setReaderNotice] = useState<string | null>(null);
  const [speechMessage, setSpeechMessage] = useState<string | null>(null);
  const [recordingMessage, setRecordingMessage] = useState<string | null>(null);
  const [recordingMode, setRecordingMode] = useState<RecordableReadingMode | null>(null);
  const [recordPanelMode, setRecordPanelMode] = useState<RecordableReadingMode>("SELF_READ");
  const [recordingDrafts, setRecordingDrafts] = useState<Partial<Record<RecordableReadingMode, RecordingResult>>>({});
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordingStartedAt, setRecordingStartedAt] = useState<number | null>(null);
  const [listenScope, setListenScope] = useState<"page" | "continuous" | null>(null);
  const articleRef = useRef<HTMLElement | null>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const ignoreTap = useRef(false);
  const noticeTimerRef = useRef<number | null>(null);
  const recordingProviderRef = useRef(new WebMediaRecorderProvider());
  const recordingSessionRef = useRef<RecordingSession | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const playbackPreferences = useRef(preferences);
  const localAudioRef = useRef<HTMLAudioElement | null>(null);
  const localAudioUrlRef = useRef<string | null>(null);
  const speechStartTimerRef = useRef<number | null>(null);
  const speechRunIdRef = useRef(0);
  const currentPage = pages[currentPageIndex] ?? pages[0]!;
  const chapter = chapters.find((item) => item.id === currentPage.chapterId) ?? chapters[0]!;
  const selectedIndex = currentPage.sentences.findIndex((sentence) => sentence.id === activeSentenceId);
  const activeSentenceIndex = activeReadingMode === "FOLLOW_READ" ? Math.max(0, selectedIndex) : selectedIndex;
  const chapterProgress = getChapterProgress(chapters, pages, currentPageIndex, progressPercent > 0);
  const displayMode = getDisplayMode(preferences);
  const nextOnRight = preferences.holding_hand !== "right";
  const goalSeconds = preferences.reminder_enabled && preferences.daily_goal_minutes !== "free"
    ? preferences.daily_goal_minutes * 60
    : null;
  const clock = useReadingClock(initialSeconds, goalSeconds, addActiveSeconds, () => {
    setPanel(null);
    stopSpeech(true);
    if (recordingMode) return;
    onTimeReached();
    navigator.vibrate?.([160, 100, 160]);
  });

  useLayoutEffect(() => {
    if (articleRef.current) articleRef.current.scrollTop = 0;
  }, [currentPage.id]);

  useLayoutEffect(() => {
    const article = articleRef.current;
    const line = article?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!article || !line) return;
    const area = article.getBoundingClientRect();
    const rect = line.getBoundingClientRect();
    if (rect.top < area.top || rect.bottom > area.bottom) {
      const inset = Math.max(8, (area.height - rect.height) / 2);
      article.scrollTop += rect.top - area.top - inset;
    }
  }, [activeSentenceIndex, currentPage.id, modePanelOpen, preferences, isPlaying]);

  useEffect(() => {
    return () => {
      speechRunIdRef.current += 1;
      clearLocalAudio();
      window.speechSynthesis?.cancel();
      utteranceRef.current = null;
      if (speechStartTimerRef.current) window.clearTimeout(speechStartTimerRef.current);
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      recordingSessionRef.current?.discard();
    };
  }, []);

  useEffect(() => {
    playbackPreferences.current = preferences;
    if (localAudioRef.current) applyAudioPlaybackRate(localAudioRef.current, preferences.playback_speed);
  }, [preferences]);

  useEffect(() => {
    if (!recordingStartedAt) return;
    const timer = window.setInterval(() => {
      setRecordingSeconds(Math.max(1, Math.floor((Date.now() - recordingStartedAt) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recordingStartedAt]);

  useEffect(() => {
    return () => {
      Object.values(recordingDrafts).forEach((draft) => {
        if (draft?.localUrl) URL.revokeObjectURL(draft.localUrl);
      });
    };
  }, [recordingDrafts]);

  function showReaderNotice(message: string) {
    setReaderNotice(message);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setReaderNotice(null), 1800);
  }

  function clearLocalAudio() {
    localAudioRef.current?.pause();
    localAudioRef.current = null;
    if (localAudioUrlRef.current?.startsWith("blob:")) {
      URL.revokeObjectURL(localAudioUrlRef.current);
    }
    localAudioUrlRef.current = null;
  }

  function stopSpeech(keepSentence = false) {
    speechRunIdRef.current += 1;
    clearLocalAudio();
    if (window.speechSynthesis?.speaking || window.speechSynthesis?.pending || utteranceRef.current) {
      window.speechSynthesis.cancel();
    }
    utteranceRef.current = null;
    if (speechStartTimerRef.current) {
      window.clearTimeout(speechStartTimerRef.current);
      speechStartTimerRef.current = null;
    }
    setIsPlaying(false);
    setPlaybackMode(null);
    if (!keepSentence) setActiveSentenceId(null);
    setListenScope(null);
  }

  function goToPage(nextPageIndex: number) {
    if (nextPageIndex < 0) {
      showReaderNotice("已经是第一页");
      return;
    }
    stopSpeech();
    setSpeechMessage(null);
    if (nextPageIndex >= pages.length) {
      onCompleteCycle();
      return;
    }
    onSavePosition(nextPageIndex);
  }

  function handleReaderClick(event: React.MouseEvent<HTMLElement>) {
    if (ignoreTap.current || (event.target as HTMLElement).closest("button, [data-reader-control]")) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - rect.left) / rect.width;
    if (ratio >= 1 / 3 && ratio <= 2 / 3) {
      setModePanelOpen(false);
      return;
    }
    goToPage(currentPageIndex + ((ratio > 0.5) === nextOnRight ? 1 : -1));
  }

  function handleTouchStart(event: React.TouchEvent<HTMLElement>) {
    const touch = event.touches[0];
    ignoreTap.current = false;
    touchStart.current = touch && event.touches.length === 1 && !(event.target as HTMLElement).closest("[data-reader-control]")
      ? { x: touch.clientX, y: touch.clientY }
      : null;
  }

  function handleTouchEnd(event: React.TouchEvent<HTMLElement>) {
    const start = touchStart.current;
    const end = event.changedTouches[0];
    touchStart.current = null;
    if (!start || !end) return;
    const dx = end.clientX - start.x;
    const dy = end.clientY - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 10) ignoreTap.current = true;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      goToPage(currentPageIndex + (dx < 0 ? 1 : -1));
    }
  }

  function playFromPage(
    follow = false,
    singlePage = false,
    startPageIndex = currentPageIndex,
    startSentenceIndex = 0,
    nextListenScope: "page" | "continuous" | null = null
  ) {
    if (typeof window === "undefined") {
      setIsPlaying(false);
      setPlaybackMode(null);
      return;
    }
    const synthesis = "speechSynthesis" in window ? window.speechSynthesis : null;
    const supportsBrowserSpeech = Boolean(synthesis && "SpeechSynthesisUtterance" in window);
    const hadActiveSpeech = Boolean(synthesis?.speaking || synthesis?.pending || utteranceRef.current);
    stopSpeech();
    const speechRunId = speechRunIdRef.current;
    setListenScope(nextListenScope);
    setPlaybackMode(follow ? "FOLLOW_READ" : "LISTEN");
    setSpeechMessage(null);
    let pageIndex = startPageIndex;
    let sentenceIndex = startSentenceIndex;

    const selectVoice = () => {
      return selectPreferredChineseVoice(window.speechSynthesis.getVoices(), playbackPreferences.current.voice_gender);
    };

    const speakUtterance = (utterance: SpeechSynthesisUtterance) => {
      if (speechRunIdRef.current !== speechRunId || !synthesis) return;
      synthesis.resume();
      synthesis.speak(utterance);
      window.setTimeout(() => {
        if (speechRunIdRef.current === speechRunId) synthesis.resume();
      }, 250);
    };

    const speakNext = (retryCount = 0) => {
      if (speechRunIdRef.current !== speechRunId) return;
      const page = pages[pageIndex];
      const sentence = page?.sentences[sentenceIndex];
      if (!page || !sentence) {
        setIsPlaying(false);
        setPlaybackMode(null);
        setActiveSentenceId(null);
        setListenScope(null);
        return;
      }
      if (retryCount === 0) onSavePosition(pageIndex, sentenceIndex);
      setActiveSentenceId(sentence.id);

      const finishSentence = () => {
        if (speechRunIdRef.current !== speechRunId) return;
        if (speechStartTimerRef.current) {
          window.clearTimeout(speechStartTimerRef.current);
          speechStartTimerRef.current = null;
        }
        utteranceRef.current = null;
        if (follow) {
          setIsPlaying(false);
          setPlaybackMode(null);
          return;
        }
        sentenceIndex += 1;
        if (sentenceIndex >= page.sentences.length) {
          if (singlePage) {
            setIsPlaying(false);
            setPlaybackMode(null);
            setActiveSentenceId(null);
            setListenScope(null);
            return;
          }
          pageIndex += 1;
          sentenceIndex = 0;
          if (pageIndex >= pages.length) {
            setIsPlaying(false);
            setPlaybackMode(null);
            setListenScope(null);
            onCompleteCycle();
            return;
          }
        }
        speakNext();
      };

      const staticAudioUrl = sentenceAudioUrl(sentence, playbackPreferences.current);
      if (retryCount === 0 && staticAudioUrl) {
        let handled = false;
        const handleAudioFailure = () => {
          if (handled) return;
          handled = true;
          if (speechRunIdRef.current !== speechRunId) return;
          clearLocalAudio();
          speakNext(1);
        };
        clearLocalAudio();
        const audio = new Audio(staticAudioUrl);
        localAudioRef.current = audio;
        localAudioUrlRef.current = staticAudioUrl;
        audio.preload = "auto";
        applyAudioPlaybackRate(audio, playbackPreferences.current.playback_speed);
        audio.onplaying = () => {
          if (speechRunIdRef.current !== speechRunId) return;
          setIsPlaying(true);
          setSpeechMessage(null);
        };
        audio.onended = () => {
          if (handled || speechRunIdRef.current !== speechRunId) return;
          handled = true;
          clearLocalAudio();
          finishSentence();
        };
        audio.onerror = handleAudioFailure;
        setIsPlaying(true);
        setSpeechMessage(null);
        audio.load();
        void audio.play().catch(handleAudioFailure);
        return;
      }

      if (!supportsBrowserSpeech) {
        setIsPlaying(false);
        setPlaybackMode(null);
        setActiveSentenceId(null);
        setListenScope(null);
        setSpeechMessage("这句暂时没有可播放音频，当前浏览器也没有可用朗读。");
        return;
      }

      const utterance = new SpeechSynthesisUtterance(sentence.text);
      utteranceRef.current = utterance;
      utterance.lang = "zh-CN";
      utterance.rate = Math.max(0.78, Math.min(1.08, playbackPreferences.current.playback_speed * 0.92));
      utterance.pitch = 1;
      utterance.volume = 1;
      const voice = retryCount === 0 ? selectVoice() : null;
      if (voice) utterance.voice = voice;
      utterance.onstart = () => {
        if (speechRunIdRef.current !== speechRunId) return;
        if (speechStartTimerRef.current) {
          window.clearTimeout(speechStartTimerRef.current);
          speechStartTimerRef.current = null;
        }
        setIsPlaying(true);
        setSpeechMessage(null);
      };
      utterance.onend = () => {
        finishSentence();
      };
      utterance.onerror = (event) => {
        if (speechRunIdRef.current !== speechRunId) return;
        if (speechStartTimerRef.current) {
          window.clearTimeout(speechStartTimerRef.current);
          speechStartTimerRef.current = null;
        }
        if (retryCount < 2) {
          utteranceRef.current = null;
          const retryDelay = event.error === "interrupted" || event.error === "canceled" ? 240 : 420;
          window.setTimeout(() => speakNext(retryCount + 1), retryDelay);
          return;
        }
        utteranceRef.current = null;
        setIsPlaying(false);
        setPlaybackMode(null);
        setActiveSentenceId(null);
        setListenScope(null);
        setSpeechMessage("当前浏览器没有成功启动内置朗读。建议换 Safari/Chrome，或改用预生成标准朗读音频。");
      };
      setIsPlaying(true);
      speakUtterance(utterance);
    };

    if (hadActiveSpeech) {
      window.setTimeout(() => speakNext(), 260);
    } else {
      speakNext();
    }
  }

  function advanceFollow() {
    if (activeSentenceIndex + 1 < currentPage.sentences.length) {
      playFromPage(true, true, currentPageIndex, activeSentenceIndex + 1);
    } else if (currentPageIndex + 1 < pages.length) {
      playFromPage(true, true, currentPageIndex + 1, 0);
    } else {
      showReaderNotice("已经读到这一遍末尾");
    }
  }

  function handleReadingModeClick(mode: ImmersiveReadingMode) {
    if (mode === activeReadingMode) {
      setModePanelOpen((open) => !open);
      return;
    }
    stopSpeech();
    setSpeechMessage(null);
    setActiveReadingMode(mode);
    setModePanelOpen(mode !== "SELF_READ");
  }

  async function startRecording(mode: RecordableReadingMode) {
    setRecordingMessage(null);
    if (recordingMode && recordingMode !== mode) {
      setRecordingMessage("请先结束当前记录。");
      return;
    }
    if (!recordingProviderRef.current.isSupported()) {
      setRecordingMessage("当前浏览器暂不支持录音。");
      return;
    }
    try {
      const existingDraft = recordingDrafts[mode];
      if (existingDraft?.localUrl) URL.revokeObjectURL(existingDraft.localUrl);
      setRecordingDrafts((current) => ({ ...current, [mode]: undefined }));
      const session = await recordingProviderRef.current.start();
      recordingSessionRef.current = session;
      setPanel(null);
      setRecordingMode(mode);
      setRecordingStartedAt(session.startedAt);
      setRecordingSeconds(1);
    } catch {
      setRecordingMessage("无法开启记录，请确认麦克风权限。");
    }
  }

  async function stopRecording() {
    const session = recordingSessionRef.current;
    if (!session) return;
    const mode = recordingMode;
    recordingSessionRef.current = null;
    setRecordingStartedAt(null);
    setRecordingMode(null);
    try {
      const result = await session.stop();
      if (mode) {
        setRecordingDrafts((current) => ({ ...current, [mode]: result }));
      }
      setRecordingSeconds(result.durationSeconds);
    } catch {
      setRecordingMessage("这次记录没有保存成功。");
    }
  }

  function deleteRecording(mode: RecordableReadingMode) {
    const draft = recordingDrafts[mode];
    if (draft?.localUrl) URL.revokeObjectURL(draft.localUrl);
    setRecordingDrafts((current) => ({ ...current, [mode]: undefined }));
    setRecordingMessage(null);
  }

  async function saveRecordingDraft(mode: RecordableReadingMode) {
    const draft = recordingDrafts[mode];
    if (!draft) return;
    try {
      const audioDataUrl = await blobToDataUrl(draft.blob);
      onSaveRecording({
        audioDataUrl,
        durationSeconds: draft.durationSeconds,
        mode,
        pageLabel: `${chapter.subtitle} · 第 ${currentPageIndex + 1} 页`
      });
      setPanel(null);
      showReaderNotice("录音已保存到历程");
    } catch {
      setRecordingMessage("录音保存失败，请稍后再试。");
    }
  }

  function renderRecordingControls(mode: RecordableReadingMode) {
    const isCurrentRecording = recordingMode === mode;
    const isBlockedByOtherRecording = Boolean(recordingMode && recordingMode !== mode);
    const draft = recordingDrafts[mode];
    return (
      <div className="rounded-lg border border-line bg-[#fffdf8] p-3">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-ink">记录声音</p>
            <p className="mt-1 text-xs text-muted">只保存本次声音，不做评分。</p>
          </div>
          <button
            className={clsx(
              "h-11 min-w-[92px] rounded-full border px-4 text-sm transition disabled:opacity-50",
              isCurrentRecording ? "border-moss bg-moss/90 text-white" : "border-line text-moss"
            )}
            disabled={isBlockedByOtherRecording}
            onClick={() => {
              if (isCurrentRecording) {
                void stopRecording();
              } else {
                void startRecording(mode);
              }
            }}
            type="button"
          >
            {isCurrentRecording ? "结束" : "开启"}
          </button>
        </div>
        {isCurrentRecording ? (
          <p className="mt-3 flex items-center gap-2 text-sm text-moss">
            <span className="size-2 rounded-full bg-moss" />
            记录中 {formatClock(recordingSeconds)}
          </p>
        ) : null}
        {draft ? (
          <div className="mt-3 space-y-3 rounded-lg bg-[#f5f2ea] p-3">
            <audio className="w-full" controls src={draft.localUrl} />
            <p className="text-xs text-muted">{recordingModeLabel(mode)}录音 · {formatClock(draft.durationSeconds)}</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                className="h-10 rounded-lg border border-line text-sm text-moss"
                onClick={() => void saveRecordingDraft(mode)}
                type="button"
              >
                保存
              </button>
              <button className="h-10 rounded-lg border border-line text-sm text-muted" onClick={() => deleteRecording(mode)} type="button">
                删除
              </button>
            </div>
          </div>
        ) : null}
        {recordingMessage ? <p className="mt-2 text-sm leading-6 text-muted">{recordingMessage}</p> : null}
      </div>
    );
  }

  const readingModes: Array<{ icon: ReactNode; label: string; mode: ImmersiveReadingMode }> = [
    { icon: <BookOpen size={17} />, label: "自读", mode: "SELF_READ" },
    { icon: <Mic size={17} />, label: "跟读", mode: "FOLLOW_READ" },
    { icon: <Headphones size={17} />, label: "听诵", mode: "LISTEN" }
  ];
  const followPlaying = playbackMode === "FOLLOW_READ" && isPlaying;
  function openRecordingPanel() {
    setRecordPanelMode(recordingMode ?? (activeReadingMode === "FOLLOW_READ" ? "FOLLOW_READ" : "SELF_READ"));
    setPanel("record");
  }
  const buttonClass = "flex h-11 min-w-0 items-center justify-center gap-1 rounded-xl border border-line bg-card px-2 text-sm text-moss";
  const closePanel = () => setPanel(null);

  function renderPageButton(side: "left" | "right") {
    const forward = nextOnRight === (side === "right");
    return (
      <button
        aria-label={forward ? "下一页" : "上一页"}
        className="flex h-10 items-center gap-0.5 px-1 text-moss disabled:opacity-40"
        disabled={!forward && currentPageIndex === 0}
        onClick={() => goToPage(currentPageIndex + (forward ? 1 : -1))}
        type="button"
      >
        {side === "left" && <ChevronLeft size={15} />}
        {forward ? "下页" : "上页"}
        {side === "right" && <ChevronRight size={15} />}
      </button>
    );
  }

  return (
    <section className="flex h-full min-h-0 flex-col bg-paper pb-[max(0.625rem,env(safe-area-inset-bottom))] pt-2">
      <header className="grid shrink-0 grid-cols-[76px_1fr_88px] items-center gap-1 px-3 text-sm text-muted sm:px-6">
        <button className="flex h-11 items-center gap-1" onClick={onBack} type="button">
          <ChevronLeft size={18} />
          退出
        </button>
        <div className="min-w-0 text-center">
          <p className="truncate text-base font-medium text-ink">{classic.title} · {chapter.subtitle}</p>
          <p className="mt-1 text-xs">第 {currentCycleNo} 遍 · {progressPercent}%</p>
        </div>
        <div className="flex justify-end">
          <button
            aria-label="文字设置"
            className="grid size-11 place-items-center text-moss"
            onClick={() => setPanel("text")}
            type="button"
          >
            <span className="text-base font-semibold">Aa</span>
          </button>
          <button
            aria-label="目录"
            className="grid size-11 place-items-center text-moss"
            onClick={() => setPanel("toc")}
            type="button"
          >
            <List size={20} />
          </button>
        </div>
      </header>

      <article
        aria-label="诵读原文"
        className="flex min-h-0 flex-1 touch-pan-y flex-col overflow-y-auto overscroll-contain px-4 sm:px-8"
        onClick={handleReaderClick}
        onTouchCancel={() => { touchStart.current = null; }}
        onTouchEnd={handleTouchEnd}
        onTouchStart={handleTouchStart}
        ref={articleRef}
      >
        <div className={clsx("my-auto w-full shrink-0 py-3", rehearsal && "reader-poem")}>
          <PinyinText
            activeSentenceIndex={activeSentenceIndex}
            fontSize={preferences.font_size}
            key={currentPage.id}
            lineSpacing={preferences.line_spacing}
            mode={displayMode}
            sentences={currentPage.sentences}
            variant="immersive"
          />
        </div>
      </article>

      <footer className="shrink-0 px-3 text-xs text-muted sm:px-6">
        <div className="h-px bg-line">
          <div className="h-px bg-moss/60" style={{ minWidth: progressPercent > 0 ? 14 : 0, width: `${progressPercent}%` }} />
        </div>
        <div className="flex items-center justify-between gap-1 tabular-nums">
          {renderPageButton("left")}
          <span>{currentPageIndex + 1} / {pages.length}</span>
          {goalSeconds !== null && clock.seconds < goalSeconds ? (
            <span className="flex items-center gap-1 text-moss" role="timer">
              <Bell size={13} />剩余 {formatClock(goalSeconds - clock.seconds)}
            </span>
          ) : (
            <span role="timer">本次 {formatClock(clock.seconds)}</span>
          )}
          <span className="hidden min-[375px]:inline">今日 {formatActiveDuration(todayActiveSeconds)}</span>
          {renderPageButton("right")}
        </div>
        <div className="flex items-center gap-1">
          <div className="grid flex-1 grid-cols-3 rounded-full border border-line bg-card p-1 shadow-sm">
            {readingModes.map((item) => (
              <button
                aria-pressed={activeReadingMode === item.mode}
                className={clsx(
                  "flex h-10 min-w-0 items-center justify-center gap-1 rounded-full text-sm transition",
                  activeReadingMode === item.mode ? "bg-moss/90 text-white" : "text-moss"
                )}
                key={item.mode}
                onClick={() => handleReadingModeClick(item.mode)}
                type="button"
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>
          <button
            aria-expanded={modePanelOpen}
            className="flex h-11 items-center gap-0.5 px-1 text-moss"
            onClick={() => setModePanelOpen((open) => !open)}
            type="button"
          >
            {modePanelOpen ? <>收起 <ChevronDown size={15} /></> : <>展开 <ChevronUp size={15} /></>}
          </button>
        </div>
        {modePanelOpen && (
          <div className="mt-2 flex items-center gap-1.5">
            {activeReadingMode === "SELF_READ" ? (
              <span className="flex-1 pl-2">点{nextOnRight ? "右" : "左"}侧翻到下一页，点中间收起</span>
            ) : activeReadingMode === "FOLLOW_READ" ? (
              <>
                <button
                  className={clsx(buttonClass, "flex-1")}
                  onClick={() => {
                    if (followPlaying) {
                      stopSpeech(true);
                    } else {
                      playFromPage(true, true, currentPageIndex, activeSentenceIndex);
                    }
                  }}
                  type="button"
                >
                  {followPlaying ? <Square size={14} /> : <Play size={16} />}
                  {followPlaying ? "停止" : activeSentenceId ? "再听本句" : "开始跟读"}
                </button>
                <button className={clsx(buttonClass, "flex-1")} onClick={advanceFollow} type="button">
                  下一句 <ChevronRight size={16} />
                </button>
              </>
            ) : (
              <>
                {(["page", "continuous"] as const).map((scope) => {
                  const playing = listenScope === scope;
                  return (
                    <button
                      className={clsx(buttonClass, "flex-1")}
                      key={scope}
                      onClick={() => playing ? stopSpeech() : playFromPage(false, scope === "page", currentPageIndex, 0, scope)}
                      type="button"
                    >
                      {playing ? <Square size={14} /> : <Play size={16} />}
                      {playing ? "停止播放" : scope === "page" ? "只听当前页" : "连续听"}
                    </button>
                  );
                })}
              </>
            )}
            {activeReadingMode !== "LISTEN" && !recordingMode && (
              <button aria-label="记录声音" className={clsx(buttonClass, "min-w-11")} onClick={openRecordingPanel} type="button">
                <Mic size={17} />{activeReadingMode === "SELF_READ" && "录音"}
              </button>
            )}
            {activeReadingMode !== "SELF_READ" && (
              <button aria-label="语速和声音设置" className={clsx(buttonClass, "w-11")} onClick={() => setPanel("sound")} type="button">
                <SlidersHorizontal size={17} />
              </button>
            )}
          </div>
        )}
        {recordingMode && (
          <button className="mt-1 flex h-9 w-full items-center justify-center gap-2 text-moss" onClick={openRecordingPanel} type="button">
            <span className="size-2 rounded-full bg-red-500" /> 录音中 {formatClock(recordingSeconds)} · 管理录音
          </button>
        )}
        {speechMessage && <p className="mt-1 leading-5" role="status">{speechMessage}</p>}
      </footer>

      {readerNotice && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-40 mx-auto w-fit rounded-full border border-line bg-card px-4 py-2 text-sm text-moss shadow-calm" role="status">
          {readerNotice}
        </div>
      )}

      {panel === "text" && (
        <ReaderDialog title="阅读设置" onClose={closePanel}>
          <ReaderOptionGrid
            label="拼音"
            onChange={(value) => updatePreferences({ pinyin_mode: value as PinyinMode })}
            options={[["pinyin", "开"], ["original", "关"]]}
            value={displayMode}
          />
          <ReaderOptionGrid
            label="字号"
            onChange={(value) => updatePreferences({ font_size: value as UserPreferences["font_size"] })}
            options={[["small", "小"], ["comfortable", "舒适"], ["large", "大"]]}
            value={preferences.font_size === "extra" ? "large" : preferences.font_size}
          />
          <ReaderOptionGrid
            label="行距"
            onChange={(value) => updatePreferences({ line_spacing: value as UserPreferences["line_spacing"] })}
            options={[["compact", "紧凑"], ["comfortable", "舒适"], ["wide", "宽松"]]}
            value={preferences.line_spacing}
          />
          <ReaderOptionGrid
            label="持机习惯 · 下一页"
            onChange={(value) => updatePreferences({ holding_hand: value as UserPreferences["holding_hand"] })}
            options={handChoices}
            value={preferences.holding_hand}
          />
          <button className="h-11 w-full rounded-xl bg-moss/90 text-sm text-white" onClick={closePanel} type="button">
            完成
          </button>
        </ReaderDialog>
      )}
      {panel === "toc" && (
        <ReaderDialog title="目录" onClose={closePanel}>
          {chapters.map((item, index) => {
            const targetPageIndex = pages.findIndex((page) => page.chapterId === item.id);
            const isCurrent = item.id === chapter.id;
            return (
              <button
                className="flex h-12 w-full items-center justify-between rounded-lg border border-line px-4 text-left text-sm"
                key={item.id}
                onClick={() => {
                  stopSpeech();
                  if (targetPageIndex >= 0) onJumpToPage(targetPageIndex);
                  closePanel();
                }}
                type="button"
              >
                <span className={isCurrent ? "text-moss" : "text-ink"}>{item.subtitle}</span>
                <span className="text-muted">{isCurrent ? "当前" : `${chapterProgress[index] ?? 0}%`}</span>
              </button>
            );
          })}
        </ReaderDialog>
      )}
      {panel === "sound" && (
        <ReaderDialog title="语速和声音" onClose={closePanel}>
          <ReaderOptionGrid
            label="语速"
            onChange={(value) => updatePreferences({ playback_speed: Number(value) as UserPreferences["playback_speed"] })}
            options={[["0.8", "0.8x"], ["1", "1.0x"], ["1.2", "1.2x"]]}
            value={String(preferences.playback_speed)}
          />
          <ReaderOptionGrid
            label="声音"
            onChange={(value) => updatePreferences({ voice_gender: value as UserPreferences["voice_gender"] })}
            options={[["male", "男声"], ["female", "女声"]]}
            value={preferences.voice_gender}
          />
          <button className="h-11 w-full rounded-xl bg-moss/90 text-sm text-white" onClick={closePanel} type="button">
            完成
          </button>
        </ReaderDialog>
      )}
      {panel === "record" && (
        <ReaderDialog title={`${recordingModeLabel(recordPanelMode)}录音`} onClose={closePanel}>
          {renderRecordingControls(recordPanelMode)}
        </ReaderDialog>
      )}
      {clock.noticeOpen && (
        <ReaderDialog title="本次时间到了" onClose={clock.dismiss} reminder>
          <p className="text-sm leading-6 text-muted">
            本次已诵读 {preferences.daily_goal_minutes} 分钟。{recordingMode ? "录音仍在继续，请先结束并保存录音。" : "可以继续读，也可以停在这里。"}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button className={buttonClass} onClick={clock.dismiss} type="button">继续诵读</button>
            <button
              className="h-11 rounded-xl bg-moss/90 text-sm text-white"
              onClick={() => {
                if (recordingMode) {
                  clock.dismiss();
                  openRecordingPanel();
                } else {
                  onBack();
                }
              }}
              type="button"
            >
              {recordingMode ? "管理录音" : "结束本次"}
            </button>
          </div>
        </ReaderDialog>
      )}
    </section>
  );
}

function ReaderOptionGrid({
  label,
  onChange,
  options,
  value
}: {
  label: string;
  onChange: (value: string) => void;
  options: Array<[string, string]>;
  value: string;
}) {
  return (
    <div>
      <p className="mb-2 text-xs text-muted">{label}</p>
      <div className={clsx("grid gap-1 rounded-lg border border-line bg-[#fffdf8] p-1", options.length === 2 ? "grid-cols-2" : "grid-cols-3")}>
        {options.map(([optionValue, optionLabel]) => (
          <button
            className={clsx("h-10 rounded-md text-sm", value === optionValue ? "bg-moss/90 text-white" : "text-muted")}
            aria-pressed={value === optionValue}
            key={optionValue}
            onClick={() => onChange(optionValue)}
            type="button"
          >
            {optionLabel}
          </button>
        ))}
      </div>
    </div>
  );
}

function formatClock(seconds: number) {
  const minutes = Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0");
  const rest = Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0");
  return `${minutes}:${rest}`;
}

function CycleCompleteScreen({
  classic,
  cycle,
  onContinue,
  onExit
}: {
  classic: Classic;
  cycle: ReadingCycle;
  onContinue: () => void;
  onExit: () => void;
}) {
  return (
    <section className="flex min-h-screen flex-col justify-center">
      <div className="rounded-lg border border-line bg-card p-6 text-center shadow-calm">
        <p className="text-sm text-muted">{classic.title}</p>
        <h2 className="mt-3 text-2xl font-semibold">这一轮 · 读到末尾</h2>
        <p className="mt-5 font-classic text-xl leading-9">读完不是结束，只是再次相遇的开始。</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button className="h-12 rounded-lg border border-line text-moss" onClick={onExit}>
            今天先读到这里
          </button>
          <button className="h-12 rounded-lg bg-moss/90 text-white" onClick={onContinue}>
            开始第 {cycle.cycle_no + 1} 遍
          </button>
        </div>
      </div>
    </section>
  );
}

function ClassicView({
  activeClassics,
  chapterProgress,
  chapters,
  classic,
  currentChapter,
  currentChapterId,
  currentCycleNo,
  fullReadCount,
  onJumpChapter,
  onStart,
  onSwitchClassic,
  progressPercent
}: {
  activeClassics: Classic[];
  chapterProgress: number[];
  chapters: Chapter[];
  classic: Classic;
  currentChapter: Chapter;
  currentChapterId: string;
  currentCycleNo: number;
  fullReadCount: number;
  onJumpChapter: (chapterId: string) => void;
  onStart: () => void;
  onSwitchClassic: (classicId: string) => void;
  progressPercent: number;
}) {
  return (
    <section className="space-y-4">
      <div className="rounded-lg border border-line bg-card p-5">
        <p className="mb-3 text-sm text-muted">选择经典</p>
        <div className="grid grid-cols-2 gap-3">
          {activeClassics.map((item) => {
            const isCurrent = item.id === classic.id;
            return (
              <button
                className={clsx(
                  "min-h-16 rounded-lg border px-4 py-3 text-left transition",
                  isCurrent ? "border-moss bg-[#eef1ea] text-moss" : "border-line bg-[#fffdf8] text-ink"
                )}
                key={item.id}
                onClick={() => onSwitchClassic(item.id)}
                type="button"
              >
                <span className="block font-medium">{item.title}</span>
                <span className="mt-1 block text-xs text-muted">{isCurrent ? "当前诵读" : `${item.dynasty} · ${item.author}`}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-lg border border-line bg-card p-5">
        <p className="text-sm text-muted">正在诵读</p>
        <h2 className="mt-2 text-2xl font-semibold">{classic.title}</h2>
        <p className="mt-3 leading-8 text-ink/85">{classic.intro}</p>
        <p className="mt-3 border-l-2 border-moss/25 pl-3 text-sm leading-6 text-muted">{classic.description}</p>
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-5">
          <Metric label="当前" value={currentChapter.subtitle} />
          <Metric label={`第 ${currentCycleNo} 遍`} value={`${progressPercent}%`} />
        </div>
        <button className="mt-5 h-12 w-full rounded-lg bg-moss/90 text-white" onClick={onStart}>
          继续诵读
        </button>
        {fullReadCount > 0 ? <p className="mt-3 text-center text-sm text-muted">已完整诵读 {fullReadCount} 遍</p> : null}
      </div>

      <div className="rounded-lg border border-line bg-card p-5">
        <p className="mb-3 text-sm text-muted">章节目录</p>
        <div className="space-y-2">
          {chapters.map((chapter, index) => {
            const isCurrent = chapter.id === currentChapterId;
            const displayProgress = isCurrent ? progressPercent : (chapterProgress[index] ?? 0);
            return (
              <button
                className="flex h-12 w-full items-center justify-between rounded-lg border border-line px-4 text-left"
                key={chapter.id}
                onClick={() => onJumpChapter(chapter.id)}
              >
                <span>
                  {chapter.subtitle}
                  {isCurrent ? <span className="ml-2 text-xs text-moss">当前</span> : null}
                </span>
                <span className="flex items-center gap-2 text-sm text-muted">
                  {displayProgress}%
                  <ChevronRight size={17} />
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-xs leading-5 text-muted">从目录跳读不会计入完整整本遍数。</p>
      </div>

      {comingSoonClassics.length > 0 && (
        <div className="rounded-lg border border-line bg-card p-5">
          <p className="mb-3 text-sm text-muted">即将开放</p>
          <div className="grid grid-cols-2 gap-3">
            {comingSoonClassics.map((title) => (
              <div className="rounded-lg border border-line px-4 py-3 text-muted" key={title}>
                {title}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function JourneyView({
  chapterProgress,
  chapters,
  classic,
  currentChapterId,
  cycles,
  currentCycleNo,
  dailyActiveSeconds,
  dailyReadingSessions,
  progressPercent,
  fullReadCount,
  savedRecordings,
  companionDays,
  streakDays,
  totalActiveSeconds
}: {
  chapterProgress: number[];
  chapters: Chapter[];
  classic: Classic;
  currentChapterId: string;
  cycles: ReadingCycle[];
  currentCycleNo: number;
  dailyActiveSeconds: Record<string, number>;
  dailyReadingSessions: DailyReadingSession[];
  progressPercent: number;
  fullReadCount: number;
  savedRecordings: SavedRecording[];
  companionDays: number;
  streakDays: number;
  totalActiveSeconds: number;
}) {
  const dailyRecords = getDailyRecords(dailyActiveSeconds);
  const [expandedDate, setExpandedDate] = useState<string | null>(dailyRecords[0]?.date ?? null);
  const sessionsForExpandedDate = dailyReadingSessions.filter((session) => session.date === expandedDate);

  return (
    <section className="space-y-4">
      <div className="rounded-lg border border-line bg-card p-5">
        <p className="text-sm text-muted">{classic.title} · 当前这一遍</p>
        <p className="mt-2 text-3xl font-semibold">第 {currentCycleNo} 遍 · {progressPercent}%</p>
        <div className="mt-4 h-1.5 rounded-full bg-[#e9e7df]">
          <div className="h-1.5 rounded-full bg-moss" style={{ width: `${progressPercent}%` }} />
        </div>
      </div>

      <div className="rounded-lg border border-line bg-card p-5">
        <p className="text-sm text-muted">长期历程</p>
        <p className="mt-2 text-3xl font-semibold">同行 {companionDays} 天</p>
        <div className="mt-5 grid grid-cols-3 gap-3">
          <Metric label="累计相伴" value={formatActiveDuration(totalActiveSeconds)} />
          <Metric label="完整诵读" value={fullReadCount > 0 ? `${fullReadCount}遍` : "进行中"} />
          <Metric label="连续" value={`${streakDays}天`} />
        </div>
      </div>

      <div className="rounded-lg border border-line bg-card p-5">
        <h2 className="font-medium">每日相伴</h2>
        {dailyRecords.length ? (
          <div className="mt-4 space-y-2">
            {dailyRecords.slice(0, 14).map((record) => (
              <div className="rounded-lg border border-line bg-[#fffdf8]" key={record.date}>
                <button
                  className="flex min-h-11 w-full items-center justify-between px-4 text-left text-sm"
                  onClick={() => setExpandedDate((current) => (current === record.date ? null : record.date))}
                  type="button"
                >
                  <span>{formatDailyRecordDate(record.date)}</span>
                  <span className="font-medium text-ink">共 {formatReadingMinutes(record.seconds)}</span>
                </button>
                {expandedDate === record.date ? (
                  <div className="space-y-2 border-t border-line px-4 py-3 text-sm text-muted">
                    {sessionsForExpandedDate.length ? (
                      sessionsForExpandedDate.map((session) => (
                        <div className="flex items-center justify-between" key={session.id}>
                          <span>
                            {formatTimeOfDay(session.startedAt)} - {formatTimeOfDay(session.endedAt)}
                          </span>
                          <span>{formatReadingMinutes(session.durationSeconds)}</span>
                        </div>
                      ))
                    ) : (
                      <p>暂无分段记录。</p>
                    )}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 leading-7 text-muted">还没有每日记录。开始诵读后，这里会留下日期和相伴时间。</p>
        )}
      </div>

      <div className="rounded-lg border border-line bg-card p-5">
        <h2 className="font-medium">朗读录音</h2>
        {savedRecordings.length ? (
          <div className="mt-4 space-y-3">
            {savedRecordings.slice(0, 10).map((recording) => (
              <div className="rounded-lg border border-line bg-[#fffdf8] p-3" key={recording.id}>
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="font-medium text-ink">{recordingModeLabel(recording.mode)} · {formatClock(recording.durationSeconds)}</span>
                  <span className="text-muted">{formatDailyRecordDate(getDateKey(new Date(recording.createdAt)))}</span>
                </div>
                <p className="mb-2 text-xs text-muted">{recording.pageLabel}</p>
                <audio className="w-full" controls src={recording.audioDataUrl} />
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 leading-7 text-muted">还没有保存的录音。自读或跟读时录完并点击保存后，会出现在这里。</p>
        )}
      </div>

      <div className="rounded-lg border border-line bg-card p-5">
        <h2 className="font-medium">章节进度</h2>
        <div className="mt-4 space-y-4">
          {chapters.map((chapter, index) => {
            const displayProgress = chapter.id === currentChapterId ? progressPercent : (chapterProgress[index] ?? 0);
            return (
              <div key={chapter.id}>
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span>{chapter.subtitle}</span>
                  <span className="text-muted">{displayProgress}%</span>
                </div>
                <div className="h-2 rounded-full bg-[#e9e7df]">
                  <div className="h-2 rounded-full bg-moss" style={{ width: `${displayProgress}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-lg border border-line bg-card p-5">
        <h2 className="font-medium">历次完整诵读</h2>
        <div className="mt-4 space-y-2">
          {cycles
            .slice()
            .sort((a, b) => a.cycle_no - b.cycle_no)
            .map((cycle) => (
              <div className="flex items-center justify-between rounded-lg border border-line bg-[#fffdf8] p-3 text-sm" key={cycle.id}>
                <span>第 {cycle.cycle_no} 遍</span>
                <span className="text-muted">
                  {cycle.completed ? `${new Date(cycle.completed_at ?? "").toLocaleDateString("zh-CN")}完成` : `进行中 ${cycle.progress_percent}%`}
                </span>
              </div>
            ))}
        </div>
      </div>
    </section>
  );
}

function FocusReadingView({
  classicId,
  onBack,
  onRepeat,
  progress,
  sectionId
}: {
  classicId: string;
  onBack: () => void;
  onRepeat: () => void;
  progress: SectionProgress;
  sectionId: string;
}) {
  const bundle = getSectionBundle(sectionId, classicId);
  return (
    <section className="min-h-screen pb-6">
      <button className="mb-4 flex h-11 items-center gap-1 text-muted" onClick={onBack}>
        <ChevronLeft size={18} />
        回到诵读
      </button>
      <div className="rounded-lg border border-line bg-card p-5">
        <p className="text-sm text-muted">重点熟读</p>
        <h2 className="mt-2 text-xl font-semibold">
          {bundle.chapter?.subtitle} · 第 {bundle.section.section_no} 段
        </h2>
        <p className="mt-2 text-sm text-muted">熟读 {progress.total_repeat_count} 遍 · {progress.mastery}</p>
      </div>
      <article className="mt-4 rounded-lg border border-line/60 bg-[#fffdf8]/80 p-5">
        <PinyinText mode="pinyin" sentences={bundle.sentences} />
      </article>
      <button className="mt-4 h-12 w-full rounded-lg bg-moss/90 text-white" onClick={onRepeat}>
        这一遍读完
      </button>
    </section>
  );
}

function MineView({
  classic,
  displayName,
  feedbackUrl,
  focusCount,
  onClearHistory,
  onOpenLatestFocus,
  onUpdateDisplayName,
  preferences,
  companionDays,
  totalActiveSeconds,
  updatePreferences
}: {
  classic: Classic;
  displayName: string;
  feedbackUrl: string;
  focusCount: number;
  onClearHistory: () => void;
  onOpenLatestFocus: () => void;
  onUpdateDisplayName: (displayName: string) => void;
  preferences: UserPreferences;
  companionDays: number;
  totalActiveSeconds: number;
  updatePreferences: (next: Partial<UserPreferences>) => void;
}) {
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [historyNotice, setHistoryNotice] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(displayName);

  useEffect(() => {
    setDraftName(displayName);
  }, [displayName]);

  function handleClearHistory() {
    const confirmed = window.confirm("确定清空所有诵读历史吗？文字、拼音、语速等阅读设置会保留。");
    if (!confirmed) return;
    onClearHistory();
    setHistoryNotice("历史记录已清空");
    window.setTimeout(() => setHistoryNotice(null), 2200);
  }

  function saveDisplayName() {
    const nextName = draftName.trim() || "静读者";
    onUpdateDisplayName(nextName);
    setEditingName(false);
  }

  return (
    <section className="space-y-4">
      <div className="rounded-lg border border-line bg-card p-5">
        <div className="flex items-center gap-4">
          <div className="grid size-14 place-items-center rounded-full bg-[#eef1ea] text-moss">
            <UserRound size={24} />
          </div>
          <div className="min-w-0 flex-1">
            {editingName ? (
              <div className="flex items-center gap-2">
                <input
                  autoFocus
                  className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-[#fffdf8] px-3 text-lg font-semibold text-ink outline-none"
                  maxLength={12}
                  onChange={(event) => setDraftName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") saveDisplayName();
                    if (event.key === "Escape") {
                      setDraftName(displayName);
                      setEditingName(false);
                    }
                  }}
                  value={draftName}
                />
                <button className="h-11 rounded-lg bg-moss/90 px-3 text-sm text-white" onClick={saveDisplayName} type="button">
                  保存
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <h2 className="truncate text-xl font-semibold">{displayName}</h2>
                <button
                  aria-label="编辑名字"
                  className="grid size-10 shrink-0 place-items-center rounded-full text-moss"
                  onClick={() => setEditingName(true)}
                  type="button"
                >
                  <Edit size={17} />
                </button>
              </div>
            )}
            <p className="text-sm text-muted">与经典同行 {companionDays} 天</p>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-line bg-card p-5">
        <h2 className="font-medium">我的诵读</h2>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Metric label="当前经典" value={classic.title} />
          <button
            className="rounded-lg border border-line bg-card p-4 text-left disabled:opacity-60"
            disabled={focusCount === 0}
            onClick={onOpenLatestFocus}
          >
            <p className="text-xs text-muted">重点熟读</p>
            <p className="mt-1 text-lg font-semibold">{focusCount > 0 ? `${focusCount}段` : "暂无"}</p>
          </button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Metric label="累计相伴" value={formatActiveDuration(totalActiveSeconds)} />
          <Metric label="今日门槛" value="1分钟即算回来" />
        </div>
      </div>

      <div className="space-y-3 rounded-lg border border-line bg-card p-5">
        <button
          aria-expanded={settingsOpen}
          className="flex w-full items-center justify-between font-medium"
          onClick={() => setSettingsOpen(!settingsOpen)}
          type="button"
        >
          阅读设置
          <span className="flex items-center gap-1 text-sm text-moss">
            {settingsOpen ? <>收起 <ChevronUp size={16} /></> : <>展开 <ChevronDown size={16} /></>}
          </span>
        </button>
        {settingsOpen && (
          <div className="space-y-3">
            <SelectRow
              label="本次相伴时间"
              onChange={(value) => chooseGoal(value, preferences, updatePreferences)}
              options={goalChoices.some(([value]) => value === String(preferences.daily_goal_minutes))
                ? goalChoices
                : [[String(preferences.daily_goal_minutes), `${preferences.daily_goal_minutes}分钟`], ...goalChoices]}
              value={String(preferences.daily_goal_minutes)}
            />
            <SelectRow
              label="翻页习惯"
              onChange={(value) => updatePreferences({ holding_hand: value as UserPreferences["holding_hand"] })}
              options={handChoices}
              value={preferences.holding_hand}
            />
            <SelectRow
              label="拼音"
              onChange={(value) => updatePreferences({ pinyin_mode: value as PinyinMode })}
              options={[
                ["pinyin", "显示"],
                ["original", "隐藏"]
              ]}
              value={getDisplayMode(preferences)}
            />
            <SelectRow
              label="字号"
              onChange={(value) => updatePreferences({ font_size: value as UserPreferences["font_size"] })}
              options={[
                ["small", "小"],
                ["comfortable", "舒适"],
                ["large", "大"]
              ]}
              value={preferences.font_size === "extra" ? "large" : preferences.font_size}
            />
            <SelectRow
              label="行距"
              onChange={(value) => updatePreferences({ line_spacing: value as UserPreferences["line_spacing"] })}
              options={[
                ["compact", "紧凑"],
                ["comfortable", "舒适"],
                ["wide", "宽松"]
              ]}
              value={preferences.line_spacing}
            />
            <SelectRow
              label="播放语速"
              onChange={(value) => updatePreferences({ playback_speed: Number(value) as 0.8 | 1 | 1.2 })}
              options={[
                ["0.8", "0.8x"],
                ["1", "1.0x"],
                ["1.2", "1.2x"]
              ]}
              value={String(preferences.playback_speed)}
            />
            <SelectRow
              label="朗读声音"
              onChange={(value) => updatePreferences({ voice_gender: value as UserPreferences["voice_gender"] })}
              options={[
                ["male", "男声"],
                ["female", "女声"]
              ]}
              value={preferences.voice_gender}
            />
            <ToggleRow
              checked={preferences.theme === "dark"}
              label="深色模式"
              onChange={(checked) => updatePreferences({ theme: checked ? "dark" : "light" })}
            />
            <ToggleRow
              checked={preferences.daily_goal_minutes !== "free" && preferences.reminder_enabled}
              label="到时提醒"
              onChange={(checked) => {
                if (checked && preferences.daily_goal_minutes === "free") {
                  chooseGoal("custom", preferences, updatePreferences);
                } else {
                  updatePreferences({ reminder_enabled: checked });
                }
              }}
            />
            <p className="rounded-lg bg-[#f5f2ea] px-4 py-3 text-sm leading-6 text-muted">
              选择时长会开启提醒。切到后台暂停，接着读下一遍会延续计时。退出后再进入，从头计时。
            </p>
            <button className="h-11 w-full rounded-lg border border-line text-sm text-moss" onClick={() => setSettingsOpen(false)} type="button">
              收起阅读设置
            </button>
          </div>
        )}
      </div>

      <div className="rounded-lg border border-line bg-card p-5">
        <h2 className="font-medium">关于经典内化</h2>
        <p className="mt-3 leading-7 text-muted">
          它不是电子书阅读器，也不承诺读多少遍一定得到某种结果。它只帮助你一次又一次把经典读熟，让理解在时间与经历中自然发生。
        </p>
      </div>

      {feedbackUrl && (
        <div className="rounded-lg border border-line bg-card p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="font-medium">反馈建议</h2>
              <p className="mt-2 leading-7 text-muted">遇到音频、拼音、页面显示或使用体验问题，可以把建议发给我们。</p>
            </div>
            <MessageCircle className="mt-1 shrink-0 text-moss" size={22} />
          </div>
          <a
            className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-moss/90 px-4 text-sm font-medium text-white transition hover:bg-[#526459]"
            href={feedbackUrl}
            rel="noreferrer"
            target="_blank"
          >
            <MessageCircle size={17} />
            填写反馈建议
          </a>
        </div>
      )}

      <div className="rounded-lg border border-line bg-card p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-medium">历史记录</h2>
            <p className="mt-2 leading-7 text-muted">清空诵读进度、重点熟读和时间记录，阅读设置会保留。</p>
          </div>
          {historyNotice && <span className="shrink-0 text-sm text-moss">{historyNotice}</span>}
        </div>
        <button
          className="mt-4 h-11 w-full rounded-lg border border-[#d7c8bd] bg-[#fffdf8] px-4 text-sm font-medium text-[#9a5c4d] transition hover:bg-[#fbf3ec]"
          onClick={handleClearHistory}
        >
          一键清空历史记录
        </button>
      </div>
    </section>
  );
}

function FeedbackLink({ compact = false }: { compact?: boolean }) {
  return (
    <a
      aria-label="填写反馈建议"
      className={clsx(
        "shrink-0 items-center justify-center gap-2 rounded-full border border-line bg-card/95 font-medium text-moss shadow-sm transition hover:bg-[#eef1ea]",
        compact ? "grid size-11 sm:flex sm:w-auto sm:px-4 sm:text-sm" : "flex h-11 px-4 text-sm"
      )}
      href={FEEDBACK_FORM_URL}
      rel="noreferrer"
      target="_blank"
    >
      <MessageCircle size={18} />
      {compact ? <span className="hidden sm:inline">反馈</span> : <span>反馈</span>}
    </a>
  );
}

function BottomNav({ activeTab, setActiveTab }: { activeTab: MainTab; setActiveTab: (tab: MainTab) => void }) {
  const items: Array<{ tab: MainTab; label: string; icon: ReactNode }> = [
    { tab: "today", label: "今日", icon: <Home size={20} /> },
    { tab: "classic", label: "经典", icon: <Library size={20} /> },
    { tab: "journey", label: "历程", icon: <TrendingUp size={20} /> },
    { tab: "mine", label: "我的", icon: <UserRound size={20} /> }
  ];
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card/95 backdrop-blur">
      <div className="mx-auto grid h-16 max-w-[720px] grid-cols-4 px-2">
        {items.map((item) => (
          <button
            className={clsx(
              "flex flex-col items-center justify-center gap-1 text-xs transition",
              activeTab === item.tab ? "text-moss" : "text-muted"
            )}
            key={item.tab}
            onClick={() => setActiveTab(item.tab)}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>
    </nav>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-card px-2 py-3 sm:p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-base font-semibold min-[400px]:text-lg">{value}</p>
    </div>
  );
}

function SelectRow({
  label,
  onChange,
  options,
  value
}: {
  label: string;
  onChange: (value: string) => void;
  options: Array<[string, string]>;
  value: string;
}) {
  return (
    <label className="flex items-center justify-between gap-4 rounded-lg border border-line bg-card p-4">
      <span>{label}</span>
      <select
        className="min-w-0 max-w-[65%] rounded-md border border-line bg-card px-2 py-2 text-sm text-muted"
        onChange={(event) => onChange(event.target.value)}
        value={value}
      >
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </select>
    </label>
  );
}

function ToggleRow({
  checked,
  label,
  onChange
}: {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between rounded-lg border border-line bg-card p-4">
      <span>{label}</span>
      <input
        checked={checked}
        className="size-5 accent-[#617568]"
        onChange={(event) => onChange(event.target.checked)}
        type="checkbox"
      />
    </label>
  );
}
