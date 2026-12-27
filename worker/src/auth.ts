import { createRemoteJWKSet, jwtVerify } from 'jose'
import type { ContentfulStatusCode } from 'hono/utils/http-status'

export type Env = {
    DB: D1Database
    CLERK_SECRET_KEY?: string
    CLERK_PUBLISHABLE_KEY?: string
    CLERK_JWKS_URL?: string
    APP_URL?: string
    APP_ENV?: string
}

export type User = {
    id: string
    email: string | null
    slug: string
    timezone: string
    leap_day_rule: 'feb28' | 'mar1'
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
        .slice(0, 20) || 'friend'
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(userId)))
    const hex = Array.from(digest.slice(0, 4))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
    return `${hint}-${hex}`
}

export async function upsertUser(env: Env, id: string, email: string | null): Promise<User> {
    const slug = await defaultSlug(id, email)
    await env.DB.prepare('INSERT OR IGNORE INTO users (id, email, slug) VALUES (?, ?, ?)')
        .bind(id, email, slug)
        .run()
    const row = await env.DB.prepare('SELECT id, email, slug, timezone, leap_day_rule FROM users WHERE id = ?')
        .bind(id)
        .first<User>()
    if (!row) throw new HttpError('Failed to load user', 500)
    return row
}

// Verify Clerk session token (signature + expiry) using jose + Clerk's JWKS API.
// Using api.clerk.com/v1/jwks with the secret key avoids custom-domain DNS CNAMEs
// (which cannot be set on *.pages.dev domains).
export async function verifyClerkToken(env: Env, token: string): Promise<{ sub: string; email: string | null }> {
    if (!env.CLERK_SECRET_KEY) throw new HttpError('Clerk secret key is missing', 500)
    const jwksUrl = env.CLERK_JWKS_URL ?? 'https://api.clerk.com/v1/jwks'
    const secretKey = env.CLERK_SECRET_KEY
    const jwks = createRemoteJWKSet(new URL(jwksUrl), {
        cacheMaxAge: 300_000,
        headers: { Authorization: `Bearer ${secretKey}` },
    })
    const { payload } = await jwtVerify(token, jwks)
    if (!payload.sub) throw new HttpError('Invalid session', 401)
    return { sub: payload.sub, email: typeof payload.email === 'string' ? payload.email : null }
}
