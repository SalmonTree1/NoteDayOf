import { createMiddleware } from 'hono/factory'
import { HttpError, isProduction, upsertUser, verifyClerkToken, type AppEnv } from './auth'

export const corsMiddleware = createMiddleware<AppEnv>(async (c, next) => {
    const allowed = new Set([
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        ...(c.env.APP_URL ? c.env.APP_URL.split(',').map((s) => s.trim()) : []),
    ])
    const origin = c.req.header('Origin')
    if (origin && allowed.has(origin)) {
        c.header('Access-Control-Allow-Origin', origin)
        c.header('Vary', 'Origin')
        c.header('Access-Control-Allow-Credentials', 'true')
    }
    c.header('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    c.header('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS')
    c.header('Access-Control-Max-Age', '86400')
    c.header('X-Content-Type-Options', 'nosniff')
    c.header('X-Frame-Options', 'DENY')
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin')
    c.header('Cache-Control', 'no-store')
    if (c.req.method === 'OPTIONS') return c.body(null, 204)
    await next()
})

// Backend-enforced auth: every private route receives c.get('user') or 401/503.
export const authMiddleware = createMiddleware<AppEnv>(async (c, next) => {
    if (isProduction(c.env, c.req.url) && !c.env.CLERK_SECRET_KEY) {
        return c.json({ error: 'Authentication is not configured' }, 503)
    }

    if (!c.env.CLERK_SECRET_KEY) {
        // Local development only (wrangler dev on localhost).
        c.set('user', await upsertUser(c.env, 'local', null))
        return next()
    }

    const header = c.req.header('Authorization')
    const token = header?.startsWith('Bearer ') ? header.slice(7) : null
    if (!token) return c.json({ error: 'Unauthorized' }, 401)

    try {
        const { sub, email } = await verifyClerkToken(c.env, token)
        c.set('user', await upsertUser(c.env, sub, email))
    } catch (err) {
        if (err instanceof HttpError) return c.json({ error: err.message }, err.status)
        return c.json({ error: 'Invalid session token' }, 401)
    }
    await next()
})

// Simple D1-backed fixed-window rate limiter (no KV/Redis needed on free tier).
export async function allowRequest(
    db: D1Database,
    key: string,
    limit = 20,
    windowMs = 3_600_000,
): Promise<boolean> {
    const windowStart = Math.floor(Date.now() / windowMs) * windowMs
    const row = await db.prepare('SELECT count, window_start FROM rate_limits WHERE key = ?')
        .bind(key)
        .first<{ count: number; window_start: string }>()
    if (!row || Number(row.window_start) < windowStart) {
        await db.prepare(
            'INSERT INTO rate_limits (key, count, window_start) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = 1, window_start = excluded.window_start'
        ).bind(key, String(windowStart)).run()
        return true
    }
    if (row.count >= limit) return false
    await db.prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?').bind(key).run()
    return true
}
