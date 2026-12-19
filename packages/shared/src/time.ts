export type RepeatRule = 'none' | 'daily' | 'weekdays' | 'weekly';

const DEFAULT_TIMEZONE = 'Asia/Jakarta';

/**
 * Returns YYYY-MM-DD in the specified IANA timezone (defaults to Asia/Jakarta).
 */
export function getDateKeyInTimezone(
  date: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function getWeekdayInTimezone(date: Date, timeZone: string): number {
  const short = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
  }).format(date);
  switch (short) {
    case 'Sun':
      return 0;
    case 'Mon':
      return 1;
    case 'Tue':
      return 2;
    case 'Wed':
      return 3;
    case 'Thu':
      return 4;
    case 'Fri':
      return 5;
    case 'Sat':
      return 6;
    default:
      return date.getUTCDay();
  }
}

/**
 * Computes the next reminder ISO timestamp for recurring reminders.
 * Preserves local wall-clock time in the target timezone (handles fixed-offset WIB/Asia/Jakarta
 * and general timezones by stepping 24h and checking local weekday).
 */
export function computeNextReminderAt(
  currentIso: string,
  rule: RepeatRule,
  timeZone: string = DEFAULT_TIMEZONE,
): string | null {
  if (rule === 'none') {
    return null;
  }

  const current = new Date(currentIso);
  if (Number.isNaN(current.getTime())) {
    throw new Error(`Invalid ISO timestamp: ${currentIso}`);
  }

  const DAY_MS = 24 * 60 * 60 * 1000;

  if (rule === 'daily') {
    return new Date(current.getTime() + DAY_MS).toISOString();
  }

  if (rule === 'weekly') {
    return new Date(current.getTime() + 7 * DAY_MS).toISOString();
  }

  // rule === 'weekdays'
  let next = new Date(current.getTime() + DAY_MS);
  for (let i = 0; i < 7; i++) {
    const day = getWeekdayInTimezone(next, timeZone);
    if (day >= 1 && day <= 5) {
      return next.toISOString();
    }
    next = new Date(next.getTime() + DAY_MS);
  }
  return next.toISOString();
}

const WEEKDAY_NAMES_ID: Record<string, string> = {
  '0': 'Minggu',
  '1': 'Senin',
  '2': 'Selasa',
  '3': 'Rabu',
  '4': 'Kamis',
  '5': 'Jumat',
  '6': 'Sabtu',
  '7': 'Minggu',
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Converts common 5-field cron expressions into readable Indonesian labels.
 */
export function formatCronHuman(expr: string): string {
  const trimmed = expr.trim();
  const parts = trimmed.split(/\s+/);
  if (parts.length !== 5) {
    return trimmed;
  }
  const [min, hour, dom, mon, dow] = parts;

  // Every N minutes: */N * * * *
  const everyMinMatch = /^\*\/(\d+)$/.exec(min);
  if (everyMinMatch && hour === '*' && dom === '*' && mon === '*' && dow === '*') {
    return `Setiap ${everyMinMatch[1]} menit`;
  }

  // Every N hours: 0 */N * * *
  const everyHourMatch = /^\*\/(\d+)$/.exec(hour);
  if (min === '0' && everyHourMatch && dom === '*' && mon === '*' && dow === '*') {
    return `Setiap ${everyHourMatch[1]} jam`;
  }

  const minNum = /^\d+$/.test(min) ? Number(min) : null;
  const hourNum = /^\d+$/.test(hour) ? Number(hour) : null;

  if (minNum !== null && hourNum !== null && dom === '*' && mon === '*') {
    const timeStr = `${pad2(hourNum)}:${pad2(minNum)}`;
    if (dow === '*') {
      return `Setiap hari • ${timeStr}`;
    }
    if (dow === '1-5') {
      return `Hari kerja • ${timeStr}`;
    }
    if (WEEKDAY_NAMES_ID[dow]) {
      return `Setiap ${WEEKDAY_NAMES_ID[dow]} • ${timeStr}`;
    }
  }

  return trimmed;
}
