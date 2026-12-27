import { Hono } from 'hono'
import type { AppEnv } from '../auth'
import { allowRequest } from '../middleware'

const app = new Hono<AppEnv>()

function isValidMonthDay(month: number, day: number): boolean {
    if (!Number.isInteger(month) || !Number.isInteger(day) || month < 1 || month > 12) return false
    const maxDay = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 31
    return day >= 1 && day <= maxDay
}

async function findOwnerBySlug(db: D1Database, slug: string): Promise<{ id: string } | null> {
    const row = await db.prepare('SELECT id FROM users WHERE slug = ?').bind(slug).first<{ id: string }>()
    return row ?? null
}

app.get('/public/:slug', async (c) => {
    const owner = await findOwnerBySlug(c.env.DB, c.req.param('slug'))
    if (!owner) return c.json({ error: 'Link not found' }, 404)
    return c.json({ ok: true })
})

app.post('/public/:slug', async (c) => {
    const slug = c.req.param('slug')
    const owner = await findOwnerBySlug(c.env.DB, slug)
    if (!owner) return c.json({ error: 'Link not found' }, 404)

    // Trust only Cloudflare's edge-set IP; X-Forwarded-For is client-spoofable.
    const ip = c.req.header('CF-Connecting-IP') ?? 'unknown'
    if (!(await allowRequest(c.env.DB, `public:${ip}:${slug}`, 20))) {
        return c.json({ error: 'Too many submissions. Try again later.' }, 429)
    }

    const body = await c.req.json<{
        name?: string
        birth_month?: number
        birth_day?: number
        birth_year?: number | null
        wishlist?: string
        website?: string
    }>().catch(() => null)
    if (!body) return c.json({ error: 'Invalid JSON' }, 400)
    if (body.website) return c.json({ ok: true }) // honeypot

    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const month = Number(body.birth_month)
    const day = Number(body.birth_day)
    const year = body.birth_year == null ? null : Number(body.birth_year)
    const currentYear = new Date().getUTCFullYear()

    if (!name || name.length > 80 || !isValidMonthDay(month, day)) {
        return c.json({ error: 'name and valid month/day required' }, 400)
    }
    if (year !== null && (!Number.isInteger(year) || year < 1900 || year > currentYear)) {
        return c.json({ error: 'Invalid birth year' }, 400)
    }

    const wishlist = typeof body.wishlist === 'string' ? body.wishlist.trim().slice(0, 1000) : ''
    await c.env.DB
        .prepare('INSERT INTO pending_entries (user_id, name, birth_month, birth_day, birth_year, wishlist) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(owner.id, name, month, day, year, wishlist)
        .run()
    return c.json({ ok: true }, 201)
})

app.get('/pending', async (c) => {
    const userId = c.get('user').id
    const { results } = await c.env.DB
        .prepare('SELECT id, name, birth_month, birth_day, birth_year, wishlist, created_at FROM pending_entries WHERE user_id = ? ORDER BY id DESC')
        .bind(userId)
        .all()
    return c.json({ pending: results ?? [] })
})

app.post('/pending/:id/approve', async (c) => {
    const userId = c.get('user').id
    const id = Number(c.req.param('id'))
    if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Invalid id' }, 400)
    const entry = await c.env.DB
        .prepare('SELECT name, birth_month, birth_day, birth_year, wishlist FROM pending_entries WHERE id = ? AND user_id = ?')
        .bind(id, userId)
        .first<{ name: string; birth_month: number; birth_day: number; birth_year: number | null; wishlist: string }>()
    if (!entry) return c.json({ error: 'Not found' }, 404)

    // Atomic claim in one transaction: DELETE gates INSERT via changes().
    // Concurrent requests on the same id: only the one that deletes the row inserts.
    const [inserted] = await c.env.DB.batch([
        c.env.DB.prepare('DELETE FROM pending_entries WHERE id = ? AND user_id = ?').bind(id, userId),
        c.env.DB.prepare(`INSERT INTO contacts (name, birth_month, birth_day, birth_year, notes, user_id)
            SELECT ?, ?, ?, ?, ?, ? WHERE changes() = 1`)
            .bind(entry.name, entry.birth_month, entry.birth_day, entry.birth_year, entry.wishlist, userId),
    ])
    if (!inserted?.meta.changes) return c.json({ error: 'Not found' }, 404)
    return c.json({ id: inserted.meta.last_row_id }, 201)
})

app.post('/pending/:id/merge', async (c) => {
    const userId = c.get('user').id
    const id = Number(c.req.param('id'))
    if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Invalid id' }, 400)
    const body = await c.req.json<{ contact_id?: number }>().catch(() => null)
    const contactId = Number(body?.contact_id)
    if (!Number.isInteger(contactId) || contactId < 1) return c.json({ error: 'Valid contact_id required' }, 400)

    const [entry, contact] = await c.env.DB.batch([
        c.env.DB.prepare('SELECT name, wishlist FROM pending_entries WHERE id = ? AND user_id = ?').bind(id, userId),
        c.env.DB.prepare('SELECT id, notes FROM contacts WHERE id = ? AND user_id = ?').bind(contactId, userId),
    ])
    const pending = entry?.results?.[0] as { name: string; wishlist: string } | undefined
    const target = contact?.results?.[0] as { id: number; notes: string } | undefined
    if (!pending || !target) return c.json({ error: 'Pending entry or contact not found' }, 404)

    const notes = [target.notes, pending.wishlist ? `${pending.name}: ${pending.wishlist}` : '']
        .filter(Boolean)
        .join('\n')
    if (notes.length > 2000) return c.json({ error: 'Merged notes would exceed 2000 characters' }, 400)

    // Atomic claim: UPDATE only applies if DELETE removed the pending row.
    await c.env.DB.batch([
        c.env.DB.prepare('DELETE FROM pending_entries WHERE id = ? AND user_id = ?').bind(id, userId),
        c.env.DB.prepare('UPDATE contacts SET notes = ? WHERE id = ? AND user_id = ? AND changes() = 1')
            .bind(notes, contactId, userId),
    ])
    return c.json({ ok: true })
})

app.delete('/pending/:id', async (c) => {
    const userId = c.get('user').id
    const id = Number(c.req.param('id'))
    if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Invalid id' }, 400)
    const result = await c.env.DB.prepare('DELETE FROM pending_entries WHERE id = ? AND user_id = ?')
        .bind(id, userId)
        .run()
    if (!result.meta.changes) return c.json({ error: 'Not found' }, 404)
    return c.json({ deleted: id })
})

export default app
