import { Hono } from 'hono'
import type { AppEnv } from '../auth'

const app = new Hono<AppEnv>()
const ALLOWED_CHANNELS = ['whatsapp', 'telegram', 'sms']

function cleanTags(input: unknown): string[] | null {
    if (!Array.isArray(input)) return null
    const tags: string[] = []
    for (const item of input) {
        if (typeof item !== 'string') return null
        const name = item.trim()
        if (!name || name.length > 40) return null
        if (!tags.some((t) => t.toLowerCase() === name.toLowerCase())) tags.push(name)
    }
    return tags.length > 10 ? null : tags
}

async function ownsContact(db: D1Database, contactId: number, userId: string): Promise<boolean> {
    const row = await db.prepare('SELECT id FROM contacts WHERE id = ? AND user_id = ?')
        .bind(contactId, userId)
        .first()
    return Boolean(row)
}

app.get('/:id', async (c) => {
    const userId = c.get('user').id
    const id = Number(c.req.param('id'))
    if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Invalid id' }, 400)

    const contact = await c.env.DB
        .prepare('SELECT id, name, birth_month, birth_day, birth_year, notes, phone, telegram, preferred_channel FROM contacts WHERE id = ? AND user_id = ?')
        .bind(id, userId)
        .first()
    if (!contact) return c.json({ error: 'Not found' }, 404)

    const [tags, ideas, gifts, completions] = await c.env.DB.batch([
        c.env.DB.prepare('SELECT t.id, t.name FROM tags t JOIN contact_tags ct ON ct.tag_id = t.id WHERE ct.contact_id = ? AND ct.user_id = ? AND t.user_id = ? ORDER BY t.name').bind(id, userId, userId),
        c.env.DB.prepare('SELECT id, title, created_at FROM gift_ideas WHERE contact_id = ? AND user_id = ? ORDER BY id DESC').bind(id, userId),
        c.env.DB.prepare('SELECT id, title, gifted_year, created_at FROM past_gifts WHERE contact_id = ? AND user_id = ? ORDER BY id DESC').bind(id, userId),
        c.env.DB.prepare('SELECT year, action FROM completions WHERE contact_id = ? AND user_id = ?').bind(id, userId),
    ])

    return c.json({
        contact,
        tags: tags?.results ?? [],
        ideas: ideas?.results ?? [],
        gifts: gifts?.results ?? [],
        completions: completions?.results ?? [],
    })
})

app.patch('/:id', async (c) => {
    const userId = c.get('user').id
    const id = Number(c.req.param('id'))
    if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Invalid id' }, 400)
    if (!(await ownsContact(c.env.DB, id, userId))) return c.json({ error: 'Not found' }, 404)

    let body: Record<string, unknown>
    try {
        body = await c.req.json<Record<string, unknown>>()
    } catch {
        return c.json({ error: 'Invalid JSON' }, 400)
    }

    const fields: string[] = []
    const values: unknown[] = []
    if (typeof body.name === 'string' && body.name.trim()) {
        fields.push('name = ?')
        values.push(body.name.trim().slice(0, 80))
    }
    if (typeof body.notes === 'string') {
        fields.push('notes = ?')
        values.push(body.notes.trim().slice(0, 2000))
    }
    if (typeof body.phone === 'string') {
        fields.push('phone = ?')
        values.push(body.phone.trim().slice(0, 40))
    }
    if (typeof body.telegram === 'string') {
        fields.push('telegram = ?')
        values.push(body.telegram.trim().slice(0, 64))
    }
    if (typeof body.preferred_channel === 'string' && ALLOWED_CHANNELS.includes(body.preferred_channel)) {
        fields.push('preferred_channel = ?')
        values.push(body.preferred_channel)
    }
    if (body.birth_year === null || typeof body.birth_year === 'number') {
        const year = body.birth_year
        if (year !== null && (!Number.isInteger(year) || (year as number) < 1900 || (year as number) > new Date().getUTCFullYear())) {
            return c.json({ error: 'Invalid birth_year' }, 400)
        }
        fields.push('birth_year = ?')
        values.push(year)
    }

    let tags: string[] | null = null
    if (body.tags !== undefined) {
        tags = cleanTags(body.tags)
        if (tags === null) return c.json({ error: 'tags must be an array of up to 10 short names' }, 400)
    }

    const statements: D1PreparedStatement[] = []
    if (fields.length > 0) {
        statements.push(c.env.DB.prepare(`UPDATE contacts SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`).bind(...values, id, userId))
    }
    if (tags !== null) {
        statements.push(c.env.DB.prepare('DELETE FROM contact_tags WHERE contact_id = ? AND user_id = ?').bind(id, userId))
        for (const tag of tags) {
            statements.push(
                c.env.DB.prepare('INSERT OR IGNORE INTO tags (name, user_id) VALUES (?, ?)').bind(tag, userId),
                c.env.DB.prepare('INSERT OR IGNORE INTO contact_tags (contact_id, tag_id, user_id) SELECT ?, id, ? FROM tags WHERE name = ? COLLATE NOCASE AND user_id = ?')
                    .bind(id, userId, tag, userId),
            )
        }
    }
    if (statements.length === 0) return c.json({ error: 'Nothing to update' }, 400)

    await c.env.DB.batch(statements)
    return c.json({ ok: true })
})

app.post('/:id/ideas', async (c) => {
    const userId = c.get('user').id
    const id = Number(c.req.param('id'))
    if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Invalid id' }, 400)
    if (!(await ownsContact(c.env.DB, id, userId))) return c.json({ error: 'Not found' }, 404)

    const body = await c.req.json<{ title?: string }>().catch(() => null)
    const title = typeof body?.title === 'string' ? body.title.trim() : ''
    if (!title || title.length > 120) return c.json({ error: 'title required (max 120 chars)' }, 400)

    const result = await c.env.DB
        .prepare('INSERT INTO gift_ideas (contact_id, title, user_id) SELECT ?, ?, ? FROM contacts WHERE id = ? AND user_id = ?')
        .bind(id, title, userId, id, userId)
        .run()
    if (!result.meta.changes) return c.json({ error: 'Not found' }, 404)
    return c.json({ id: result.meta.last_row_id }, 201)
})

app.delete('/ideas/:id', async (c) => {
    const userId = c.get('user').id
    const id = Number(c.req.param('id'))
    if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Invalid id' }, 400)
    const result = await c.env.DB.prepare('DELETE FROM gift_ideas WHERE id = ? AND user_id = ?').bind(id, userId).run()
    if (!result.meta.changes) return c.json({ error: 'Not found' }, 404)
    return c.json({ deleted: id })
})

app.post('/:id/gifts', async (c) => {
    const userId = c.get('user').id
    const id = Number(c.req.param('id'))
    if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Invalid id' }, 400)
    if (!(await ownsContact(c.env.DB, id, userId))) return c.json({ error: 'Not found' }, 404)

    const body = await c.req.json<{ title?: string; gifted_year?: number | null }>().catch(() => null)
    const title = typeof body?.title === 'string' ? body.title.trim() : ''
    const year = body?.gifted_year == null ? null : Number(body.gifted_year)
    if (!title || title.length > 120) return c.json({ error: 'title required (max 120 chars)' }, 400)
    if (year !== null && (!Number.isInteger(year) || year < 1900 || year > new Date().getUTCFullYear())) {
        return c.json({ error: 'Invalid gifted_year' }, 400)
    }

    const result = await c.env.DB
        .prepare('INSERT INTO past_gifts (contact_id, title, gifted_year, user_id) SELECT ?, ?, ?, ? FROM contacts WHERE id = ? AND user_id = ?')
        .bind(id, title, year, userId, id, userId)
        .run()
    if (!result.meta.changes) return c.json({ error: 'Not found' }, 404)
    return c.json({ id: result.meta.last_row_id }, 201)
})

app.delete('/gifts/:id', async (c) => {
    const userId = c.get('user').id
    const id = Number(c.req.param('id'))
    if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Invalid id' }, 400)
    const result = await c.env.DB.prepare('DELETE FROM past_gifts WHERE id = ? AND user_id = ?').bind(id, userId).run()
    if (!result.meta.changes) return c.json({ error: 'Not found' }, 404)
    return c.json({ deleted: id })
})

app.post('/:id/complete', async (c) => {
    const userId = c.get('user').id
    const id = Number(c.req.param('id'))
    if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Invalid id' }, 400)
    if (!(await ownsContact(c.env.DB, id, userId))) return c.json({ error: 'Not found' }, 404)

    const body = await c.req.json<{ action?: string; year?: number; done?: boolean }>().catch(() => null)
    const action = body?.action
    const year = body?.year ?? new Date().getUTCFullYear()
    if (action !== 'order_gift' && action !== 'send_wish') return c.json({ error: 'Invalid action' }, 400)
    if (!Number.isInteger(year) || year < 2020 || year > 2100) return c.json({ error: 'Invalid year' }, 400)

    if (body?.done === false) {
        await c.env.DB.prepare('DELETE FROM completions WHERE contact_id = ? AND user_id = ? AND year = ? AND action = ?')
            .bind(id, userId, year, action).run()
    } else {
        await c.env.DB.prepare('INSERT OR IGNORE INTO completions (contact_id, user_id, year, action) SELECT ?, ?, ?, ? FROM contacts WHERE id = ? AND user_id = ?')
            .bind(id, userId, year, action, id, userId).run()
    }
    return c.json({ ok: true })
})

export default app
