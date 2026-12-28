import { z } from 'zod'
import { zValidator } from '@hono/zod-validator'
import type { Context } from 'hono'

export const DEFAULT_TIERS = ['Inner Circle', 'Family', 'Friend', 'Work'] as const
export const tierSchema = z.string().trim().min(1, 'Tier name is required').max(40, 'Tier name max 40 chars')
export const createTierSchema = z.object({ name: tierSchema })
export const CHANNELS = ['whatsapp', 'telegram', 'sms'] as const
export type Channel = (typeof CHANNELS)[number]
export const LEAP_RULES = ['feb28', 'mar1'] as const
export const RESERVED_SLUGS = new Set(['api', 'admin', 'settings', 'pending', 'link', 'u', 'local', 'me', 'contacts'])

const MAX_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

export function isLeapYear(year: number): boolean {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

export function isValidMonthDay(month: number, day: number, year?: number | null): boolean {
    if (!Number.isInteger(month) || !Number.isInteger(day) || month < 1 || month > 12) return false
    if (day < 1 || day > (MAX_DAYS[month - 1] ?? 31)) return false
    if (month === 2 && day === 29 && year != null && !isLeapYear(year)) return false
    return true
}

const birthYear = z.number().int().min(1800)
    .refine((y) => y <= new Date().getUTCFullYear(), 'Birth year cannot be in the future')
    .nullable()

// Shared Zod failure shape: { error: "<first issue>" } with 400, matching our other handlers.
export function validateJson<T extends z.ZodType>(schema: T) {
    return zValidator('json', schema, (result, c: Context) => {
        if (!result.success) {
            return c.json({ error: result.error.issues[0]?.message ?? 'Invalid input' }, 400)
        }
    })
}

export const contactFieldsSchema = z.object({
    name: z.string().trim().min(1, 'Name is required').max(80),
    birth_month: z.number().int().min(1).max(12),
    birth_day: z.number().int().min(1).max(31),
    birth_year: birthYear.optional().default(null),
    notes: z.string().trim().max(2000).optional().default(''),
    tier: tierSchema.optional().default('Friend'),
    reminder_lead_days: z.number().int().min(0).max(365).nullable().optional().default(null),
})

export const createContactSchema = contactFieldsSchema.refine(
    (v) => isValidMonthDay(v.birth_month, v.birth_day, v.birth_year),
    { message: 'Invalid birth date', path: ['birth_day'] },
)

export const patchContactSchema = z.object({
    name: z.string().trim().min(1).max(80).optional(),
    notes: z.string().trim().max(2000).optional(),
    phone: z.string().trim().max(40).optional(),
    telegram: z.string().trim().max(64).optional(),
    preferred_channel: z.enum(CHANNELS).optional(),
    birth_year: birthYear.optional(),
    tier: tierSchema.optional(),
    reminder_lead_days: z.number().int().min(0).max(365).nullable().optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
}).refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' })

export const ideaSchema = z.object({ title: z.string().trim().min(1).max(120) })

export const giftSchema = z.object({
    title: z.string().trim().min(1).max(120),
    gifted_year: z.number().int().min(1900)
        .refine((y) => y <= new Date().getUTCFullYear(), 'Gift year cannot be in the future')
        .nullable().optional().default(null),
})

export const completeSchema = z.object({
    action: z.enum(['order_gift', 'send_wish']),
    year: z.number().int().min(2020).max(2100).optional(),
    done: z.boolean().optional(),
})

export const publicSubmissionSchema = z.object({
    name: z.string().trim().min(1, 'Name is required').max(80),
    birth_month: z.number().int().min(1).max(12),
    birth_day: z.number().int().min(1).max(31),
    birth_year: birthYear.optional().default(null),
    wishlist: z.string().trim().max(1000).optional().default(''),
    website: z.string().optional(), // honeypot
}).refine((v) => isValidMonthDay(v.birth_month, v.birth_day, v.birth_year), {
    message: 'Invalid birth date',
    path: ['birth_day'],
})

export const mergeSchema = z.object({ contact_id: z.number().int().min(1) })

export const settingsSchema = z.object({
    timezone: z.string().max(64).refine((tz) => {
        try {
            new Intl.DateTimeFormat('en-US', { timeZone: tz })
            return true
        } catch {
            return false
        }
    }, 'Unknown IANA timezone').optional(),
    leap_day_rule: z.enum(LEAP_RULES).optional(),
    slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{3,24}$/, 'slug must be 3-24 lowercase letters, numbers or hyphens').optional(),
}).refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' })
