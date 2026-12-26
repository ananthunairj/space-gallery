export function formatDateDaysAgo(daysBefore: number): string {
  const date = new Date();
  date.setDate(date.getDate() - daysBefore);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function buildConsecutivePastDates(startDaysBefore: number, count: number): string[] {
  const dates: string[] = [];
  for (let i = 0; i < count; i++) {
    dates.push(formatDateDaysAgo(startDaysBefore + i));
  }
  return dates;
}
