// Date-only keys use UTC midnight. All event windows are half-open in Asia/Shanghai.
const dayMs = 86_400_000;
const zoneMs = 8 * 3_600_000;
export const weekKey = (start: Date) => start.toISOString().slice(0, 10);
export const shiftWeek = (start: Date, by: number) => new Date(+start + by * 7 * dayMs);
export const weekOpen = (start: Date) => new Date(+start - zoneMs);
export const weekRelease = (start: Date) => weekOpen(shiftWeek(start, 1));
export const dateInChina = (now: Date) => new Date(Math.floor((+now + zoneMs) / dayMs) * dayMs);
export function monday(now = new Date()) {
  const local = dateInChina(now);
  return new Date(+local - (local.getUTCDay() + 6) % 7 * dayMs);
}
export function parseWeek(key: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const start = new Date(key + "T00:00:00Z");
  return Number.isFinite(+start) && weekKey(start) === key && start.getUTCDay() === 1 ? start : null;
}
export function issueNumber(start: Date, createdAt: Date) {
  return Math.round((+start - +monday(createdAt)) / (7 * dayMs)) + 1;
}
export function reportDays(start: Date, createdAt: Date) {
  return Math.round((+shiftWeek(start, 1) - +dateInChina(createdAt)) / dayMs);
}
export function weekLabel(start: Date) {
  const end = weekKey(new Date(+start + 6 * dayMs));
  const key = weekKey(start);
  return key.replaceAll("-", ".") + " — " + end.slice(end.slice(0,4) === key.slice(0,4) ? 5 : 0).replaceAll("-", ".");
}
