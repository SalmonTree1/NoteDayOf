import { Hono } from 'hono'
import type { AppEnv } from './auth'
import { authMiddleware, corsMiddleware } from './middleware'
import contactsRoutes from './routes/contacts'
import publicRoutes from './routes/public'

const app = new Hono<AppEnv>()
const RESERVED_SLUGS = new Set(['api', 'admin', 'settings', 'pending', 'link', 'u', 'local', 'me', 'contacts'])

app.use('*', corsMiddleware)
// Only /api/public/* is unauthenticated; all other /api/* routes require a verified Clerk session.
app.use('/api/*', (c, next) => c.req.path.startsWith('/api/public/') ? next() : authMiddleware(c, next))

app.get('/api/me', (c) => {
    const user = c.get('user')
    return c.json({
        user,
        devMode: !c.env.CLERK_SECRET_KEY,
    })
})

app.patch('/api/me/settings', async (c) => {
    const user = c.get('user')
    const body = await c.req.json<{
        timezone?: string
        leap_day_rule?: string
        slug?: string
    }>().catch(() => null)
    if (!body) return c.json({ error: 'Invalid JSON' }, 400)

    const fields: string[] = []
    const values: unknown[] = []

    if (body.timezone !== undefined) {
        if (typeof body.timezone !== 'string' || body.timezone.length > 64) {
            return c.json({ error: 'Invalid timezone' }, 400)
        }
        try {
            new Intl.DateTimeFormat('en-US', { timeZone: body.timezone })
        } catch {
            return c.json({ error: 'Unknown IANA timezone' }, 400)
        }
        fields.push('timezone = ?')
        values.push(body.timezone)
    }
    if (body.leap_day_rule !== undefined) {
        if (body.leap_day_rule !== 'feb28' && body.leap_day_rule !== 'mar1') {
            return c.json({ error: 'leap_day_rule must be feb28 or mar1' }, 400)
        }
        fields.push('leap_day_rule = ?')
        values.push(body.leap_day_rule)
    }
    let desiredSlug: string | null = null
    if (body.slug !== undefined) {
        if (typeof body.slug !== 'string') return c.json({ error: 'Invalid slug' }, 400)
        const slug = body.slug.trim().toLowerCase()
        if (!/^[a-z0-9-]{3,24}$/.test(slug) || RESERVED_SLUGS.has(slug)) {
            return c.json({ error: 'slug must be 3-24 lowercase letters, numbers or hyphens' }, 400)
        }
        desiredSlug = slug
        fields.push('slug = ?')
        values.push(slug)
    }
    if (fields.length === 0) return c.json({ error: 'Nothing to update' }, 400)

    // Atomic uniqueness guard: concurrent PATCHes cannot both claim the same slug.
    const guard = desiredSlug !== null
        ? ' AND NOT EXISTS (SELECT 1 FROM users WHERE slug = ? AND id != ?)'
        : ''
    const bindValues = [
        ...values,
        user.id,
        ...(desiredSlug !== null ? [desiredSlug, user.id] : []),
    ]
    const result = await c.env.DB
        .prepare(`UPDATE users SET ${fields.join(', ')} WHERE id = ?${guard}`)
        .bind(...bindValues)
        .run()
    if (!result.meta.changes) {
        return c.json({ error: desiredSlug !== null ? 'Slug already taken' : 'Not found' }, desiredSlug !== null ? 409 : 404)
    }
    return c.json({ ok: true })
})

app.get('/api/contacts', async (c) => {
    const userId = c.get('user').id
    const [contacts, tagRows, completions] = await c.env.DB.batch([
        c.env.DB.prepare('SELECT id, name, birth_month, birth_day, birth_year, notes, phone, telegram, preferred_channel FROM contacts WHERE user_id = ? ORDER BY birth_month, birth_day').bind(userId),
        c.env.DB.prepare('SELECT ct.contact_id, t.name FROM contact_tags ct JOIN tags t ON t.id = ct.tag_id WHERE ct.user_id = ? AND t.user_id = ? ORDER BY t.name').bind(userId, userId),
        c.env.DB.prepare('SELECT contact_id, year, action FROM completions WHERE user_id = ?').bind(userId),
    ])
    const tags: Record<number, string[]> = {}
    for (const row of (tagRows?.results ?? []) as { contact_id: number; name: string }[]) {
        ;(tags[row.contact_id] ??= []).push(row.name)
    }
    const done = (completions?.results ?? []) as { contact_id: number; year: number; action: string }[]
    const rows = ((contacts?.results ?? []) as Record<string, unknown>[]).map((row) => ({
        ...row,
        tags: tags[Number(row.id)] ?? [],
        completions: done.filter((d) => d.contact_id === row.id),
    }))
    return c.json({ contacts: rows })
})

type NewContact = {
    name?: string
    birth_month?: number
    birth_day?: number
    birth_year?: number | null
    notes?: string
}

app.post('/api/contacts', async (c) => {
    const userId = c.get('user').id
    let body: NewContact
    try {
        body = await c.req.json<NewContact>()
    } catch {
        return c.json({ error: 'Invalid JSON' }, 400)
    }

    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const month = Number(body.birth_month)
    const day = Number(body.birth_day)
    const year = body.birth_year == null ? null : Number(body.birth_year)
    const maxDay = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 31
    const currentYear = new Date().getUTCFullYear()

    if (!name || name.length > 80 || !Number.isInteger(month) || month < 1 || month > 12 ||
        !Number.isInteger(day) || day < 1 || day > maxDay) {
        return c.json({ error: 'name, birth_month (1-12), birth_day required' }, 400)
    }
    if (year !== null && (!Number.isInteger(year) || year < 1900 || year > currentYear)) {
        return c.json({ error: `birth_year must be between 1900 and ${currentYear}` }, 400)
    }

    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 2000) : ''
    const result = await c.env.DB
        .prepare('INSERT INTO contacts (name, birth_month, birth_day, birth_year, notes, user_id) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(name, month, day, year, notes, userId)
        .run()
    return c.json({ id: result.meta.last_row_id }, 201)
})

app.delete('/api/contacts/:id', async (c) => {
    const userId = c.get('user').id
    const id = Number(c.req.param('id'))
    if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Invalid id' }, 400)

    const result = await c.env.DB
        .prepare('DELETE FROM contacts WHERE id = ? AND user_id = ?')
        .bind(id, userId)
        .run()
    if (!result.meta.changes) return c.json({ error: 'Not found' }, 404)
    return c.json({ deleted: id })
})

app.get('/api/tags', async (c) => {
    const userId = c.get('user').id
    const { results } = await c.env.DB.prepare('SELECT id, name FROM tags WHERE user_id = ? ORDER BY name').bind(userId).all()
    return c.json({ tags: results ?? [] })
})

app.delete('/api/tags/:id', async (c) => {
    const userId = c.get('user').id
    const id = Number(c.req.param('id'))
    if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Invalid id' }, 400)
    const result = await c.env.DB.prepare('DELETE FROM tags WHERE id = ? AND user_id = ?')
        .bind(id, userId)
        .run()
    if (!result.meta.changes) return c.json({ error: 'Not found' }, 404)
    return c.json({ deleted: id })
})

app.route('/api/contacts', contactsRoutes)
app.route('/api', publicRoutes)

export default {
    fetch: app.fetch,
    scheduled: async () => {
        // Slice 4: cron reminders not enabled yet.
    },
}
