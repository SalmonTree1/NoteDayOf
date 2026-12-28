import { Hono } from 'hono'
import type { AppEnv } from '../auth'
import { allowRequest } from '../middleware'
import { mergeSchema, publicSubmissionSchema, validateJson } from '../validation'

const app = new Hono<AppEnv>()

async function findOwnerBySlug(db: D1Database, slug: string): Promise<{ id: string } | null> {
    const row = await db.prepare('SELECT id FROM users WHERE slug = ?').bind(slug).first<{ id: string }>()
    return row ?? null
}

app.get('/public/:slug', async (c) => {
    const owner = await findOwnerBySlug(c.env.DB, c.req.param('slug'))
    if (!owner) return c.json({ error: 'Link not found' }, 404)
    return c.json({ ok: true })
})

app.post('/public/:slug', validateJson(publicSubmissionSchema), async (c) => {
    const slug = c.req.param('slug')
    const owner = await findOwnerBySlug(c.env.DB, slug)
    if (!owner) return c.json({ error: 'Link not found' }, 404)

    // Trust only Cloudflare's edge-set IP; X-Forwarded-For is client-spoofable.
    const ip = c.req.header('CF-Connecting-IP') ?? 'unknown'
    if (!(await allowRequest(c.env.DB, `public:${ip}:${slug}`, 20))) {
        return c.json({ error: 'Too many submissions. Try again later.' }, 429)
    }

    const body = c.req.valid('json')
    if (body.website) return c.json({ ok: true }) // honeypot: silently drop

    await c.env.DB
        .prepare('INSERT INTO pending_entries (user_id, name, birth_month, birth_day, birth_year, wishlist) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(owner.id, body.name, body.birth_month, body.birth_day, body.birth_year, body.wishlist)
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
    // Concurrent requests on the same id: only one inserts a contact.
    const [inserted] = await c.env.DB.batch([
        c.env.DB.prepare('DELETE FROM pending_entries WHERE id = ? AND user_id = ?').bind(id, userId),
        c.env.DB.prepare(`INSERT INTO contacts (name, birth_month, birth_day, birth_year, notes, user_id)
            SELECT ?, ?, ?, ?, ?, ? WHERE changes() = 1`)
            .bind(entry.name, entry.birth_month, entry.birth_day, entry.birth_year, entry.wishlist, userId),
    ])
    if (!inserted?.meta.changes) return c.json({ error: 'Not found' }, 404)
    return c.json({ id: inserted.meta.last_row_id }, 201)
})

app.post('/pending/:id/merge', validateJson(mergeSchema), async (c) => {
    const userId = c.get('user').id
    const id = Number(c.req.param('id'))
    if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Invalid id' }, 400)
    const contactId = c.req.valid('json').contact_id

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
