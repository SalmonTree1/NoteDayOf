export type LeapRule = 'feb28' | 'mar1'
export type YMD = { year: number; month: number; day: number }
export type LocalNow = YMD & { hour: number }

export function isLeapYear(year: number): boolean {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

// Calendar date + local hour in the user's IANA timezone (DST-safe).
export function localNow(timeZone: string, now = new Date()): LocalNow {
    try {
        const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            hourCycle: 'h23',
        }).formatToParts(now)
        const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
        return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour') }
    } catch {
        return {
            year: now.getUTCFullYear(),
            month: now.getUTCMonth() + 1,
            day: now.getUTCDate(),
            hour: now.getUTCHours(),
        }
    }
}

export function observedDate(month: number, day: number, year: number, leapRule: LeapRule = 'feb28'): YMD {
    if (month === 2 && day === 29 && !isLeapYear(year)) {
        return { year, month: 2, day: leapRule === 'mar1' ? 1 : 28 }
    }
    return { year, month, day }
}

function diffDays(a: YMD, b: YMD): number {
    return Math.round(
        (Date.UTC(a.year, a.month - 1, a.day) - Date.UTC(b.year, b.month - 1, b.day)) / 86_400_000,
    )
}

// Days until the next observed birthday (0 = today in the user's timezone).
export function daysUntilBirthday(
    month: number,
    day: number,
    today: YMD,
    leapRule: LeapRule = 'feb28',
): number {
    let days = diffDays(observedDate(month, day, today.year, leapRule), today)
    if (days < 0) days = diffDays(observedDate(month, day, today.year + 1, leapRule), today)
    return days
}
