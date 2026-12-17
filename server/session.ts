import { randomToken, sha256 } from './crypto';
import type { ReadyEnv } from './env';

const SESSION = '__Host-session';
/** Lisible par la page : évite d'interroger le serveur pour les visiteurs sans compte. Ne donne aucun droit. */
const HINT = 'signed_in';
const LIFETIME = 30 * 86_400;

export interface SessionUser {
    id: string;
    name: string | null;
    avatar: string | null;
    admin: boolean;
    /** Moment de la connexion, en secondes. */
    since: number;
    tokenHash: string;
}

export const now = () => Math.floor(Date.now() / 1000);

export function readCookie(request: Request, name: string): string | null {
    for (const part of (request.headers.get('cookie') ?? '').split(';')) {
        const at = part.indexOf('=');
        if (part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
    }
    return null;
}

/** « __Host- » et « Secure » : jamais envoyé en clair, ni partagé avec un sous-domaine. */
export const secretCookie = (name: string, value: string, maxAge: number) =>
    `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;

const sessionCookies = (token: string, maxAge: number) =>
    [secretCookie(SESSION, token, maxAge), `${HINT}=1; Path=/; Max-Age=${maxAge}; Secure; SameSite=Lax`];

export const clearedCookies = () => sessionCookies('', 0);

export async function createSession(request: Request, env: ReadyEnv, userId: string): Promise<string[]> {
    const token = randomToken();
    const previous = readCookie(request, SESSION);
    const statements = [
        env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now()),
        env.DB.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
            .bind(await sha256(token), userId, now(), now() + LIFETIME),
    ];
    if (previous) statements.push(env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(previous)));
    await env.DB.batch(statements);
    return sessionCookies(token, LIFETIME);
}

export async function currentUser(request: Request, env: ReadyEnv): Promise<SessionUser | null> {
    const token = readCookie(request, SESSION);
    if (!token || token.length > 100) return null;
    const tokenHash = await sha256(token);
    const row = await env.DB.prepare(
        'SELECT u.id, u.name, a.id AS avatar, s.created_at AS since FROM sessions s JOIN users u ON u.id = s.user_id LEFT JOIN avatars a ON a.user_id = u.id WHERE s.token_hash = ? AND s.expires_at > ? AND u.banned = 0'
    ).bind(tokenHash, now()).first<{ id: string; name: string | null; avatar: string | null; since: number }>();
    return row && { ...row, admin: Boolean(env.ADMIN_ID) && row.id === env.ADMIN_ID, tokenHash };
}
