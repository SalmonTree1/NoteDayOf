import type { Env, User } from './auth'
import { daysUntilBirthday, localNow, type LeapRule } from './dates'
import { sendReminderEmail } from './email'
import type { Channel } from './validation'

type DueRow = {
    id: number
    user_id: string
    name: string
    birth_month: number
    birth_day: number
    birth_year: number | null
    notes: string | null
    phone: string | null
    telegram: string | null
    preferred_channel: Channel | null
    reminder_lead_days: number | null
    email: string
    timezone: string
    leap_day_rule: LeapRule
    logged_year: number | null
    logged_offset: number | null
}

export type CronSummary = { checked: number; sent: number; failed: number; skipped: number }

// Hourly cron: one D1 read, local-hour 08 filter in Worker, INSERT OR IGNORE claim for idempotency.
export async function runReminders(env: Env, now = new Date()): Promise<CronSummary> {
    const summary: CronSummary = { checked: 0, sent: 0, failed: 0, skipped: 0 }
    const year = now.getUTCFullYear()
    const { results } = await env.DB.prepare(`SELECT
        c.id, c.user_id, c.name, c.birth_month, c.birth_day, c.birth_year,
        c.notes, c.phone, c.telegram, c.preferred_channel, c.reminder_lead_days,
        u.email, u.timezone, u.leap_day_rule,
        rl.year AS logged_year, rl.offset_days AS logged_offset
      FROM contacts c
      JOIN users u ON u.id = c.user_id
      LEFT JOIN reminder_logs rl ON rl.contact_id = c.id AND rl.year IN (?, ?, ?)
      WHERE u.email IS NOT NULL AND u.email != ''`)
        .bind(year - 1, year, year + 1)
        .all<DueRow>()

    const rows = (results ?? []) as DueRow[]
    const localTimes = new Map<string, ReturnType<typeof localNow>>()
    const appUrl = env.APP_URL?.split(',')[0]?.trim() ?? 'https://notedayof.pages.dev'

    for (const row of rows) {
        let local = localTimes.get(row.user_id)
        if (!local) {
            local = localNow(row.timezone, now)
            localTimes.set(row.user_id, local)
        }
        // Staggered alerts fire at 08:00 in each user's own IANA timezone.
        if (local.hour !== 8) continue
        summary.checked++

        const lead = row.reminder_lead_days ?? 14
        if (lead === 0) continue // muted for this contact

        const today = { year: local.year, month: local.month, day: local.day }
        let claimedOffset = row.logged_year === today.year ? row.logged_offset : null
        const days = daysUntilBirthday(row.birth_month, row.birth_day, today, row.leap_day_rule)
        const offsets = [...new Set([0, 3, lead])]
        for (const offset of offsets) {
            if (days !== offset) continue
            // Deduplicate against the single batched read; INSERT OR IGNORE guards concurrent ticks.
            if (claimedOffset === offset) {
                summary.skipped++
                continue
            }
            const claim = await env.DB.prepare(
                `INSERT OR IGNORE INTO reminder_logs (user_id, contact_id, year, offset_days, status)
                 VALUES (?, ?, ?, ?, 'pending')`,
            ).bind(row.user_id, row.id, today.year, offset).run()
            if (!claim.meta.changes) {
                summary.skipped++
                continue
            }
            try {
                await sendReminderEmail(env, row.email, row, offset, today.year, appUrl)
                await env.DB.prepare(`UPDATE reminder_logs SET status = 'sent', error = NULL WHERE contact_id = ? AND year = ? AND offset_days = ?`)
                    .bind(row.id, today.year, offset).run()
                summary.sent++
                // Only one offset can match `days`, so stop after handling it.
                claimedOffset = offset
                break
            } catch (err) {
                const message = err instanceof Error ? err.message : 'Unknown send error'
                await env.DB.prepare(`UPDATE reminder_logs SET status = 'failed', error = ? WHERE contact_id = ? AND year = ? AND offset_days = ?`)
                    .bind(message.slice(0, 300), row.id, today.year, offset).run()
                summary.failed++
                claimedOffset = offset
                break
            }
        }
    }
    return summary
}
