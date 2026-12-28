import type { Env } from './auth'
import type { Channel } from './validation'

type Recipient = {
    id: number
    name: string
    birth_year: number | null
    notes: string | null
    phone: string | null
    telegram: string | null
    preferred_channel: Channel | null
}

function escapeHtml(input: string): string {
    return input
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
}

export function wishText(name: string): string {
    const first = name.split(' ')[0] ?? name
    return `Happy birthday, ${first}! Hope your day is a good one.`
}

export function wishLink(channel: Channel, phone: string, telegram: string, message: string): string {
    const text = encodeURIComponent(message)
    const digits = phone.replace(/\D/g, '')
    if (channel === 'telegram') {
        const handle = telegram.replace(/^@/, '').trim()
        return handle ? `https://t.me/${handle}` : `https://t.me/share/url?url=&text=${text}`
    }
    if (channel === 'sms') return `sms:${digits}?body=${text}`
    return `https://wa.me/${digits}?text=${text}`
}

function channelLabel(channel: Channel): string {
    return channel === 'telegram' ? 'Telegram' : channel === 'sms' ? 'SMS' : 'WhatsApp'
}

function buildSubject(name: string, offsetDays: number): string {
    if (offsetDays === 0) return `Today is ${name}'s birthday`
    if (offsetDays === 1) return `${name}'s birthday is tomorrow`
    return `${name}'s birthday in ${offsetDays} days`
}

export async function sendReminderEmail(
    env: Env,
    to: string,
    contact: Recipient,
    offsetDays: number,
    year: number,
    appUrl: string,
): Promise<void> {
    if (!env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is missing')
    const from = env.RESEND_FROM ?? 'NoteDayOf <onboarding@resend.dev>'
    const channel = contact.preferred_channel ?? 'whatsapp'
    const wish = wishText(contact.name)
    const link = wishLink(channel, contact.phone ?? '', contact.telegram ?? '', wish)
    const profileUrl = `${appUrl.replace(/\/$/, '')}/contacts/${contact.id}`
    const age = contact.birth_year ? ` Turning ${year - contact.birth_year}.` : ''
    const excerpt = (contact.notes ?? '').trim().slice(0, 400)
    const heading = offsetDays === 0 ? `Today is ${contact.name}'s birthday.` : `${contact.name}'s birthday is in ${offsetDays} days.`
    const ctaLabel = `Open in ${channelLabel(channel)}`

    const html = `<div style="font-family:Geist,Arial,sans-serif;max-width:520px;color:#f4f4f5;background:#111111;padding:28px;border-radius:12px">
  <p style="font-family:monospace;font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:#71717a;margin:0 0 12px">notedayof</p>
  <h1 style="font-size:22px;font-weight:600;margin:0 0 12px">${escapeHtml(heading)}</h1>
  <p style="font-size:14px;line-height:1.6;color:#a1a1aa;margin:0 0 16px">${escapeHtml(age.trim()) || 'A good moment to reach out.'}</p>
  ${excerpt ? `<p style="font-size:13px;line-height:1.6;color:#a1a1aa;border-left:2px solid #a8322c;padding-left:12px;margin:0 0 20px">${escapeHtml(excerpt)}</p>` : ''}
  <a href="${escapeHtml(link)}" style="display:inline-block;background:#a8322c;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:999px;font-size:13px;font-weight:500">${ctaLabel} &rarr;</a>
  <p style="font-size:13px;line-height:1.6;color:#a1a1aa;margin:20px 0 0">&ldquo;${escapeHtml(wish)}&rdquo;</p>
  <p style="font-size:11px;color:#71717a;margin:20px 0 0">Dates worth keeping. <a href="${escapeHtml(profileUrl)}" style="color:#a1a1aa">View contact</a></p>
</div>`

    const text = [
        heading,
        age.trim() || 'A good moment to reach out.',
        excerpt ? `Notes: ${excerpt}` : '',
        `Wish: ${wish}`,
        `${ctaLabel}: ${link}`,
        profileUrl,
    ].filter(Boolean).join('\n\n')

    const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            from,
            to: [to],
            subject: buildSubject(contact.name, offsetDays),
            html,
            text,
        }),
    })
    if (!res.ok) {
        const detail = (await res.text()).slice(0, 300)
        throw new Error(`Resend ${res.status}: ${detail}`)
    }
}
