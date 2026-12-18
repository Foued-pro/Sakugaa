/**
 * Comptes, favoris et commentaires. Servi directement par le Worker, sans démarrer
 * Next, pour tenir dans les 10 ms de calcul de l'offre gratuite.
 * Règle : hors modération, chaque requête SQL qui modifie quelque chose porte
 * l'identifiant du compte connecté, jamais un identifiant envoyé par le navigateur.
 */
import { MAX_FAVORITES, mentions, parseComment, parseName, REPORT_REASONS } from '../lib/account-rules';
import { rateLimitKey } from '../lib/rate-limit';
import { collectStats, tidyEmpty, type AnalyticsEnv } from './analytics';
import { saveAvatar, serveAvatar } from './avatar';
import { allowed, isReady, siteOrigin, type AccountEnv, type ReadyEnv } from './env';
import { finishLogin, startLogin } from './google';
import { clearedCookies, currentUser, now, type SessionUser } from './session';

const ROUTES = /^\/api\/(auth|me|avatar|favorites|comments|notifications|admin)(\/|$)/;
const MAX_BODY = 1_000_000;
const PAGE = 20;
/** Réponses envoyées au plus pour une page de discussions. */
const MAX_REPLIES = 300;
const COMMENTS_PER_DAY = 50;
/** Supprimer un compte : la connexion doit dater de moins de dix minutes. */
const RECENT = 600;
/** La modération redemande une connexion au bout de douze heures. */
const ADMIN_SESSION = 43_200;

interface Context { waitUntil(task: Promise<unknown>): void }

function json(data: unknown, status = 200, cookies: string[] = []): Response {
    const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    for (const cookie of cookies) headers.append('Set-Cookie', cookie);
    return new Response(JSON.stringify(data), { status, headers });
}
const fail = (status: number, error: string) => json({ error }, status);

/** Corps JSON, ou null s'il est trop gros ou illisible. */
async function readJson(request: Request): Promise<Record<string, unknown> | null> {
    if (!request.headers.get('content-type')?.startsWith('application/json') || !request.body) return null;
    const decoder = new TextDecoder();
    let size = 0;
    let text = '';
    for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
        size += chunk.byteLength;
        if (size > MAX_BODY) return null;
        text += decoder.decode(chunk, { stream: true });
    }
    try {
        const body: unknown = JSON.parse(text + decoder.decode());
        return typeof body === 'object' && body !== null && !Array.isArray(body) ? body as Record<string, unknown> : null;
    } catch {
        return null;
    }
}

/** Numéro de clip ou de commentaire. */
const parseId = (value: unknown) => {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 && id < 1e9 ? id : null;
};

/** Ne garde que les champs attendus : ce que le navigateur envoie n'est jamais recopié tel quel. */
function parseClip(value: unknown) {
    if (typeof value !== 'object' || value === null) return null;
    const clip = value as Record<string, unknown>;
    const id = parseId(clip.id);
    if (!id) return null;
    const text = (key: string, max: number) => {
        const field = clip[key];
        return typeof field === 'string' ? field.slice(0, max) : '';
    };
    const address = (key: string) => {
        const path = text(key, 500);
        return /^(\/(?![/\\])|https:\/\/(www\.)?sakugabooru\.com\/)/.test(path) ? path : '';
    };
    return {
        id,
        title: text('title', 200),
        animators: text('animators', 300),
        score: Math.trunc(Number(clip.score)) || 0,
        isVideo: clip.isVideo === true,
        videoSrc: address('videoSrc'),
        frame: address('frame'),
        poster: address('poster'),
        explicit: clip.explicit === true,
        comparable: clip.comparable === true,
    };
}

async function listFavorites(env: ReadyEnv, userId: string): Promise<unknown[]> {
    const { results } = await env.DB.prepare('SELECT clip FROM favorites WHERE user_id = ? ORDER BY added_at DESC LIMIT ?')
        .bind(userId, MAX_FAVORITES).all<{ clip: string }>();
    return results.map(row => JSON.parse(row.clip) as unknown);
}

async function favorites(request: Request, id: string | undefined, env: ReadyEnv, user: SessionUser): Promise<Response> {
    if (request.method === 'GET') return json({ clips: await listFavorites(env, user.id) });
    if (request.method === 'DELETE') {
        await env.DB.prepare('DELETE FROM favorites WHERE user_id = ? AND clip_id = ?').bind(user.id, parseId(id)).run();
        return json({ ok: true });
    }
    if (request.method !== 'PUT') return fail(405, 'method');
    const body = await readJson(request);
    if (!Array.isArray(body?.clips) || body.clips.length > MAX_FAVORITES) return fail(400, 'invalid');
    const clips = body.clips.map(parseClip).filter(clip => clip !== null);
    // Un seul envoi pour toute la liste : le premier reste le plus récent.
    const at = Date.now();
    const rows = JSON.stringify(clips.map((clip, i) => ({ id: clip.id, clip: JSON.stringify(clip), at: at - i })));
    await env.DB.prepare(`
        INSERT INTO favorites (user_id, clip_id, clip, added_at)
        SELECT ?1, value ->> 'id', value ->> 'clip', value ->> 'at' FROM json_each(?2)
        WHERE (SELECT COUNT(*) FROM favorites WHERE user_id = ?1) + json_array_length(?2) <= ?3
        ON CONFLICT (user_id, clip_id) DO NOTHING`).bind(user.id, rows, MAX_FAVORITES).run();
    return json({ clips: await listFavorites(env, user.id) });
}

async function listComments(url: URL, env: ReadyEnv, user: SessionUser | null): Promise<Response> {
    const clip = parseId(url.searchParams.get('clip'));
    if (!clip) return fail(400, 'invalid');
    const select = `
        SELECT c.id, c.body, c.created_at AS createdAt, u.name, a.id AS avatar, c.user_id = ?1 AS mine, c.root_id AS root
        FROM comments c JOIN users u ON u.id = c.user_id LEFT JOIN avatars a ON a.user_id = u.id`;
    type Row = { id: number; body: string; createdAt: number; name: string; avatar: string | null; mine: number; root: number | null };
    const viewer = user?.id ?? '';
    const { results } = await env.DB.prepare(`${select}
        WHERE c.clip_id = ?2 AND c.root_id IS NULL AND c.id < ?3 AND u.banned = 0 ORDER BY c.id DESC LIMIT ?4`)
        .bind(viewer, clip, parseId(url.searchParams.get('before')) ?? 1e12, PAGE + 1).all<Row>();
    const threads = results.slice(0, PAGE);
    const replies = threads.length
        ? (await env.DB.prepare(`${select}
            WHERE c.root_id IN (SELECT value FROM json_each(?2)) AND u.banned = 0 ORDER BY c.id LIMIT ?3`)
            .bind(viewer, JSON.stringify(threads.map(thread => thread.id)), MAX_REPLIES).all<Row>()).results
        : [];
    const clean = ({ root: _, ...row }: Row) => ({ ...row, mine: row.mine === 1 });
    return json({
        comments: threads.map(thread => ({ ...clean(thread), replies: replies.filter(reply => reply.root === thread.id).map(clean) })),
        more: results.length > PAGE,
    });
}

/** Compte les messages du jour, même supprimés ensuite : chacun envoie un e-mail. */
async function underQuota(env: ReadyEnv, userId: string): Promise<boolean> {
    const day = Math.floor(now() / 86_400);
    const count = () => env.DB.prepare(`
        INSERT INTO comment_quota (user_id, day, used) VALUES (?1, ?2, 1)
        ON CONFLICT (user_id) DO UPDATE SET used = iif(day = ?2, used + 1, 1), day = ?2 RETURNING used`)
        .bind(userId, day).first<{ used: number }>();
    const row = await count().catch(async () => {
        // Créée au premier besoin.
        await env.DB.prepare('CREATE TABLE IF NOT EXISTS comment_quota (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, day INTEGER NOT NULL, used INTEGER NOT NULL)').run();
        return count();
    });
    return (row?.used ?? 1) <= COMMENTS_PER_DAY;
}

async function writeComment(request: Request, env: ReadyEnv, user: SessionUser, ctx: Context): Promise<Response> {
    if (!user.name) return fail(403, 'name');
    const body = await readJson(request);
    const clip = parseId(body?.clip);
    const text = parseComment(body?.body);
    if (!clip || !text) return fail(400, 'invalid');
    if (!await allowed(env.COMMENT_LIMIT, user.id)) return fail(429, 'slow');

    const replied = body?.replyTo === undefined ? null : await env.DB.prepare(
        'SELECT c.user_id AS author, COALESCE(c.root_id, c.id) AS root FROM comments c JOIN users u ON u.id = c.user_id WHERE c.id = ? AND c.clip_id = ? AND u.banned = 0'
    ).bind(parseId(body.replyTo), clip).first<{ author: string; root: number }>();
    if (body?.replyTo !== undefined && !replied) return fail(404, 'missing');

    if (!await underQuota(env, user.id)) return fail(429, 'slow');
    const row = await env.DB.prepare('INSERT INTO comments (clip_id, user_id, body, created_at, root_id) VALUES (?, ?, ?, ?, ?) RETURNING id')
        .bind(clip, user.id, text, now(), replied?.root ?? null).first<{ id: number }>();
    if (!row) return fail(500, 'server');

    const names = mentions(text);
    if (replied || names.length) {
        await env.DB.prepare(`
            INSERT INTO notifications (user_id, comment_id)
            SELECT id, ?1 FROM users WHERE banned = 0 AND id <> ?2 AND (id = ?3 OR name IN (SELECT value FROM json_each(?4)))`)
            .bind(row.id, user.id, replied?.author ?? '', JSON.stringify(names)).run();
    }
    // Prévient l'administrateur, sauf pour ses propres messages. Sans le texte : rien de piégé n'arrive dans sa boîte.
    if (!user.admin && env.EMAIL && env.CONTACT_EMAIL) {
        ctx.waitUntil(env.EMAIL.send({
            to: env.CONTACT_EMAIL,
            from: { email: 'contact@sakugaa.com', name: 'Sakugaa' },
            subject: `[Sakugaa] ${replied ? 'Nouvelle réponse' : 'Nouveau commentaire'} de ${user.name}`,
            text: `${user.name} a écrit ${replied ? 'une réponse' : 'un commentaire'} sur le clip ${clip}.\n\nLe lire : ${siteOrigin(env)}/clips/${clip}#comment-${row.id}\nModérer : ${siteOrigin(env)}/account`,
        }).catch(() => console.error('Commentaire : e-mail non envoyé')));
    }
    return json({ comment: { id: row.id, body: text, createdAt: now(), name: user.name, avatar: user.avatar, mine: true } }, 201);
}

async function notifications(request: Request, action: string | undefined, env: ReadyEnv, user: SessionUser): Promise<Response> {
    if (request.method === 'GET' && !action) {
        const { results } = await env.DB.prepare(`
            SELECT c.id, c.clip_id AS clipId, c.body, c.created_at AS createdAt, u.name, a.id AS avatar, n.seen
            FROM notifications n JOIN comments c ON c.id = n.comment_id JOIN users u ON u.id = c.user_id LEFT JOIN avatars a ON a.user_id = u.id
            WHERE n.user_id = ? AND u.banned = 0 ORDER BY n.comment_id DESC LIMIT 30`).bind(user.id).all<{ seen: number }>();
        return json({ notifications: results.map(row => ({ ...row, seen: row.seen === 1 })) });
    }
    if (request.method === 'POST' && action === 'seen') {
        await env.DB.prepare('UPDATE notifications SET seen = 1 WHERE user_id = ? AND seen = 0').bind(user.id).run();
        return json({ ok: true });
    }
    return fail(405, 'method');
}

async function report(request: Request, id: number, env: ReadyEnv, user: SessionUser, ctx: Context): Promise<Response> {
    const reason = String((await readJson(request))?.reason);
    if (!Object.hasOwn(REPORT_REASONS, reason)) return fail(400, 'invalid');
    if (!await allowed(env.COMMENT_LIMIT, `report:${user.id}`)) return fail(429, 'slow');
    const { meta } = await env.DB.prepare(`
        INSERT INTO reports (comment_id, user_id, reason, created_at)
        SELECT id, ?2, ?3, ?4 FROM comments WHERE id = ?1 AND user_id <> ?2
        ON CONFLICT DO NOTHING`).bind(id, user.id, reason, now()).run();
    const count = meta.changes
        ? await env.DB.prepare('SELECT COUNT(*) AS n FROM reports WHERE comment_id = ?').bind(id).first<{ n: number }>()
        : null;
    // Un seul e-mail par commentaire, au premier signalement.
    if (count?.n === 1 && env.EMAIL && env.CONTACT_EMAIL) {
        ctx.waitUntil(env.EMAIL.send({
            to: env.CONTACT_EMAIL,
            from: { email: 'contact@sakugaa.com', name: 'Sakugaa' },
            subject: '[Sakugaa] Commentaire signalé',
            text: `Un commentaire a été signalé (${reason}).\n\nÀ vérifier ici : ${siteOrigin(env)}/account`,
        }).catch(() => console.error('Signalement : e-mail non envoyé')));
    }
    return json({ ok: true });
}

async function comments(request: Request, url: URL, [id, action]: string[], env: ReadyEnv, user: SessionUser | null, ctx: Context): Promise<Response> {
    if (request.method === 'GET' && !id) return listComments(url, env, user);
    if (!user) return fail(401, 'signin');
    if (request.method === 'POST' && !id) return writeComment(request, env, user, ctx);
    const comment = parseId(id);
    if (!comment) return fail(404, 'missing');
    if (request.method === 'DELETE' && !action) {
        const { meta } = await env.DB.prepare('DELETE FROM comments WHERE id = ? AND user_id = ?').bind(comment, user.id).run();
        return meta.changes ? json({ ok: true }) : fail(404, 'missing');
    }
    if (request.method === 'POST' && action === 'report') return report(request, comment, env, user, ctx);
    return fail(405, 'method');
}

async function moderate(request: Request, [kind, id = '', action]: string[], env: ReadyEnv, user: SessionUser): Promise<Response> {
    // Même réponse qu'une adresse inconnue : rien n'indique que la modération est ici.
    if (!user.admin) return fail(404, 'missing');
    if (now() - user.since > ADMIN_SESSION) return fail(403, 'recent');
    const columns = 'c.id, c.body, c.clip_id AS clipId, c.created_at AS createdAt, u.id AS userId, u.name, a.id AS avatar';
    const own = (row: { userId: string }) => ({ ...row, own: row.userId === user.id });
    if (request.method === 'GET' && kind === 'stats') {
        const asked = Number(new URL(request.url).searchParams.get('days'));
        const days = [1, 7, 30].includes(asked) ? asked : 7;
        return json(await collectStats(env as AnalyticsEnv, days));
    }
    if (request.method === 'POST' && kind === 'tidy') {
        await tidyEmpty(env.DB);
        return json({ ok: true });
    }
    if (request.method === 'GET' && kind === 'comments') {
        const before = parseId(new URL(request.url).searchParams.get('before')) ?? 1e12;
        const { results } = await env.DB.prepare(`
            SELECT ${columns} FROM comments c JOIN users u ON u.id = c.user_id LEFT JOIN avatars a ON a.user_id = u.id
            WHERE c.id < ? AND u.banned = 0 ORDER BY c.id DESC LIMIT ?`).bind(before, PAGE + 1).all<{ userId: string }>();
        return json({ messages: results.slice(0, PAGE).map(own), more: results.length > PAGE });
    }
    if (request.method === 'GET' && kind === 'reports') {
        const { results } = await env.DB.prepare(`
            SELECT ${columns},
                   GROUP_CONCAT(DISTINCT r.reason) AS reasons, COUNT(*) AS count
            FROM reports r JOIN comments c ON c.id = r.comment_id JOIN users u ON u.id = c.user_id LEFT JOIN avatars a ON a.user_id = u.id
            WHERE u.banned = 0 GROUP BY c.id ORDER BY count DESC, c.id DESC LIMIT 100`).all<{ userId: string }>();
        const blocked = await env.DB.prepare('SELECT id, name FROM users WHERE banned = 1 ORDER BY name LIMIT 200').all();
        return json({ reports: results.map(own), blocked: blocked.results });
    }
    if (request.method !== 'POST') return fail(405, 'method');
    if (kind === 'comments' && action === 'keep') {
        await env.DB.prepare('DELETE FROM reports WHERE comment_id = ?').bind(parseId(id)).run();
    } else if (kind === 'comments' && action === 'remove') {
        await env.DB.prepare('DELETE FROM comments WHERE id = ?').bind(parseId(id)).run();
    } else if (kind === 'users' && action === 'avatar') {
        await env.DB.prepare('DELETE FROM avatars WHERE user_id = ?').bind(id).run();
    } else if (kind === 'users' && action === 'unban') {
        await env.DB.prepare('UPDATE users SET banned = 0 WHERE id = ?').bind(id).run();
    } else if (kind === 'users' && action === 'ban' && id !== user.id) {
        await env.DB.batch([
            env.DB.prepare('UPDATE users SET banned = 1 WHERE id = ?').bind(id),
            env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
        ]);
    } else {
        return fail(404, 'missing');
    }
    return json({ ok: true });
}

async function rename(request: Request, env: ReadyEnv, user: SessionUser): Promise<Response> {
    const name = parseName((await readJson(request))?.name);
    if (!name) return fail(400, 'invalid');
    try {
        await env.DB.prepare('UPDATE users SET name = ? WHERE id = ?').bind(name, user.id).run();
    } catch (error) {
        if (/UNIQUE/i.test(String(error))) return fail(409, 'taken');
        throw error;
    }
    return json({ name });
}

async function me(request: Request, action: string | undefined, env: ReadyEnv, user: SessionUser | null): Promise<Response> {
    if (request.method === 'GET') {
        if (!user) return json({ user: null }, 200, clearedCookies());
        const row = await env.DB.prepare(`
            SELECT COUNT(*) AS unread FROM notifications n JOIN comments c ON c.id = n.comment_id JOIN users u ON u.id = c.user_id
            WHERE n.user_id = ? AND n.seen = 0 AND u.banned = 0`).bind(user.id).first<{ unread: number }>();
        return json({ user: { id: user.id, name: user.name, avatar: user.avatar, admin: user.admin, unread: row?.unread ?? 0 } });
    }
    if (!user) return fail(401, 'signin');
    if (request.method === 'PUT' && action === 'name') return rename(request, env, user);
    if (request.method === 'PUT' && action === 'avatar') {
        if (!await allowed(env.COMMENT_LIMIT, `avatar:${user.id}`)) return fail(429, 'slow');
        const avatar = await saveAvatar(request, env, user.id);
        return avatar ? json({ avatar }) : fail(400, 'image');
    }
    if (request.method === 'DELETE' && action === 'avatar') {
        await env.DB.prepare('DELETE FROM avatars WHERE user_id = ?').bind(user.id).run();
        return json({ avatar: null });
    }
    if (request.method === 'DELETE' && !action) {
        if (now() - user.since > RECENT) return fail(403, 'recent');
        // Sessions, photo, favoris, commentaires et signalements partent avec le compte.
        await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id).run();
        return json({ ok: true }, 200, clearedCookies());
    }
    return fail(405, 'method');
}

async function signOut(everywhere: boolean, env: ReadyEnv, user: SessionUser | null): Promise<Response> {
    if (user) {
        await (everywhere
            ? env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id)
            : env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(user.tokenHash)).run();
    }
    return json({ ok: true }, 200, clearedCookies());
}

async function route(request: Request, url: URL, env: ReadyEnv, ctx: Context): Promise<Response> {
    const [area, ...parts] = url.pathname.slice('/api/'.length).split('/').filter(Boolean);
    const reading = request.method === 'GET';
    // Une autre page web ne peut rien faire au nom d'un visiteur connecté.
    if (!reading && request.headers.get('origin') !== siteOrigin(env)) return fail(403, 'origin');

    if (area === 'auth' && reading) {
        if (!await allowed(env.LOGIN_LIMIT, rateLimitKey(request))) return Response.redirect(`${siteOrigin(env)}/account?error=slow`, 302);
        if (parts[0] === 'google') return startLogin(url, env);
        if (parts[0] === 'callback') return finishLogin(request, url, env);
        return fail(404, 'missing');
    }

    if (area === 'avatar') return reading && parts[0] ? serveAvatar(parts[0], env) : fail(404, 'missing');

    const user = await currentUser(request, env);
    if (!reading && user && !await allowed(env.ACCOUNT_LIMIT, user.id)) return fail(429, 'slow');

    if (area === 'auth') return parts[0] === 'signout' && request.method === 'POST' ? signOut(parts[1] === 'everywhere', env, user) : fail(404, 'missing');
    if (area === 'me') return me(request, parts[0], env, user);
    if (area === 'comments') return comments(request, url, parts, env, user, ctx);
    if (!user) return area === 'admin' ? fail(404, 'missing') : fail(401, 'signin');
    if (area === 'favorites') return favorites(request, parts[0], env, user);
    if (area === 'notifications') return notifications(request, parts[0], env, user);
    return moderate(request, parts, env, user);
}

/** Répond aux adresses des comptes ; null pour tout le reste du site. */
export async function accountResponse(request: Request, url: URL, env: AccountEnv, ctx: Context): Promise<Response | null> {
    if (!ROUTES.test(url.pathname)) return null;
    if (!isReady(env)) return fail(503, 'unavailable');
    try {
        return await route(request, url, env, ctx);
    } catch (error) {
        console.error('Comptes', url.pathname, error instanceof Error ? error.message : 'erreur inconnue');
        return fail(500, 'server');
    }
}
