import { dayTime } from "@/lib/dates";
import { ago } from "@/scene/now";

/**
 * How old something is. The page is built hours before it is read, so until it runs in the
 * browser (or when it never does) this is the date, which stays true.
 */
export function When({ at, now, live }: { at: string; now: number; live: boolean }) {
  return <time dateTime={at}>{live ? ago(at, now) : dayTime(at)}</time>;
}
