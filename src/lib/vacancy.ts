/** Date-only vacancy deadlines include the complete stated date in India. */
export function indiaDate(now = Date.now()): string {
  return new Date(now + 330 * 60_000).toISOString().slice(0, 10);
}
export function vacancyDeadline(value: string | null | undefined): number | null {
  if (!value?.trim()) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const start = Date.parse(value + "T00:00:00.000Z");
  if (!Number.isFinite(start) || new Date(start).toISOString().slice(0, 10) !== value) return NaN;
  return start + 86_400_000 - 330 * 60_000 - 1;
}
export function vacancyOpen(value: string | null | undefined, now = Date.now()): boolean {
  const deadline = vacancyDeadline(value);
  return deadline === null || (Number.isFinite(deadline) && now <= deadline);
}
export function activeVacancyFilter(searchConditions?: string, now = Date.now()): string {
  const active = `last_date.is.null,last_date.gte.${indiaDate(now)}`;
  return searchConditions ? `and(or(${active}),or(${searchConditions}))` : active;
}
