import { Hono } from 'hono'
import type { AppEnv } from '../auth'
import { randomToken } from '../auth'
import { sendReminderEmail } from '../email'

const app = new Hono<AppEnv>()

app.post('/settings/ics-token/rotate', async (c) => {
    const user = c.get('user')
    const token = randomToken()
    await c.env.DB.prepare('UPDATE users SET ics_token = ? WHERE id = ?').bind(token, user.id).run()
    return c.json({ token })
})

app.get('/settings/reminders', async (c) => {
    const user = c.get('user')
    const [logs, counts] = await c.env.DB.batch([
        c.env.DB.prepare(`SELECT rl.id, rl.contact_id, rl.year, rl.offset_days, rl.status, rl.error, rl.sent_at, co.name AS contact_name
          FROM reminder_logs rl
          LEFT JOIN contacts co ON co.id = rl.contact_id AND co.user_id = rl.user_id
          WHERE rl.user_id = ?
          ORDER BY rl.id DESC LIMIT 20`).bind(user.id),
        c.env.DB.prepare('SELECT status, COUNT(*) AS n FROM reminder_logs WHERE user_id = ? GROUP BY status').bind(user.id),
    ])
    const summary = { sent: 0, failed: 0, pending: 0 }
    for (const row of (counts?.results ?? []) as { status: keyof typeof summary; n: number }[]) {
        if (row.status in summary) summary[row.status] = row.n
    }
    return c.json({ logs: logs?.results ?? [], summary })
})

// Sends one sample email to the signed-in user's Clerk email without touching reminder_logs.
app.post('/settings/test-reminder', async (c) => {
    const user = c.get('user')
    if (!user.email) return c.json({ error: 'Add an email address in your Clerk account to receive reminders' }, 400)
    const sample = await c.env.DB.prepare(
        'SELECT id, name, birth_year, notes, phone, telegram, preferred_channel FROM contacts WHERE user_id = ? ORDER BY id LIMIT 1',
    ).bind(user.id).first<{
        id: number; name: string; birth_year: number | null; notes: string | null
        phone: string | null; telegram: string | null; preferred_channel: 'whatsapp' | 'telegram' | 'sms' | null
    }>()
    const contact = sample ?? {
        id: 0,
        name: 'Your friend Maya',
        birth_year: 1995,
        notes: 'Coffee, long walks, handwritten notes',
        phone: '',
        telegram: '',
        preferred_channel: 'whatsapp' as const,
    }
    const appUrl = c.env.APP_URL?.split(',')[0]?.trim() ?? new URL(c.req.url).origin
    try {
        await sendReminderEmail(c.env, user.email, contact, 0, new Date().getUTCFullYear(), appUrl)
        return c.json({ ok: true, to: user.email })
    } catch (err) {
        return c.json({ error: err instanceof Error ? err.message : 'Could not send test email' }, 502)
    }
})

export default app
