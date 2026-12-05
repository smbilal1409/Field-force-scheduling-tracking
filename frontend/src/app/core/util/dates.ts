/**
 * Date helpers that work in LOCAL time. (Date.toISOString() converts to UTC, which shifts the date
 * by a day for users east of Greenwich in the evening/early morning – a classic bug.)
 */
export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromIsoDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
}

export function addDays(d: Date, days: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + days);
  return r;
}

/** Monday of the week containing d. */
export function startOfWeek(d: Date): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = (r.getDay() + 6) % 7; // Monday = 0
  return addDays(r, -day);
}

/** "09:00:00" → "09:00" */
export function hhmm(time: string): string {
  return time.slice(0, 5);
}

/** "09:30:00" → 9.5 */
export function hours(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h! + m! / 60;
}

function pad(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}
