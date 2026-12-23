export function formatDateDaysAgo(daysBefore: number): string {
  const date = new Date();
  date.setDate(date.getDate() - daysBefore);
  return date.toISOString().split('T')[0];
}

export function buildConsecutivePastDates(startDaysBefore: number, count: number): string[] {
  const dates: string[] = [];
  for (let i = 0; i < count; i++) {
    dates.push(formatDateDaysAgo(startDaysBefore + i));
  }
  return dates;
}
