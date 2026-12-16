import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { formatActiveDuration, getDateKey, type DailyReadingSession } from "../../lib/reading-history";

const week = ["一", "二", "三", "四", "五", "六", "日"];
const timeFormat = new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });

function timeOfDay(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : timeFormat.format(date);
}

function level(seconds: number) {
  return seconds >= 1800 ? 4 : seconds >= 900 ? 3 : seconds >= 300 ? 2 : seconds > 0 ? 1 : 0;
}

function monthName(month: string) {
  return `${month.slice(0, 4)}年${Number(month.slice(5))}月`;
}

export function ReadingCalendar({ records, sessions }: {
  records: Record<string, number>;
  sessions: DailyReadingSession[];
}) {
  const today = getDateKey();
  const thisMonth = today.slice(0, 7);
  const [selected, setSelected] = useState(today);
  const [expanded, setExpanded] = useState(false);
  const month = selected.slice(0, 7);
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5));
  const offset = (new Date(year, monthNumber - 1, 1).getDay() + 6) % 7;
  const length = new Date(year, monthNumber, 0).getDate();
  const days = Array.from({ length }, (_, index) => {
    const date = month + "-" + String(index + 1).padStart(2, "0");
    return { date, seconds: records[date] ?? 0 };
  });
  const monthlySeconds = days.reduce((sum, day) => sum + day.seconds, 0);
  const activeDays = days.filter((day) => day.seconds > 0).length;
  const recordedDates = Object.keys(records).filter((key) => records[key]! > 0 && key <= today);
  const months = [...new Set([month, thisMonth, ...recordedDates.map((key) => key.slice(0, 7))])].sort().reverse();
  const selectedSessions = sessions.filter((item) => item.date === selected);
  const duration = records[selected] ?? 0;
  const dateLabel = selected === today ? "今天" : `${monthNumber}月${Number(selected.slice(-2))}日`;

  function chooseMonth(target: string) {
    const lastRead = recordedDates.filter((key) => key.startsWith(target)).sort().at(-1);
    setSelected(target === thisMonth ? today : lastRead ?? target + "-01");
    setExpanded(false);
  }

  function shiftMonth(by: number) {
    chooseMonth(getDateKey(new Date(year, monthNumber - 1 + by, 1)).slice(0, 7));
  }

  return (
    <section className="rounded-xl border border-line bg-card px-3 pb-2 pt-3 sm:px-5" aria-label="每日相伴">
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="font-semibold">每日相伴</h2>
        <p className="text-xs text-moss" aria-live="polite">
          {month === thisMonth ? "本月" : "当月"}{activeDays ? ` ${activeDays} 天 · ${formatActiveDuration(monthlySeconds)}` : "暂无记录"}
        </p>
      </div>
      <div className="mt-1 flex items-center justify-between">
        <button aria-label="上个月" className="grid size-10 place-items-center text-moss" onClick={() => shiftMonth(-1)} type="button">
          <ChevronLeft size={18} />
        </button>
        <label className="relative flex h-10 items-center gap-1 px-2 text-sm font-medium focus-within:ring-2 focus-within:ring-moss">
          {monthName(month)} <ChevronDown size={15} />
          <select aria-label="跳转到有记录的月份" className="absolute inset-0 w-full cursor-pointer opacity-0"
            value={month} onChange={(event) => chooseMonth(event.target.value)}>
            {months.map((key) => <option key={key} value={key}>{monthName(key)}</option>)}
          </select>
        </label>
        <button aria-label="下个月" disabled={month >= thisMonth} className="grid size-10 place-items-center text-moss disabled:opacity-30" onClick={() => shiftMonth(1)} type="button">
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center tabular-nums">
        {week.map((day) => <span className="pb-1 text-xs text-muted" key={day}>{day}</span>)}
        {days.map(({ date, seconds }, index) => (
          <button
            aria-current={date === today ? "date" : undefined}
            aria-label={`${monthName(month)}${index + 1}日，${seconds ? formatActiveDuration(seconds) : "无记录"}`}
            aria-pressed={date === selected}
            className="journey-day grid h-10 place-items-center text-sm disabled:opacity-35"
            disabled={date > today}
            key={date}
            onClick={() => {
              setSelected(date);
              setExpanded(true);
            }}
            style={index === 0 ? { gridColumnStart: offset + 1 } : undefined}
            type="button"
          >
            <span className="grid size-8 place-items-center rounded-full" data-level={level(seconds)}>{index + 1}</span>
          </button>
        ))}
      </div>
      <div className="flex h-9 items-center justify-between px-1 text-xs text-muted">
        <div className="flex items-center gap-1" aria-label="绿色表示当天诵读时长，分为不足5分钟、5分钟起、15分钟起、30分钟起">
          时长短 {[1, 2, 3, 4].map((value) => <span key={value} data-level={value} className="size-2.5 rounded-sm" />)} 长
        </div>
        {selected !== today && <button className="h-9 pl-3 text-moss" onClick={() => chooseMonth(thisMonth)} type="button">回到今天</button>}
      </div>
      <div className="border-t border-line px-1 text-sm">
        <button className="flex min-h-11 w-full items-center justify-between" type="button"
          aria-expanded={duration > 0 && expanded} disabled={!duration} onClick={() => setExpanded(!expanded)}>
          <span>{dateLabel}</span>
          <span className="flex items-center gap-1 text-moss">
            {duration ? formatActiveDuration(duration) : "暂无诵读记录"}
            {duration > 0 && <ChevronDown className={expanded ? "rotate-180" : ""} size={15} />}
          </span>
        </button>
        {expanded && duration > 0 && (
          <div className="max-h-36 space-y-2 overflow-y-auto pb-2 text-muted">
            {selectedSessions.length ? selectedSessions.map((session) => (
              <div key={session.id} className="flex items-center justify-between tabular-nums">
                <span>{timeOfDay(session.startedAt)} – {timeOfDay(session.endedAt)}</span>
                <span>{formatActiveDuration(session.durationSeconds)}</span>
              </div>
            )) : <p>当天仅保存了总时长。</p>}
          </div>
        )}
      </div>
    </section>
  );
}
