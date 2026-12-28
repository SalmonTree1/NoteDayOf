export type LeapRule = "feb28" | "mar1";
export type YMD = { year: number; month: number; day: number };

export const MONTHS = [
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
export const SHORT_MONTHS = MONTHS.map((m) => m.slice(0, 3));
export const MONTH_NUMBERS = MONTHS.map((_, i) => String(i + 1));
export const THIS_YEAR = new Date().getFullYear();

export function isLeapYear(year: number) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

// "Today" in the user's IANA timezone, not the browser's or UTC's.
export function localToday(timeZone = "UTC", now = new Date()): YMD {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    return { year: get("year"), month: get("month"), day: get("day") };
  } catch {
    return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1, day: now.getUTCDate() };
  }
}

export function observedDate(month: number, day: number, year: number, leapRule: LeapRule = "feb28"): YMD {
  if (month === 2 && day === 29 && !isLeapYear(year)) {
    return { year, month: 2, day: leapRule === "mar1" ? 1 : 28 };
  }
  return { year, month, day };
}

function diffDays(a: YMD, b: YMD) {
  return Math.round(
    (Date.UTC(a.year, a.month - 1, a.day) - Date.UTC(b.year, b.month - 1, b.day)) / 86_400_000,
  );
}

export function nextBirthday(
  month: number,
  day: number,
  today: YMD = localToday(),
  leapRule: LeapRule = "feb28",
) {
  let target = observedDate(month, day, today.year, leapRule);
  let days = diffDays(target, today);
  if (days < 0) {
    target = observedDate(month, day, today.year + 1, leapRule);
    days = diffDays(target, today);
  }
  return {
    days,
    date: new Date(Date.UTC(target.year, target.month - 1, target.day)),
    year: target.year,
    observedDay: target.day,
  };
}

export function weekday(date: Date) {
  return new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(date);
}

export function shortDate(month: number, day: number) {
  return `${SHORT_MONTHS[month - 1] ?? ""} ${day}`;
}
