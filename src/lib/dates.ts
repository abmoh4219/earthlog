// Dates written by hand instead of by Intl. Node and the browser carry different language
// data: for the same day one writes "Monday, 28 December 2026" and the other "Monday 28
// December 2026", and React then throws away the server's page (error 418).

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** "28 December" (UTC), from a date or a time. */
export function dayMonth(iso: string): string {
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "Monday, 28 December 2026" (UTC). */
export function longDay(iso: string): string {
  const d = new Date(iso);
  return `${DAYS[d.getUTCDay()]}, ${dayMonth(iso)} ${d.getUTCFullYear()}`;
}

/** "29 December, 18:32 UTC". */
export function dayTime(iso: string): string {
  return `${dayMonth(iso)}, ${iso.slice(11, 16)} UTC`;
}
