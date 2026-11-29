/** Midnight on the Monday that starts the week of `date`, in the device's time zone. */
export function startOfWeek(date: Date): Date {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const daysSinceMonday = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - daysSinceMonday);
  return start;
}

/** Items grouped by the week they fall in, keeping their order. */
export function groupByWeek<T>(items: readonly T[], dateOf: (item: T) => Date) {
  const groups: { weekStart: Date; items: T[] }[] = [];
  for (const item of items) {
    const weekStart = startOfWeek(dateOf(item));
    const last = groups.at(-1);
    if (last?.weekStart.getTime() === weekStart.getTime()) last.items.push(item);
    else groups.push({ weekStart, items: [item] });
  }
  return groups;
}
