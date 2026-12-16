export interface DailyReadingSession {
  id: string;
  classicId: string;
  date: string;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
}

export function getDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatActiveDuration(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (totalSeconds < 60) return `${totalSeconds}秒`;
  if (hours <= 0) return `${minutes}分钟`;
  return `${hours}小时${minutes}分`;
}
