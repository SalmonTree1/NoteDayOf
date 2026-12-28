import { Hono } from 'hono'
import { z } from 'zod'
import type { AppEnv } from '../auth'
import { allowRequest } from '../middleware'
import { MAX_IMPORT_ROWS, parseImportFile, validateImportRow, type ImportRow } from '../import'
import { validateJson } from '../validation'

const app = new Hono<AppEnv>()

const importSchema = z.object({
    filename: z.string().min(1).max(200),
    content: z.string().min(1),
    commit: z.boolean().optional().default(false),
})

type PreviewItem =
    | { line: number; status: 'new'; name: string; birth_month: number; birth_day: number; birth_year: number | null; tier: string }
    | { line: number; status: 'duplicate' | 'invalid'; name: string; reason: string }

app.post('/', validateJson(importSchema), async (c) => {
    const userId = c.get('user').id
    if (!(await allowRequest(c.env.DB, `import:${userId}`, 20))) {
        return c.json({ error: 'Too many import attempts. Try again later.' }, 429)
    }

    const { filename, content, commit } = c.req.valid('json')
    const parsed = parseImportFile(filename, content)
    if ('error' in parsed) return c.json({ error: parsed.error }, 400)
    if (parsed.rows.length > MAX_IMPORT_ROWS) {
        return c.json({ error: `Too many rows (max ${MAX_IMPORT_ROWS})` }, 400)
    }
    if (!parsed.rows.length) return c.json({ error: 'No birthday rows found in that file' }, 400)

    const [tierRows, contactRows] = await c.env.DB.batch([
        c.env.DB.prepare('SELECT name FROM tiers WHERE user_id = ?').bind(userId),
        c.env.DB.prepare('SELECT name, birth_month, birth_day FROM contacts WHERE user_id = ?').bind(userId),
    ])
    const tierNames = new Set(((tierRows?.results ?? []) as { name: string }[]).map((t) => t.name.toLowerCase()))
    const existing = new Set(
        ((contactRows?.results ?? []) as { name: string; birth_month: number; birth_day: number }[])
            .map((r) => `${r.name.toLowerCase()}|${r.birth_month}|${r.birth_day}`),
    )

    const items: PreviewItem[] = []
    const toInsert: ImportRow[] = []
    for (const { raw, line } of parsed.rows) {
        const check = validateImportRow(raw, line, tierNames)
        if ('reason' in check) {
            items.push({ line, status: 'invalid', name: raw.name.trim() || `(row ${line})`, reason: check.reason })
            continue
        }
        const row = check.row
        const key = `${row.name.toLowerCase()}|${row.birth_month}|${row.birth_day}`
        if (existing.has(key)) {
            items.push({ line, status: 'duplicate', name: row.name, reason: 'Already in your contacts' })
            continue
        }
        existing.add(key)
        toInsert.push(row)
        items.push({
            line,
            status: 'new',
            name: row.name,
            birth_month: row.birth_month,
            birth_day: row.birth_day,
            birth_year: row.birth_year,
            tier: row.tier,
        })
    }

    const summary = {
        new: toInsert.length,
        duplicate: items.filter((i) => i.status === 'duplicate').length,
        invalid: items.filter((i) => i.status === 'invalid').length,
    }

    if (!commit) {
        return c.json({ source: parsed.source, total: parsed.rows.length, summary, items })
    }

    const statements = toInsert.map((row) => c.env.DB.prepare(
        `INSERT INTO contacts (name, birth_month, birth_day, birth_year, notes, phone, telegram, preferred_channel, tier, reminder_lead_days, user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
    ).bind(
        row.name, row.birth_month, row.birth_day, row.birth_year, row.notes,
        row.phone, row.telegram, row.preferred_channel, row.tier, userId,
    ))
    if (statements.length) await c.env.DB.batch(statements)
    return c.json({ source: parsed.source, total: parsed.rows.length, created: statements.length, skipped: summary.duplicate + summary.invalid, summary, items })
})

export default app
