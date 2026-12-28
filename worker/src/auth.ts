import { createRemoteJWKSet, jwtVerify } from 'jose'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import { DEFAULT_TIERS } from './validation'

type JWKS = ReturnType<typeof createRemoteJWKSet>
const jwksCache = new Map<string, JWKS>()

export type Env = {
    DB: D1Database
    CLERK_SECRET_KEY?: string
    CLERK_PUBLISHABLE_KEY?: string
    CLERK_JWKS_URL?: string
    APP_URL?: string
    APP_ENV?: string
    RESEND_API_KEY?: string
    RESEND_FROM?: string
}

export type User = {
    id: string
    email: string | null
    slug: string
    timezone: string
    leap_day_rule: 'feb28' | 'mar1'
    ics_token: string
}

export function randomToken(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(16))
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export type AppEnv = { Bindings: Env; Variables: { user: User } }

export class HttpError extends Error {
    constructor(message: string, public status: ContentfulStatusCode) {
        super(message)
    }
}

// Fail closed: if no Clerk secret and request isn't local, never serve open private routes.
export function isProduction(env: Env, requestUrl: string): boolean {
    if (env.APP_ENV === 'production') return true
    if (!env.CLERK_SECRET_KEY) {
        const host = new URL(requestUrl).hostname
        return host !== 'localhost' && host !== '127.0.0.1'
    }
    return false
}

async function defaultSlug(userId: string, email: string | null): Promise<string> {
    const hint = (email?.split('@')[0] ?? 'friend')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 15) || 'friend'
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(userId)))
    const hex = Array.from(digest.slice(0, 4))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
    return `${hint}-${hex}`
}

export async function upsertUser(env: Env, id: string, email: string | null): Promise<User> {
    const slug = await defaultSlug(id, email)
    const created = await env.DB.prepare('INSERT OR IGNORE INTO users (id, email, slug, ics_token) VALUES (?, ?, ?, ?)')
        .bind(id, email, slug, randomToken())
        .run()
    if (created.meta.changes) {
        // Seed default tiers only on first user creation (idempotent, no extra writes later).
        await env.DB.batch(DEFAULT_TIERS.map((name) =>
            env.DB.prepare('INSERT OR IGNORE INTO tiers (user_id, name) VALUES (?, ?)').bind(id, name),
        ))
    }
    const row = await env.DB.prepare('SELECT id, email, slug, timezone, leap_day_rule, ics_token FROM users WHERE id = ?')
        .bind(id)
        .first<User>()
    if (!row) throw new HttpError('Failed to load user', 500)
    return row
}

function clerkHost(publishableKey?: string): string | null {
    if (!publishableKey) return null
    try {
        const encoded = publishableKey.replace(/^pk_(test|live)_/, '')
        if (!encoded || encoded === publishableKey) return null
        return atob(encoded).replace(/\$$/, '')
    } catch {
        return null
    }
}

// Verify Clerk session token (signature + expiry + issuer + active status) using jose.
// Using api.clerk.com/v1/jwks with the secret key avoids custom-domain DNS CNAMEs
// (which cannot be set on *.pages.dev domains). JWKS is cached per Worker isolate.
export async function verifyClerkToken(env: Env, token: string): Promise<{ sub: string; email: string | null }> {
    if (!env.CLERK_SECRET_KEY) throw new HttpError('Clerk secret key is missing', 500)
    const issuer = clerkHost(env.CLERK_PUBLISHABLE_KEY)
    const jwksUrl = env.CLERK_JWKS_URL ?? 'https://api.clerk.com/v1/jwks'
    if (!issuer && !env.CLERK_JWKS_URL) throw new HttpError('Clerk publishable key is missing', 500)
    const secretKey = env.CLERK_SECRET_KEY
    const cacheKey = `${jwksUrl}|${secretKey}`
    let jwks = jwksCache.get(cacheKey)
    if (!jwks) {
        jwks = createRemoteJWKSet(new URL(jwksUrl), {
            cacheMaxAge: 300_000,
            headers: { Authorization: `Bearer ${secretKey}` },
        })
        jwksCache.set(cacheKey, jwks)
    }
    const { payload } = await jwtVerify(token, jwks, {
        ...(issuer ? { issuer: `https://${issuer}` } : {}),
    })
    if (!payload.sub) throw new HttpError('Invalid session', 401)
    // Clerk v2 session tokens carry sts ("active"); reject explicitly ended/revoked sessions.
    // sid is not required so legacy session tokens and custom JWT templates still work.
    if (payload.sts !== undefined && payload.sts !== 'active') {
        throw new HttpError('Inactive session', 401)
    }
    return { sub: payload.sub, email: typeof payload.email === 'string' ? payload.email : null }
}
