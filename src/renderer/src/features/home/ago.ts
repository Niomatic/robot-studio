const words = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['minute', 60],
  ['hour', 60 * 60],
  ['day', 24 * 60 * 60],
  ['week', 7 * 24 * 60 * 60],
];

/** "just now", "5 minutes ago", "yesterday" … and a date once it is over a month ago. */
export function ago(iso: string, now = Date.now()): string {
  const seconds = (now - new Date(iso).getTime()) / 1000;
  if (seconds < 60) return 'just now';
  if (seconds > 30 * 24 * 60 * 60) return new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' });
  const [unit, size] = [...STEPS].reverse().find(([, s]) => seconds >= s)!;
  return words.format(-Math.floor(seconds / size), unit);
}
