import { observedDate, type LeapRule } from './dates'

type CalendarContact = {
    id: number
    name: string
    birth_month: number
    birth_day: number
    birth_year: number | null
    notes: string | null
    tier: string
}

const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (year: number, month: number, day: number) => `${year}${pad(month)}${pad(day)}`

function escapeIcs(input: string): string {
    return input
        .replace(/\\/g, '\\\\')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
        .replace(/\r?\n/g, '\\n')
}

// RFC 5545 line folding: max 75 octets per physical line, continuation starts with a space.
function foldLine(line: string): string {
    const out: string[] = []
    let current = ''
    let bytes = 0
    for (const ch of Array.from(line)) {
        const size = new TextEncoder().encode(ch).length
        if (bytes + size > 75) {
            out.push(current)
            current = ` ${ch}`
            bytes = 1 + size
        } else {
            current += ch
            bytes += size
        }
    }
    out.push(current)
    return out.join('\r\n')
}

export function buildIcs(contacts: CalendarContact[], leapRule: LeapRule, now = new Date()): string {
    const stamp = `${ymd(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`
    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//NoteDayOf//Birthdays//EN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'X-WR-CALNAME:NoteDayOf Birthdays',
    ]

    // Emit explicit annual events for 3 years so leap-day rules are honored by every calendar app.
    for (let year = now.getUTCFullYear(); year <= now.getUTCFullYear() + 2; year++) {
        for (const contact of contacts) {
            const obs = observedDate(contact.birth_month, contact.birth_day, year, leapRule)
            const nextDay = new Date(Date.UTC(obs.year, obs.month - 1, obs.day + 1))
            const end = {
                year: nextDay.getUTCFullYear(),
                month: nextDay.getUTCMonth() + 1,
                day: nextDay.getUTCDate(),
            }
            const age = contact.birth_year && year >= contact.birth_year ? ` Turns ${year - contact.birth_year}.` : ''
            const description = [contact.notes?.trim(), `${contact.tier}.${age}`].filter(Boolean).join('\n')
            lines.push(
                'BEGIN:VEVENT',
                `UID:notedayof-${contact.id}-${year}@notedayof`,
                `DTSTAMP:${stamp}`,
                `DTSTART;VALUE=DATE:${ymd(obs.year, obs.month, obs.day)}`,
                `DTEND;VALUE=DATE:${ymd(end.year, end.month, end.day)}`,
                `SUMMARY:${escapeIcs(`${contact.name}'s Birthday`)}`,
                `DESCRIPTION:${escapeIcs(description)}`,
                'END:VEVENT',
            )
        }
    }
    lines.push('END:VCALENDAR')
    return lines.map(foldLine).join('\r\n') + '\r\n'
}
