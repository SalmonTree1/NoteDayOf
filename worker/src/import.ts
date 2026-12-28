import { isValidMonthDay, type Channel } from './validation'

export type ImportRow = {
    name: string
    birth_month: number
    birth_day: number
    birth_year: number | null
    notes: string
    phone: string
    telegram: string
    preferred_channel: Channel
    tier: string
}

export type RawImportRow = { raw: Record<string, string>; line: number }

export const MAX_IMPORT_BYTES = 512_000
export const MAX_IMPORT_ROWS = 500

// Minimal RFC 4180 CSV parser: handles quoted commas, escaped quotes and CRLF/LF.
export function parseCsv(content: string): RawImportRow[] {
    const rows: string[][] = []
    let row: string[] = []
    let field = ''
    let quoted = false
    for (let i = 0; i < content.length; i++) {
        const ch = content[i]
        if (quoted) {
            if (ch === '"' && content[i + 1] === '"') { field += '"'; i++ }
            else if (ch === '"') quoted = false
            else field += ch
        } else if (ch === '"') {
            quoted = true
        } else if (ch === ',') {
            row.push(field); field = ''
        } else if (ch === '\r') {
            // skip; \n terminates row
        } else if (ch === '\n') {
            row.push(field); rows.push(row); row = []; field = ''
        } else {
            field += ch
        }
    }
    if (field || row.length) { row.push(field); rows.push(row) }
    const filled = rows.filter((r) => r.some((cell) => cell.trim() !== ''))
    if (filled.length < 2) return []
    const headers = filled[0]!.map((h) => h.trim().toLowerCase().replace(/[\s_-]+/g, ' '))
    return filled.slice(1).map((cells, idx) => {
        const raw: Record<string, string> = {}
        headers.forEach((h, col) => { raw[h] = (cells[col] ?? '').trim() })
        return { raw, line: idx + 2 }
    })
}

function parseDate(input: string): { month: number; day: number; year: number | null } | null {
    const s = input.trim()
    let m: RegExpMatchArray | null
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) {
        return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) }
    }
    if ((m = s.match(/^(?:--)?(\d{1,2})-(\d{1,2})(?:-(\d{4}))?$/))) {
        return { month: Number(m[1]), day: Number(m[2]), year: m[3] ? Number(m[3]) : null }
    }
    if ((m = s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/))) {
        return { month: Number(m[1]), day: Number(m[2]), year: m[3] ? Number(m[3]) : null }
    }
    return null
}

function pick(raw: Record<string, string>, ...keys: string[]): string {
    for (const key of keys) if (raw[key]) return raw[key]!
    return ''
}

export function csvToRawRows(rows: RawImportRow[]): { raw: ImportRow; line: number }[] {
    return rows.map(({ raw, line }) => {
        const date = parseDate(pick(raw, 'birthday', 'birth date', 'birthdate', 'dob', 'date'))
            ?? parseDate([pick(raw, 'birth month', 'month'), pick(raw, 'birth day', 'day'), pick(raw, 'birth year', 'year')].filter(Boolean).join('-'))
        const first = pick(raw, 'first name', 'given name')
        const last = pick(raw, 'last name', 'family name')
        const name = pick(raw, 'name', 'full name', 'display name') || [first, last].filter(Boolean).join(' ')
        return {
            line,
            raw: {
                name,
                birth_month: date?.month ?? NaN,
                birth_day: date?.day ?? NaN,
                birth_year: date?.year ?? null,
                notes: pick(raw, 'notes', 'note', 'context', 'scratchpad'),
                phone: pick(raw, 'phone', 'phone number', 'mobile'),
                telegram: pick(raw, 'telegram', 'telegram handle'),
                preferred_channel: 'whatsapp' as Channel,
                tier: pick(raw, 'tier', 'relationship') || 'Friend',
            },
        }
    })
}

function unescapeIcs(input: string): string {
    return input
        .replace(/\\n/gi, '\n')
        .replace(/\\,/g, ',')
        .replace(/\\;/g, ';')
        .replace(/\\\\/g, '\\')
}

function icsProp(line: string): { key: string; value: string } {
    const idx = line.indexOf(':')
    const head = idx === -1 ? line : line.slice(0, idx)
    const value = idx === -1 ? '' : line.slice(idx + 1)
    return { key: head.split(';')[0]!.toUpperCase(), value }
}

export function parseIcs(content: string): { raw: ImportRow; line: number }[] {
    // Unfold RFC 5545 continuation lines.
    const lines = content.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)
    const out: { raw: ImportRow; line: number }[] = []
    let block: string[] | null = null
    let startLine = 0

    function flush() {
        if (!block) return
        const props = new Map<string, string>()
        for (const l of block) {
            const { key, value } = icsProp(l)
            if (!props.has(key)) props.set(key, value)
        }
        const dtstart = props.get('DTSTART') ?? props.get('BDAY') ?? ''
        let date: { month: number; day: number; year: number | null } | null = null
        if (/^\d{8}/.test(dtstart)) {
            date = { year: Number(dtstart.slice(0, 4)), month: Number(dtstart.slice(4, 6)), day: Number(dtstart.slice(6, 8)) }
        } else {
            date = parseDate(dtstart)
        }
        const summary = unescapeIcs(props.get('SUMMARY') ?? '')
            .replace(/\s*['’]s\s+Birthday\s*$/i, '')
            .replace(/^Birthday\s*[:-]\s*/i, '')
            .trim()
        out.push({
            line: startLine,
            raw: {
                name: summary,
                birth_month: date?.month ?? NaN,
                birth_day: date?.day ?? NaN,
                birth_year: date?.year ?? null,
                notes: unescapeIcs(props.get('DESCRIPTION') ?? '').slice(0, 2000),
                phone: '',
                telegram: '',
                preferred_channel: 'whatsapp',
                tier: 'Friend',
            },
        })
        block = null
    }

    lines.forEach((line, i) => {
        if (line.trim() === 'BEGIN:VEVENT') { block = []; startLine = i + 1 }
        else if (line.trim() === 'END:VEVENT') flush()
        else if (block) block.push(line)
    })
    flush()
    return out
}

export function parseImportFile(filename: string, content: string):
    { source: 'csv' | 'ics'; rows: { raw: ImportRow; line: number }[] } | { error: string } {
    if (content.length > MAX_IMPORT_BYTES) return { error: `File too large (max ${Math.round(MAX_IMPORT_BYTES / 1000)} KB)` }
    const ics = filename.toLowerCase().endsWith('.ics') || content.trimStart().startsWith('BEGIN:VCALENDAR')
    if (ics) return { source: 'ics', rows: parseIcs(content) }
    if (!filename.toLowerCase().endsWith('.csv')) return { error: 'Only .csv and .ics files are supported' }
    return { source: 'csv', rows: csvToRawRows(parseCsv(content)) }
}

// Returns normalized row or a specific reason why it cannot be imported.
export function validateImportRow(
    raw: ImportRow,
    line: number,
    existingTiers: Set<string>,
): { row: ImportRow } | { line: number; reason: string } {
    const name = raw.name.trim()
    if (!name || name.length > 80) return { line, reason: 'Name is required (max 80 chars)' }
    if (!isValidMonthDay(raw.birth_month, raw.birth_day, raw.birth_year)) {
        return { line, reason: `Invalid birth date (${raw.birth_month}/${raw.birth_day}/${raw.birth_year ?? '?'})` }
    }
    if (raw.birth_year !== null && (!Number.isInteger(raw.birth_year) || raw.birth_year < 1800 || raw.birth_year > new Date().getUTCFullYear())) {
        return { line, reason: 'Invalid birth year' }
    }
    const tier = raw.tier.trim() || 'Friend'
    if (!existingTiers.has(tier.toLowerCase())) return { line, reason: `Unknown tier "${tier}"` }
    return {
        row: {
            name,
            birth_month: raw.birth_month,
            birth_day: raw.birth_day,
            birth_year: raw.birth_year,
            notes: (raw.notes ?? '').trim().slice(0, 2000),
            phone: (raw.phone ?? '').trim().slice(0, 40),
            telegram: (raw.telegram ?? '').trim().slice(0, 64),
            preferred_channel: raw.preferred_channel ?? 'whatsapp',
            tier,
        },
    }
}
