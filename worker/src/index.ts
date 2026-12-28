import { Hono } from 'hono'
import type { AppEnv, Env } from './auth'
import { authMiddleware, corsMiddleware } from './middleware'
import contactsRoutes from './routes/contacts'
import publicRoutes from './routes/public'
import tiersRoutes from './routes/tiers'
import calendarRoutes from './routes/calendar'
import settingsRoutes from './routes/settings'
import importRoutes from './routes/import'
import { runReminders } from './cron'
import { tierExists } from './db/tiers'
import { createContactSchema, RESERVED_SLUGS, settingsSchema, validateJson } from './validation'

const app = new Hono<AppEnv>()

app.use('*', corsMiddleware)
// /api/public/* uses a honeypot + D1 rate limit; /api/calendar/* uses a 128-bit token in the URL.
// All other /api/* routes require a verified Clerk session.
app.use('/api/*', (c, next) =>
    c.req.path.startsWith('/api/public/') || c.req.path.startsWith('/api/calendar/')
        ? next()
        : authMiddleware(c, next))

app.get('/api/me', (c) => {
    const user = c.get('user')
    return c.json({
        user,
        devMode: !c.env.CLERK_SECRET_KEY,
    })
})

app.patch('/api/me/settings', validateJson(settingsSchema), async (c) => {
    const user = c.get('user')
    const body = c.req.valid('json')

    const fields: string[] = []
    const values: unknown[] = []

    if (body.timezone !== undefined) {
        fields.push('timezone = ?')
        values.push(body.timezone)
    }
    if (body.leap_day_rule !== undefined) {
        fields.push('leap_day_rule = ?')
        values.push(body.leap_day_rule)
    }
    let desiredSlug: string | null = null
    if (body.slug !== undefined) {
        if (RESERVED_SLUGS.has(body.slug)) {
            return c.json({ error: 'Slug is reserved' }, 400)
        }
        desiredSlug = body.slug
        fields.push('slug = ?')
        values.push(body.slug)
    }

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
        c.env.DB.prepare('SELECT id, name, birth_month, birth_day, birth_year, notes, phone, telegram, preferred_channel, tier, reminder_lead_days FROM contacts WHERE user_id = ? ORDER BY birth_month, birth_day').bind(userId),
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

app.post('/api/contacts', validateJson(createContactSchema), async (c) => {
    const userId = c.get('user').id
    const body = c.req.valid('json')
    if (!(await tierExists(c.env.DB, userId, body.tier))) {
        return c.json({ error: 'Unknown tier' }, 400)
    }
    const result = await c.env.DB
        .prepare('INSERT INTO contacts (name, birth_month, birth_day, birth_year, notes, tier, reminder_lead_days, user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(body.name, body.birth_month, body.birth_day, body.birth_year, body.notes, body.tier, body.reminder_lead_days, userId)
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
app.route('/api/contacts/import', importRoutes)
app.route('/api/tiers', tiersRoutes)
app.route('/api', settingsRoutes)
app.route('/api', calendarRoutes)
app.route('/api', publicRoutes)

export default {
    fetch: app.fetch,
    scheduled: async (_controller: ScheduledController, env: Env, ctx: ExecutionContext) => {
        ctx.waitUntil(runReminders(env))
    },
}
