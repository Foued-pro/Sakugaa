/**
 * Calages de la comparaison. Ils sont calculés dans le navigateur des visiteurs : le serveur ne peut
 * pas savoir si un résultat est vrai. Il n'est donc servi aux autres qu'une fois trouvé, à l'identique,
 * par deux connexions différentes, ou vérifié à la main dans /admin.
 */
import { MATCH_VERSION, PAIR, parseRecord, parseWrongFrame, sameRecord, type MatchRecord, type WrongFrame } from '../lib/match-record';
import { rateLimitKey } from '../lib/rate-limit';
import { hmac } from './crypto';
import { allowed, type AccountEnv, type Database } from './env';
import { fail, json, readJson } from './http';

const ROUTE = /^\/api\/match(\/feedback)?$/;
const MAX_BODY = 400_000;
/** Part des ouvertures où un visiteur refait la recherche, pour vérifier un calage déjà accepté. */
const RECHECK = 0.05;
/** Propositions gardées au plus pour une paire. */
const MAX_PROPOSALS = 8;
/** Propositions et avis, avec leurs empreintes, sont effacés après ce temps. */
const KEEP_SECONDS = 30 * 86_400;
const MAX_LISTED = 100;
/** Images qu'une même connexion peut signaler pour une paire. */
const MAX_WRONG = 30;

type Clips = [number, number];
const now = () => Math.floor(Date.now() / 1000);

/** Créées au premier besoin : rien à lancer à la mise en ligne. */
let ready: Promise<unknown> | null = null;
function prepare(db: Database): Promise<unknown> {
    ready ??= db.batch([
        // « verified » : contrôlé à la main. « doubted » : une vérification au hasard a trouvé autre chose.
        db.prepare(`CREATE TABLE IF NOT EXISTS matches (pair TEXT PRIMARY KEY, left_id INTEGER NOT NULL, right_id INTEGER NOT NULL, version INTEGER NOT NULL,
            result TEXT NOT NULL, verified INTEGER NOT NULL DEFAULT 0, doubted INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL) WITHOUT ROWID`),
        // « voter » : empreinte de la connexion, différente pour chaque paire.
        db.prepare(`CREATE TABLE IF NOT EXISTS match_proposals (pair TEXT NOT NULL, voter TEXT NOT NULL, version INTEGER NOT NULL, result TEXT NOT NULL,
            at INTEGER NOT NULL, PRIMARY KEY (pair, voter)) WITHOUT ROWID`),
        db.prepare(`CREATE TABLE IF NOT EXISTS match_feedback (pair TEXT NOT NULL, voter TEXT NOT NULL, left_id INTEGER NOT NULL, right_id INTEGER NOT NULL,
            good INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (pair, voter)) WITHOUT ROWID`),
        // Images où le dessin n'est pas le bon.
        db.prepare(`CREATE TABLE IF NOT EXISTS match_wrong (pair TEXT NOT NULL, voter TEXT NOT NULL, frame INTEGER NOT NULL, drawing INTEGER NOT NULL,
            time REAL NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (pair, voter, frame)) WITHOUT ROWID`),
    ]).catch(error => { ready = null; throw error; });
    return ready;
}

interface Stored { result: string; verified: number }
const stored = (db: Database, pair: string) =>
    db.prepare('SELECT result, verified FROM matches WHERE pair = ? AND (verified = 1 OR version = ?)').bind(pair, MATCH_VERSION).first<Stored>();

const voterOf = (request: Request, env: AccountEnv, pair: string) => hmac(env.ACCOUNT_KEY ?? 'sakugaa', `match|${pair}|${rateLimitKey(request)}`);

export function parseClips(value: unknown): Clips | null {
    if (!Array.isArray(value) || value.length !== 2) return null;
    const [left, right] = value.map(Number) as Clips;
    return [left, right].every(id => Number.isInteger(id) && id > 0 && id < 1e9) ? [left, right] : null;
}

/** Un calage vérifié à la main n'est remplacé que par un autre calage vérifié à la main. */
const store = (db: Database, pair: string, [left, right]: Clips, result: MatchRecord, verified: 0 | 1) => db.prepare(`
    INSERT INTO matches (pair, left_id, right_id, version, result, verified, doubted, at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)
    ON CONFLICT (pair) DO UPDATE SET left_id = excluded.left_id, right_id = excluded.right_id, version = excluded.version, result = excluded.result,
        verified = excluded.verified, doubted = 0, at = excluded.at WHERE excluded.verified = 1 OR matches.verified = 0`)
    .bind(pair, left, right, MATCH_VERSION, JSON.stringify(result), verified, now());

async function read(request: Request, pair: string, env: AccountEnv, db: Database): Promise<Response> {
    const row = await stored(db, pair);
    if (row) {
        // Vérification au hasard : ce visiteur cherche comme si rien n'était connu, et sa réponse est comparée.
        if (!row.verified && Math.random() < RECHECK) return json({ result: null });
        return json({ result: JSON.parse(row.result) });
    }
    // En attente de confirmation : seule la connexion qui l'a trouvé retrouve son propre résultat.
    const own = await db.prepare('SELECT result FROM match_proposals WHERE pair = ? AND voter = ? AND version = ?')
        .bind(pair, await voterOf(request, env, pair), MATCH_VERSION).first<{ result: string }>();
    return json({ result: own && JSON.parse(own.result) });
}

async function propose(request: Request, pair: string, clips: Clips, result: MatchRecord, env: AccountEnv, db: Database): Promise<Response> {
    const accepted = await stored(db, pair);
    if (accepted) {
        if (!accepted.verified && !sameRecord(JSON.parse(accepted.result), result)) await db.prepare('UPDATE matches SET doubted = 1 WHERE pair = ?').bind(pair).run();
        return json({ ok: true });
    }
    const voter = await voterOf(request, env, pair);
    const { results } = await db.prepare('SELECT voter, result FROM match_proposals WHERE pair = ? AND version = ?').bind(pair, MATCH_VERSION).all<{ voter: string; result: string }>();
    const others = results.filter(row => row.voter !== voter);
    if (others.some(row => sameRecord(JSON.parse(row.result), result))) {
        await db.batch([store(db, pair, clips, result, 0), db.prepare('DELETE FROM match_proposals WHERE pair = ?').bind(pair)]);
    } else if (others.length < MAX_PROPOSALS) {
        await db.prepare('INSERT OR REPLACE INTO match_proposals (pair, voter, version, result, at) VALUES (?, ?, ?, ?, ?)')
            .bind(pair, voter, MATCH_VERSION, JSON.stringify(result), now()).run();
    }
    return json({ ok: true });
}

/** Répond à /api/match ; null pour tout le reste du site. */
export async function matchResponse(request: Request, url: URL, env: AccountEnv): Promise<Response | null> {
    const route = url.pathname.match(ROUTE);
    if (!route) return null;
    if (!env.DB) return fail(503, 'unavailable');
    const feedback = Boolean(route[1]);
    try {
        if (request.method === 'GET' && !feedback) {
            const pair = url.searchParams.get('pair') ?? '';
            if (!PAIR.test(pair)) return fail(400, 'invalid');
            await prepare(env.DB);
            return await read(request, pair, env, env.DB);
        }
        if (request.method !== 'POST') return fail(405, 'method');
        if (request.headers.get('origin') !== url.origin) return fail(403, 'origin');
        if (!await allowed(env.ACCOUNT_LIMIT, `match:${rateLimitKey(request)}`)) return fail(429, 'slow');
        const body = await readJson(request, MAX_BODY);
        const clips = parseClips(body?.clips);
        if (!body || typeof body.pair !== 'string' || !PAIR.test(body.pair) || !clips) return fail(400, 'invalid');
        await prepare(env.DB);
        if (feedback) {
            if (typeof body.good !== 'boolean') return fail(400, 'invalid');
            const voter = await voterOf(request, env, body.pair);
            const statements = [env.DB.prepare('INSERT OR REPLACE INTO match_feedback (pair, voter, left_id, right_id, good, at) VALUES (?, ?, ?, ?, ?, ?)')
                .bind(body.pair, voter, ...clips, body.good ? 1 : 0, now())];
            const wrong = body.good ? null : parseWrongFrame(body.wrong);
            if (wrong) {
                statements.push(env.DB.prepare(`INSERT OR REPLACE INTO match_wrong (pair, voter, frame, drawing, time, at)
                    SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE (SELECT COUNT(*) FROM match_wrong WHERE pair = ?1 AND voter = ?2) < ?7`)
                    .bind(body.pair, voter, wrong.frame, wrong.drawing, wrong.time, now(), MAX_WRONG));
            }
            await env.DB.batch(statements);
            return json({ ok: true });
        }
        const result = parseRecord(body.result);
        return result ? await propose(request, body.pair, clips, result, env, env.DB) : fail(400, 'invalid');
    } catch (error) {
        console.error('Calages', error instanceof Error ? error.message : 'erreur inconnue');
        return fail(500, 'server');
    }
}

export interface MatchToCheck { pair: string; leftId: number; rightId: number; good: number; bad: number; doubted: number; verified: number; last: number; wrong: (WrongFrame & { votes: number })[] }
export interface MatchOverview { list: MatchToCheck[]; accepted: number; verified: number; waiting: number }

/** Pour /admin : calages critiqués ou mis en doute, les plus critiqués d'abord. */
export async function matchesToCheck(db: Database): Promise<MatchOverview> {
    await prepare(db);
    const [list, counts, waiting, wrong] = await Promise.all([
        db.prepare(`
            WITH votes AS (SELECT pair, MAX(left_id) AS l, MAX(right_id) AS r, SUM(good) AS good, SUM(1 - good) AS bad, MAX(at) AS last FROM match_feedback GROUP BY pair)
            SELECT v.pair, v.l AS leftId, v.r AS rightId, v.good, v.bad, COALESCE(m.doubted, 0) AS doubted, COALESCE(m.verified, 0) AS verified, v.last
                FROM votes v LEFT JOIN matches m ON m.pair = v.pair WHERE v.bad > 0
            UNION ALL
            SELECT m.pair, m.left_id, m.right_id, COALESCE(v.good, 0), 0, 1, m.verified, m.at
                FROM matches m LEFT JOIN votes v ON v.pair = m.pair WHERE m.doubted = 1 AND COALESCE(v.bad, 0) = 0
            ORDER BY 5 DESC, 8 DESC LIMIT ?`).bind(MAX_LISTED).all<Omit<MatchToCheck, 'wrong'>>(),
        db.prepare('SELECT COUNT(*) AS accepted, COALESCE(SUM(verified), 0) AS verified FROM matches').first<{ accepted: number; verified: number }>(),
        db.prepare('SELECT COUNT(DISTINCT pair) AS waiting FROM match_proposals').first<{ waiting: number }>(),
        db.prepare('SELECT pair, frame, MAX(drawing) AS drawing, MAX(time) AS time, COUNT(*) AS votes FROM match_wrong GROUP BY pair, frame ORDER BY frame LIMIT ?').bind(MAX_LISTED * MAX_WRONG)
            .all<WrongFrame & { pair: string; votes: number }>(),
    ]);
    return { list: list.results.map(row => ({ ...row, wrong: wrong.results.filter(({ pair }) => pair === row.pair) })), accepted: counts?.accepted ?? 0, verified: counts?.verified ?? 0, waiting: waiting?.waiting ?? 0 };
}

const forget = (db: Database, pair: string) => ['match_proposals', 'match_feedback', 'match_wrong'].map(table => db.prepare(`DELETE FROM ${table} WHERE pair = ?`).bind(pair));

/** Décision prise à la main : ces deux vidéos ne vont pas ensemble. */
export async function refuseMatch(db: Database, pair: string, clips: Clips): Promise<void> {
    await prepare(db);
    await db.batch([store(db, pair, clips, { pieces: null }, 1), ...forget(db, pair)]);
}

/** Le calage gardé est oublié : la recherche repart de zéro chez les prochains visiteurs. */
export async function redoMatch(db: Database, pair: string): Promise<void> {
    await prepare(db);
    await db.batch([db.prepare('DELETE FROM matches WHERE pair = ?').bind(pair), ...forget(db, pair)]);
}

/** Le calage critiqué est bon : les avis sont effacés, et il n'est plus remis en cause. */
export async function keepMatch(db: Database, pair: string): Promise<void> {
    await prepare(db);
    await db.batch([
        db.prepare('UPDATE matches SET verified = 1, doubted = 0 WHERE pair = ?').bind(pair),
        db.prepare('DELETE FROM match_feedback WHERE pair = ?').bind(pair),
        db.prepare('DELETE FROM match_wrong WHERE pair = ?').bind(pair),
    ]);
}

/** Efface les vieilles empreintes (toutes les 15 minutes, voir worker.ts). */
export async function cleanMatches(env: AccountEnv): Promise<void> {
    const db = env.DB;
    if (!db) return;
    await prepare(db);
    await db.batch(['match_proposals', 'match_feedback', 'match_wrong'].map(table => db.prepare(`DELETE FROM ${table} WHERE at < ?`).bind(now() - KEEP_SECONDS)));
}
