import { Hono } from 'hono'
import type { AppEnv } from '../auth'
import { createTierSchema, validateJson } from '../validation'

const app = new Hono<AppEnv>()

app.get('/', async (c) => {
    const userId = c.get('user').id
    const { results } = await c.env.DB
        .prepare('SELECT id, name FROM tiers WHERE user_id = ? ORDER BY name COLLATE NOCASE')
        .bind(userId)
        .all()
    return c.json({ tiers: results ?? [] })
})

app.post('/', validateJson(createTierSchema), async (c) => {
    const userId = c.get('user').id
    const name = c.req.valid('json').name
    const dupe = await c.env.DB
        .prepare('SELECT id FROM tiers WHERE user_id = ? AND name = ? COLLATE NOCASE')
        .bind(userId, name)
        .first()
    if (dupe) return c.json({ error: 'Tier already exists' }, 409)
    const result = await c.env.DB
        .prepare('INSERT INTO tiers (user_id, name) VALUES (?, ?)')
        .bind(userId, name)
        .run()
    return c.json({ id: result.meta.last_row_id, name }, 201)
})

app.delete('/:id', async (c) => {
    const userId = c.get('user').id
    const id = Number(c.req.param('id'))
    if (!Number.isInteger(id) || id < 1) return c.json({ error: 'Invalid id' }, 400)
    const tier = await c.env.DB
        .prepare('SELECT name FROM tiers WHERE id = ? AND user_id = ?')
        .bind(id, userId)
        .first<{ name: string }>()
    if (!tier) return c.json({ error: 'Not found' }, 404)
    const inUse = await c.env.DB
        .prepare('SELECT COUNT(*) AS n FROM contacts WHERE user_id = ? AND tier = ? COLLATE NOCASE')
        .bind(userId, tier.name)
        .first<{ n: number }>()
    if ((inUse?.n ?? 0) > 0) return c.json({ error: `Tier is used by ${inUse?.n} contact(s)` }, 409)
    const result = await c.env.DB.prepare('DELETE FROM tiers WHERE id = ? AND user_id = ?').bind(id, userId).run()
    if (!result.meta.changes) return c.json({ error: 'Not found' }, 404)
    return c.json({ deleted: id })
})

export default app
