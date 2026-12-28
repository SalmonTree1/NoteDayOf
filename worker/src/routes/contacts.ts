import { Hono } from 'hono'
import type { AppEnv } from '../auth'
import { tierExists } from '../db/tiers'
import { completeSchema, giftSchema, ideaSchema, isValidMonthDay, patchContactSchema, validateJson } from '../validation'

const app = new Hono<AppEnv>()

async function ownedContact(db: D1Database, contactId: number, userId: string) {
    return db.prepare('SELECT id, birth_month, birth_day FROM contacts WHERE id = ? AND user_id = ?')
        .bind(contactId, userId)
        .first<{ id: number; birth_month: number; birth_day: number }>()
}

app.get('/:id', async (c) => {
    const userId = c.get('user').id
    const id = Number(c.req.param('id'))
    if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Invalid id' }, 400)

    const contact = await c.env.DB
        .prepare('SELECT id, name, birth_month, birth_day, birth_year, notes, phone, telegram, preferred_channel, tier, reminder_lead_days FROM contacts WHERE id = ? AND user_id = ?')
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

app.patch('/:id', validateJson(patchContactSchema), async (c) => {
    const userId = c.get('user').id
    const id = Number(c.req.param('id'))
    if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Invalid id' }, 400)
    const existing = await ownedContact(c.env.DB, id, userId)
    if (!existing) return c.json({ error: 'Not found' }, 404)

    const body = c.req.valid('json')
    if (body.birth_year !== undefined && !isValidMonthDay(existing.birth_month, existing.birth_day, body.birth_year)) {
        return c.json({ error: 'Invalid birth date for that year' }, 400)
    }
    if (body.tier !== undefined && !(await tierExists(c.env.DB, userId, body.tier))) {
        return c.json({ error: 'Unknown tier' }, 400)
    }
    const fields: string[] = []
    const values: unknown[] = []
    if (body.name !== undefined) { fields.push('name = ?'); values.push(body.name) }
    if (body.notes !== undefined) { fields.push('notes = ?'); values.push(body.notes) }
    if (body.phone !== undefined) { fields.push('phone = ?'); values.push(body.phone) }
    if (body.telegram !== undefined) { fields.push('telegram = ?'); values.push(body.telegram) }
    if (body.preferred_channel !== undefined) { fields.push('preferred_channel = ?'); values.push(body.preferred_channel) }
    if (body.birth_year !== undefined) { fields.push('birth_year = ?'); values.push(body.birth_year) }
    if (body.tier !== undefined) { fields.push('tier = ?'); values.push(body.tier) }
    if (body.reminder_lead_days !== undefined) { fields.push('reminder_lead_days = ?'); values.push(body.reminder_lead_days) }

    const statements: D1PreparedStatement[] = []
    if (fields.length > 0) {
        statements.push(c.env.DB.prepare(`UPDATE contacts SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`).bind(...values, id, userId))
    }
    if (body.tags !== undefined) {
        const tags = [...new Map(body.tags.map((t) => [t.toLowerCase(), t])).values()]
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

app.post('/:id/ideas', validateJson(ideaSchema), async (c) => {
    const userId = c.get('user').id
    const id = Number(c.req.param('id'))
    if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Invalid id' }, 400)

    // INSERT ... SELECT gates on ownership atomically (no TOCTOU with a concurrent delete).
    const result = await c.env.DB
        .prepare('INSERT INTO gift_ideas (contact_id, title, user_id) SELECT ?, ?, ? FROM contacts WHERE id = ? AND user_id = ?')
        .bind(id, c.req.valid('json').title, userId, id, userId)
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

app.post('/:id/gifts', validateJson(giftSchema), async (c) => {
    const userId = c.get('user').id
    const id = Number(c.req.param('id'))
    if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Invalid id' }, 400)

    const { title, gifted_year } = c.req.valid('json')
    const result = await c.env.DB
        .prepare('INSERT INTO past_gifts (contact_id, title, gifted_year, user_id) SELECT ?, ?, ?, ? FROM contacts WHERE id = ? AND user_id = ?')
        .bind(id, title, gifted_year, userId, id, userId)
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

app.post('/:id/complete', validateJson(completeSchema), async (c) => {
    const userId = c.get('user').id
    const id = Number(c.req.param('id'))
    if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Invalid id' }, 400)
    if (!(await ownedContact(c.env.DB, id, userId))) return c.json({ error: 'Not found' }, 404)

    const body = c.req.valid('json')
    const year = body.year ?? new Date().getUTCFullYear()
    if (body.done === false) {
        await c.env.DB.prepare('DELETE FROM completions WHERE contact_id = ? AND user_id = ? AND year = ? AND action = ?')
            .bind(id, userId, year, body.action).run()
    } else {
        await c.env.DB.prepare('INSERT OR IGNORE INTO completions (contact_id, user_id, year, action) SELECT ?, ?, ?, ? FROM contacts WHERE id = ? AND user_id = ?')
            .bind(id, userId, year, body.action, id, userId).run()
    }
    return c.json({ ok: true })
})

export default app
