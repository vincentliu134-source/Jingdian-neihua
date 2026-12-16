import type { ReadingCycle } from "@jingdian/types";
import clsx from "clsx";
import { Check, ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import { getDateKey } from "../../lib/reading-history";
import { ReaderDialog } from "../reader/ReaderDialog";

const milestones = [1, 5, 10, 30, 50, 100];

function completionDate(cycle: ReadingCycle) {
  const date = cycle.completed_at && new Date(cycle.completed_at);
  return date && !Number.isNaN(date.getTime()) ? getDateKey(date) : "";
}

type Completion = { id: string; cycle_no: number; date: string };

function CycleList({ cycles }: { cycles: Completion[] }) {
  return (
    <ol className="divide-y divide-line/70 text-sm">
      {cycles.map(({ id, cycle_no, date }) => (
        <li key={id} className="flex min-h-10 items-center justify-between">
          <span>第 {cycle_no} 遍</span>
          <time className="tabular-nums text-muted" dateTime={date || undefined}>
            {date ? date.replaceAll("-", ".") : "日期未记录"}
          </time>
        </li>
      ))}
    </ol>
  );
}

function YearArchive({ cycles }: { cycles: Completion[] }) {
  const byYear = new Map<string, Completion[]>();
  for (const cycle of cycles) {
    const year = cycle.date.slice(0, 4);
    if (!byYear.has(year)) byYear.set(year, []);
    byYear.get(year)!.push(cycle);
  }
  return (
    <>
      {[...byYear].map(([year, entries], index) => (
        <details key={year} open={index === 0} className="group rounded-lg border border-line px-3">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-medium">
            {year ? year + " 年" : "日期未记录"} · 完成 {entries.length} 遍
            <ChevronDown size={16} className="text-moss group-open:rotate-180" />
          </summary>
          <CycleList cycles={entries} />
        </details>
      ))}
    </>
  );
}

export function CompletionHistory({ completedCycles }: { completedCycles: ReadingCycle[] }) {
  const [open, setOpen] = useState(false);
  const count = completedCycles.length;
  const next = milestones.find((value) => value > count);
  const ordered = completedCycles
    .map((cycle) => ({ id: cycle.id, cycle_no: cycle.cycle_no, date: completionDate(cycle) }))
    .sort((a, b) => b.date.localeCompare(a.date) || b.cycle_no - a.cycle_no);

  return (
    <section className="rounded-xl border border-line bg-card px-4 pb-3 pt-2 sm:px-5" aria-label="完整诵读">
      <div className="flex min-h-11 items-center justify-between">
        <h2 className="font-semibold">完整诵读</h2>
        {count > 3 && (
          <button className="flex h-11 items-center gap-0.5 text-sm text-moss" onClick={() => setOpen(true)} type="button">
            查看全部 {count} 遍 <ChevronRight size={15} />
          </button>
        )}
      </div>
      <ol className="-mx-2 mb-3 grid grid-cols-6" aria-label="诵读里程碑">
        {milestones.map((goal, index) => {
          const done = goal <= count;
          return (
            <li key={goal} className="relative flex flex-col items-center gap-1"
              aria-label={`${goal}遍，${done ? "已达成" : goal === next ? "下一里程碑" : "未达成"}`}>
              {index > 0 && <span className={clsx("absolute right-1/2 top-3 h-px w-full", done ? "bg-moss" : "bg-line")} />}
              <span className={clsx("relative z-10 grid size-6 place-items-center rounded-full",
                done ? "bg-moss text-white" : "border bg-card", goal === next ? "border-moss" : !done && "border-line")}>
                {done ? <Check size={14} strokeWidth={2.5} /> : goal === next && <span className="size-2 rounded-full bg-moss" />}
              </span>
              <span className={clsx("text-xs", done || goal === next ? "font-medium text-moss" : "text-muted")}>{goal}遍</span>
            </li>
          );
        })}
      </ol>
      <p className="mb-1 rounded-lg bg-[#eef1ea] px-3 py-2.5 text-sm text-moss">
        {!count ? "完整读完第一遍，点亮第一个里程碑。" : next
          ? `已读完 ${count} 遍，距 ${next} 遍还差 ${next - count} 遍`
          : `已达成百遍里程碑，累计读完 ${count} 遍`}
      </p>
      <CycleList cycles={ordered.slice(0, 3)} />
      {open && (
        <ReaderDialog title="历次完整诵读" onClose={() => setOpen(false)}>
          <YearArchive cycles={ordered} />
        </ReaderDialog>
      )}
    </section>
  );
}
