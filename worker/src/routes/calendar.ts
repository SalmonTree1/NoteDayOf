import { Hono } from 'hono'
import type { AppEnv } from '../auth'
import { buildIcs } from '../calendar'
import type { LeapRule } from '../dates'

const app = new Hono<AppEnv>()

type Row = {
    user_id: string
    leap_day_rule: LeapRule
    id: number
    name: string
    birth_month: number
    birth_day: number
    birth_year: number | null
    notes: string | null
    tier: string
}

// Unauthenticated by design: the 128-bit ics_token in the URL is the credential.
app.get('/calendar/:file', async (c) => {
    const file = c.req.param('file')
    if (!file.endsWith('.ics')) return c.json({ error: 'Not found' }, 404)
    const token = file.slice(0, -4)
    if (!/^[a-f0-9]{32}$/.test(token)) return c.json({ error: 'Not found' }, 404)

    const owner = await c.env.DB.prepare('SELECT id, leap_day_rule FROM users WHERE ics_token = ?')
        .bind(token)
        .first<{ id: string; leap_day_rule: LeapRule }>()
    if (!owner) return c.json({ error: 'Not found' }, 404)

    const { results } = await c.env.DB.prepare(`SELECT
        c.id, c.name, c.birth_month, c.birth_day, c.birth_year, c.notes, c.tier
      FROM contacts c
      WHERE c.user_id = ?
      ORDER BY c.birth_month, c.birth_day`)
        .bind(owner.id)
        .all<Omit<Row, 'user_id' | 'leap_day_rule'>>()

    const ics = buildIcs((results ?? []) as Omit<Row, 'user_id' | 'leap_day_rule'>[], owner.leap_day_rule)
    c.header('Content-Type', 'text/calendar; charset=utf-8')
    c.header('Cache-Control', 'private, max-age=3600')
    c.header('Content-Disposition', 'inline; filename="notedayof.ics"')
    c.header('X-Robots-Tag', 'noindex')
    return c.body(ics, 200)
})

export default app
