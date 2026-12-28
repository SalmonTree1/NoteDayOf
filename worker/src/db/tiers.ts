export async function tierExists(db: D1Database, userId: string, name: string): Promise<boolean> {
    const row = await db.prepare('SELECT id FROM tiers WHERE user_id = ? AND name = ? COLLATE NOCASE')
        .bind(userId, name)
        .first()
    return Boolean(row)
}
