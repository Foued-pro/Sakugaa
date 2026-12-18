/**
 * Statistiques du site, gardées dans Analytics Engine (jeu de données « sakugaa »).
 * Rien n'identifie une personne : ni cookie, ni adresse IP. Le « visiteur » est une
 * empreinte qui change chaque jour, pour compter les visiteurs uniques d'une journée.
 *
 * Une ligne = un point, toujours rangé de la même façon :
 *   index1  « req » (requête vue par le Worker), « view » (page vue dans un navigateur) ou « event »
 *   blob1   genre de requête (page, nav, frame, api…), « view », ou nom de l'événement
 *   blob2   chemin
 *   blob3   détail : recherche tapée, note d'erreur
 *   blob4   pays
 *   blob5   robot (vide pour un humain, « internal » quand le site s'appelle lui-même)
 *   blob6   empreinte du visiteur (pages vues et événements)
 *   blob7   site d'où vient le visiteur, « direct » si inconnu ; vide après l'arrivée
 *   blob8   titre de la page
 *   blob9   ville (pages vues)
 *   blob10  appareil : mobile, tablet ou desktop (pages vues)
 *   double1 code de réponse (requêtes)
 */
import { isReady, type AccountEnv } from './env';
import { currentUser } from './session';

export interface AnalyticsDataset {
    writeDataPoint(point: { indexes?: string[]; blobs?: string[]; doubles?: number[] }): void;
}

export interface AnalyticsEnv extends AccountEnv {
    ANALYTICS?: AnalyticsDataset;
    /** Jeton Cloudflare en lecture seule (« Account Analytics: Read »), pour relire les statistiques. */
    CF_ANALYTICS_TOKEN?: string;
    CF_ACCOUNT_ID?: string;
}

interface CfProperties { country?: string; city?: string; verifiedBotCategory?: string }

/** Robots qui se présentent comme tels, et outils qui ne sont pas des navigateurs. */
const BOT_AGENT = /(bot|crawl|spider|slurp|scrape|fetch|preview|monitor|curl|wget|python|go-http|java\/|okhttp|axios|node-fetch|headless|lighthouse|facebookexternalhit|whatsapp|telegram|discord|embedly|vercel|uptime)/i;
const NAMED_BOT = /([a-z0-9_.-]*(?:bot|crawler|spider)[a-z0-9_.-]*)/i;
const DATASET = 'sakugaa';
const cut = (text: string, length: number) => text.slice(0, length);

const INTERNAL = 'internal';
/** Moteurs de recherche reconnus par Cloudflare (Google, Bing…) : bienvenus, et ils se limitent eux-mêmes. */
const SEARCH_ENGINE = '(Search Engine Crawler)';

/** Appel du site à lui-même (miniatures, pages rafraîchies) : Cloudflare ajoute toujours une adresse aux visites venues de l'extérieur. */
export const isInternal = (request: Request) => !request.headers.has('cf-connecting-ip');

/** Les visites de l'admin ne comptent pas. Sans cookie de session, aucune lecture de la base. */
const isAdmin = async (request: Request, env: AnalyticsEnv) =>
    isReady(env) && Boolean((await currentUser(request, env).catch(() => null))?.admin);

/** Vide pour un humain ; sinon, de quel robot il s'agit. */
export function botLabel(request: Request): string {
    if (isInternal(request)) return INTERNAL;
    const cf = (request as Request & { cf?: CfProperties }).cf;
    const agent = request.headers.get('user-agent') ?? '';
    if (!agent) return 'no user-agent';
    const named = agent.match(NAMED_BOT)?.[1];
    if (cf?.verifiedBotCategory) return cut(`${named ?? 'verified'} (${cf.verifiedBotCategory})`, 80);
    if (BOT_AGENT.test(agent)) return cut(named ?? agent.match(BOT_AGENT)?.[1]?.toLowerCase() ?? 'tool', 80);
    return '';
}

const country = (request: Request) => (request as Request & { cf?: CfProperties }).cf?.country ?? '';
const city = (request: Request) => cut((request as Request & { cf?: CfProperties }).cf?.city ?? '', 80);

/** D'après le navigateur annoncé. Un iPad récent se présente comme un Mac : il compte comme ordinateur. */
function deviceOf(request: Request): string {
    const agent = request.headers.get('user-agent') ?? '';
    if (/ipad|tablet|android(?!.*mobile)/i.test(agent)) return 'tablet';
    return /mobi|iphone|ipod/i.test(agent) ? 'mobile' : 'desktop';
}

/**
 * D'où vient le visiteur. « utm_source » passe en premier : ChatGPT l'ajoute à ses liens,
 * alors que le navigateur ne transmet pas toujours le site précédent.
 */
function sourceOf(address: URL, ref: unknown): string {
    const tagged = address.searchParams.get('utm_source')?.trim().toLowerCase().replace(/^www\./, '');
    if (tagged && /^[a-z0-9._-]{1,100}$/.test(tagged)) return tagged;
    if (typeof ref !== 'string' || !ref) return 'direct';
    try {
        const host = new URL(ref).hostname.replace(/^www\./, '');
        return host === 'sakugaa.com' ? '' : cut(host, 100);
    } catch {
        return '';
    }
}

export type RequestKind = 'page' | 'nav' | 'frame' | 'api' | 'next' | 'other';

export function requestKind(request: Request, url: URL): RequestKind {
    if (url.pathname.startsWith('/api/frame/')) return 'frame';
    if (url.pathname.startsWith('/api/')) return 'api';
    if (url.pathname.startsWith('/_next/')) return 'next';
    if (url.searchParams.has('_rsc') || request.headers.has('rsc')) return 'nav';
    if (url.pathname.includes('.')) return 'other';
    return 'page';
}

/** Une requête vue par le Worker. Les miniatures sont regroupées, sauf en cas d'incident : on garde alors laquelle. */
export async function logRequest(env: AnalyticsEnv, request: Request, url: URL, status: number, note = ''): Promise<void> {
    // Une erreur reste une erreur, même vue par l'admin.
    if (status < 500 && !note && await isAdmin(request, env)) return;
    const kind = requestKind(request, url);
    const path = kind === 'frame' && !note ? '/api/frame/*' : cut(url.pathname, 200);
    env.ANALYTICS?.writeDataPoint({
        indexes: ['req'],
        blobs: [kind, path, cut(note, 200), country(request), botLabel(request)],
        doubles: [status],
    });
}

/** Empreinte du jour : la même personne donne la même empreinte jusqu'à minuit, puis une autre. */
async function visitor(env: AnalyticsEnv, request: Request): Promise<string> {
    const day = new Date().toISOString().slice(0, 10);
    const ip = request.headers.get('cf-connecting-ip') ?? '';
    const agent = request.headers.get('user-agent') ?? '';
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.ACCOUNT_KEY ?? 'sakugaa'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${day}|${ip}|${agent}`));
    return [...new Uint8Array(mac, 0, 8)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

const EVENTS = new Set(['compare', 'empty']);
const SEARCH_PARAMS = ['search', 'tags'];

/** Recherche contenue dans l'adresse d'une page : « /animations?search=fire » → « fire ». */
function searchOf(address: URL): string {
    for (const name of SEARCH_PARAMS) {
        const value = address.searchParams.get(name);
        if (value) return cut(value.trim().replace(/\s+/g, ' '), 200);
    }
    return '';
}

/** Signal envoyé par les vrais navigateurs (POST /api/hit) : page vue ou événement. */
export async function recordHit(request: Request, env: AnalyticsEnv): Promise<Response> {
    const done = new Response(null, { status: 204 });
    if (request.method !== 'POST' || !env.ANALYTICS) return done;
    const raw = await request.text().catch(() => '');
    if (raw.length > 2_000) return done;
    let body: { path?: unknown; title?: unknown; ref?: unknown; arrival?: unknown; event?: unknown; detail?: unknown };
    try { body = JSON.parse(raw); } catch { return done; }
    if (typeof body.path !== 'string' || !body.path.startsWith('/')) return done;
    if (await isAdmin(request, env)) return done;

    const address = new URL(body.path, 'https://sakugaa.com');
    const event = typeof body.event === 'string' && EVENTS.has(body.event) ? body.event : null;
    const detail = typeof body.detail === 'string' ? cut(body.detail.trim(), 200) : '';
    const source = !event && body.arrival === true ? sourceOf(address, body.ref) : '';
    const title = typeof body.title === 'string' ? cut(body.title.replace(/\s*\|\s*Sakugaa$/, ''), 150) : '';
    env.ANALYTICS.writeDataPoint({
        indexes: [event ? 'event' : 'view'],
        blobs: [event ?? 'view', cut(address.pathname, 200), event ? detail : searchOf(address), country(request), botLabel(request), await visitor(env, request), source, title, ...(event ? [] : [city(request), deviceOf(request)])],
        doubles: [0],
    });
    return done;
}

/** Événement noté par le serveur lui-même (message de contact…). */
export function recordServerEvent(env: AnalyticsEnv, request: Request, name: string, detail = '') {
    env.ANALYTICS?.writeDataPoint({
        indexes: ['event'],
        blobs: [name, new URL(request.url).pathname, cut(detail, 200), country(request), botLabel(request)],
        doubles: [0],
    });
}

/* ---------- Relecture ---------- */

type Row = Record<string, string | number>;

/** Requête SQL sur Analytics Engine. */
async function sql(env: AnalyticsEnv, query: string): Promise<Row[]> {
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/analytics_engine/sql`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.CF_ANALYTICS_TOKEN}` },
        body: query,
    });
    if (!res.ok) throw new Error(`Analytics Engine ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return ((await res.json()) as { data: Row[] }).data;
}

/** Résultats des appels du Worker vus par Cloudflare, dont ceux que le Worker ne voit pas (calcul dépassé…). */
async function outcomes(env: AnalyticsEnv, from: Date, unit: 'date' | 'datetimeHour' = 'date'): Promise<{ date: string; status: string; requests: number }[]> {
    const query = `query($account: String!, $from: Time!, $to: Time!) {
        viewer { accounts(filter: { accountTag: $account }) {
            workersInvocationsAdaptive(limit: 10000, filter: { scriptName: "sakugaa", datetime_geq: $from, datetime_leq: $to }) {
                sum { requests }
                dimensions { date: ${unit} status }
            }
        } }
    }`;
    const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.CF_ANALYTICS_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, variables: { account: env.CF_ACCOUNT_ID, from: from.toISOString(), to: new Date().toISOString() } }),
    });
    const data = await res.json() as {
        data?: { viewer: { accounts: { workersInvocationsAdaptive: { sum: { requests: number }; dimensions: { date: string; status: string } }[] }[] } };
        errors?: { message: string }[] | null;
    };
    if (!res.ok || data.errors?.length || !data.data) throw new Error(`GraphQL: ${data.errors?.[0]?.message ?? res.status}`);
    return (data.data.viewer.accounts[0]?.workersInvocationsAdaptive ?? [])
        .map(row => ({ date: row.dimensions.date, status: row.dimensions.status, requests: row.sum.requests }));
}

const n = (value: unknown) => Number(value) || 0;
/** Coupures faites par Cloudflare : le site ne peut pas les noter lui-même. */
const CUT = new Set(['exceededResources', 'exceededCpu', 'exceededMemory', 'loadShed']);

const DAY = 86_400;
const HOUR = 3_600;
/** Nom d'une tranche, en temps universel : « 2026-12-18 » ou « 2026-12-18T09 ». */
const slotOf = (value: unknown, hourly: boolean) => String(value).replace(' ', 'T').slice(0, hourly ? 13 : 10);

/** Les jours ou les heures de la période, du plus ancien au plus récent. */
function slotsBack(count: number, hourly: boolean): string[] {
    const size = (hourly ? HOUR : DAY) * 1000;
    return Array.from({ length: count }, (_, i) => slotOf(new Date(Date.now() - (count - 1 - i) * size).toISOString(), hourly));
}

/** Date d'une réponse SQL (« 2026-12-18 09:15:00 », temps universel) en ISO. */
const isoOf = (value: unknown) => `${String(value).replace(' ', 'T').slice(0, 19)}Z`;
const later = (a: string, b: string) => a > b ? a : b;

async function settle<T>(task: Promise<T>, fallback: T, problems: string[], label: string): Promise<T> {
    try {
        return await task;
    } catch (error) {
        problems.push(`${label}: ${error instanceof Error ? error.message : 'erreur'}`);
        return fallback;
    }
}

export interface Stats {
    /** Vrai sur 24 heures : « daily » contient alors des heures. */
    hourly: boolean;
    configured: boolean;
    problems: string[];
    totals: { visitors: number; views: number; humanRequests: number; botRequests: number; humanErrors: number; botErrors: number; searches: number; compares: number; emptySearches: number; contacts: number; accounts: number; comments: number; favorites: number; totalAccounts: number };
    daily: { day: string; visitors: number; views: number; humans: number; bots: number; humanErrors: number; botErrors: number; cut: number; accounts: number; comments: number; favorites: number }[];
    pages: { path: string; title: string; views: number }[];
    searches: { query: string; count: number }[];
    empty: { query: string; count: number }[];
    referrers: { host: string; count: number }[];
    countries: { country: string; count: number }[];
    cities: { city: string; country: string; count: number }[];
    devices: { device: string; count: number }[];
    bots: { name: string; count: number }[];
    /** « last » : quart d'heure de la dernière fois, en ISO. */
    errors: { status: number; kind: string; path: string; note: string; humans: number; bots: number; last: string }[];
    /** « path » : le cas le plus récent. */
    notes: { note: string; humans: number; bots: number; last: string; path: string }[];
    /** Derniers comptes créés : le pseudo est public, la base ne contient ni nom réel ni e-mail. */
    members: { name: string | null; createdAt: number }[];
    outcomes: { status: string; requests: number }[] | null;
}

/** Un seul jour demandé : les 24 dernières heures, heure par heure. */
export async function collectStats(env: AnalyticsEnv, days: number): Promise<Stats> {
    const hourly = days === 1;
    const problems: string[] = [];
    const nowSeconds = Math.floor(Date.now() / 1000);
    // Sur 24 heures, on part d'une heure pile : la première colonne est complète.
    const since = hourly ? (Math.floor(nowSeconds / HOUR) - 23) * HOUR : nowSeconds - days * DAY;
    const period = `timestamp >= toDateTime(${since})`;
    const day = `toStartOfInterval(timestamp, INTERVAL '1' ${hourly ? 'HOUR' : 'DAY'})`;
    const quarter = `toStartOfInterval(timestamp, INTERVAL '15' MINUTE)`;
    const configured = Boolean(env.CF_ANALYTICS_TOKEN && env.CF_ACCOUNT_ID);
    const q = (label: string, query: string) => configured ? settle(sql(env, query), [], problems, label) : Promise.resolve([] as Row[]);
    const db = env.DB!;
    const perDay = (table: string, column: string) => settle(
        db.prepare(`SELECT strftime('${hourly ? '%Y-%m-%dT%H' : '%Y-%m-%d'}', ${column}, 'unixepoch') AS day, count(*) AS n FROM ${table} WHERE ${column} >= ? GROUP BY day`).bind(since).all<{ day: string; n: number }>().then(r => r.results),
        [], problems, table,
    );

    const [requests, visitors, pages, searches, events, empty, referrers, countries, cities, devices, errors, notes, users, comments, favorites, totalAccounts, cloud, members] = await Promise.all([
        q('requêtes', `SELECT ${day} AS day, blob5 AS bot, double1 >= 500 AS failed, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'req' AND ${period} GROUP BY day, bot, failed`),
        q('visiteurs', `SELECT ${day} AS day, blob6 AS visitor, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'view' AND blob5 = '' AND ${period} GROUP BY day, visitor LIMIT 50000`),
        q('pages', `SELECT blob2 AS path, blob8 AS title, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'view' AND blob5 = '' AND ${period} GROUP BY path, title ORDER BY n DESC LIMIT 15`),
        q('recherches', `SELECT blob3 AS query, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'view' AND blob5 = '' AND blob3 != '' AND ${period} GROUP BY query ORDER BY n DESC LIMIT 200`),
        q('événements', `SELECT blob1 AS name, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'event' AND blob5 = '' AND ${period} GROUP BY name`),
        q('sans résultat', `SELECT blob3 AS query, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'event' AND blob1 = 'empty' AND blob5 = '' AND ${period} GROUP BY query ORDER BY n DESC LIMIT 15`),
        q('provenances', `SELECT blob7 AS host, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'view' AND blob5 = '' AND blob7 != '' AND ${period} GROUP BY host ORDER BY n DESC LIMIT 10`),
        q('pays', `SELECT blob4 AS country, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'view' AND blob5 = '' AND ${period} GROUP BY country ORDER BY n DESC LIMIT 10`),
        q('villes', `SELECT blob9 AS city, blob4 AS country, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'view' AND blob5 = '' AND blob9 != '' AND ${period} GROUP BY city, country ORDER BY n DESC LIMIT 10`),
        q('appareils', `SELECT blob10 AS device, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'view' AND blob5 = '' AND blob10 != '' AND ${period} GROUP BY device ORDER BY n DESC`),
        q('erreurs', `SELECT double1 AS status, blob1 AS kind, blob2 AS path, blob3 AS note, blob5 AS bot, ${quarter} AS slot, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'req' AND double1 >= 500 AND ${period} GROUP BY status, kind, path, note, bot, slot ORDER BY slot DESC LIMIT 2000`),
        q('notes', `SELECT blob3 AS note, blob2 AS path, blob5 AS bot, ${quarter} AS slot, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'req' AND blob3 != '' AND double1 < 500 AND ${period} GROUP BY note, path, bot, slot ORDER BY slot DESC LIMIT 5000`),
        perDay('users', 'created_at'),
        perDay('comments', 'created_at'),
        perDay('favorites', 'added_at'),
        settle(db.prepare('SELECT count(*) AS n FROM users').first<{ n: number }>().then(row => row?.n ?? 0), 0, problems, 'comptes'),
        configured ? settle(outcomes(env, new Date(since * 1000), hourly ? 'datetimeHour' : 'date'), null, problems, 'Cloudflare') : Promise.resolve(null),
        settle(db.prepare('SELECT name, created_at AS createdAt FROM users ORDER BY created_at DESC LIMIT 20').all<Stats['members'][number]>().then(r => r.results), [], problems, 'pseudos'),
    ]);

    const list = slotsBack(hourly ? 24 : days, hourly);
    const daily = new Map(list.map(d => [d, { day: d, visitors: 0, views: 0, humans: 0, bots: 0, humanErrors: 0, botErrors: 0, cut: 0, accounts: 0, comments: 0, favorites: 0 }]));
    const bots = new Map<string, number>();
    for (const row of requests) {
        if (row.bot === INTERNAL) continue;
        const entry = daily.get(slotOf(row.day, hourly));
        const human = !row.bot;
        const failed = n(row.failed) === 1;
        if (!human) bots.set(String(row.bot), (bots.get(String(row.bot)) ?? 0) + n(row.n));
        if (!entry) continue;
        entry[human ? 'humans' : 'bots'] += n(row.n);
        if (failed) entry[human ? 'humanErrors' : 'botErrors'] += n(row.n);
    }
    // L'empreinte change chaque jour : sur une journée, elle ne compte qu'une fois même si la personne revient.
    const people = new Set<string>();
    for (const row of visitors) {
        const entry = daily.get(slotOf(row.day, hourly));
        if (!entry) continue;
        people.add(String(row.visitor));
        entry.visitors += 1;
        entry.views += n(row.n);
    }
    for (const [rows, field] of [[users, 'accounts'], [comments, 'comments'], [favorites, 'favorites']] as const) {
        for (const row of rows) {
            const entry = daily.get(row.day);
            if (entry) entry[field] += row.n;
        }
    }

    const grouped = new Map<string, Stats['errors'][number]>();
    for (const row of errors) {
        const key = `${row.status}|${row.path}|${row.note}`;
        const entry = grouped.get(key) ?? { status: n(row.status), kind: String(row.kind), path: String(row.path), note: String(row.note), humans: 0, bots: 0, last: '' };
        entry[row.bot ? 'bots' : 'humans'] += n(row.n);
        entry.last = later(entry.last, isoOf(row.slot));
        grouped.set(key, entry);
    }
    const noteMap = new Map<string, Stats['notes'][number]>();
    for (const row of notes) {
        const entry = noteMap.get(String(row.note)) ?? { note: String(row.note), humans: 0, bots: 0, last: '', path: '' };
        entry[row.bot ? 'bots' : 'humans'] += n(row.n);
        if (isoOf(row.slot) >= entry.last) entry.path = String(row.path);
        entry.last = later(entry.last, isoOf(row.slot));
        noteMap.set(entry.note, entry);
    }
    const cloudTotals = new Map<string, number>();
    for (const row of cloud ?? []) {
        cloudTotals.set(row.status, (cloudTotals.get(row.status) ?? 0) + row.requests);
        const entry = daily.get(slotOf(row.date, hourly));
        if (entry && CUT.has(row.status)) entry.cut += row.requests;
    }

    const event = (name: string) => n(events.find(row => row.name === name)?.n);
    const rows = [...daily.values()];
    const sum = (field: keyof Stats['daily'][number]) => rows.reduce((total, row) => total + (row[field] as number), 0);

    return {
        hourly,
        configured,
        problems,
        totals: {
            visitors: people.size, views: sum('views'), humanRequests: sum('humans'), botRequests: sum('bots'),
            humanErrors: sum('humanErrors'), botErrors: sum('botErrors'),
            searches: searches.reduce((total, row) => total + n(row.n), 0), compares: event('compare'), emptySearches: event('empty'), contacts: event('contact'),
            accounts: sum('accounts'), comments: sum('comments'), favorites: sum('favorites'), totalAccounts,
        },
        daily: rows,
        pages: pages.map(row => ({ path: String(row.path), title: String(row.title), views: n(row.n) })),
        searches: searches.slice(0, 15).map(row => ({ query: String(row.query), count: n(row.n) })),
        empty: empty.map(row => ({ query: String(row.query), count: n(row.n) })),
        referrers: referrers.map(row => ({ host: String(row.host), count: n(row.n) })),
        countries: countries.map(row => ({ country: String(row.country) || '?', count: n(row.n) })),
        cities: cities.map(row => ({ city: String(row.city), country: String(row.country), count: n(row.n) })),
        devices: devices.map(row => ({ device: String(row.device), count: n(row.n) })),
        bots: [...bots].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 15),
        errors: [...grouped.values()].sort((a, b) => b.humans - a.humans || b.bots - a.bots).slice(0, 30),
        notes: [...noteMap.values()].sort((a, b) => b.humans + b.bots - a.humans - a.bots).slice(0, 15),
        members,
        outcomes: cloud ? [...cloudTotals].map(([status, requests]) => ({ status, requests })).sort((a, b) => b.requests - a.requests) : null,
    };
}

/* ---------- Alertes ---------- */

const ALERT_PAUSE = 6 * 3_600;
/** Au-delà, une erreur chez les vrais visiteurs mérite un mail. */
const HUMAN_ERRORS = 10;
const HUMAN_ERROR_RATE = 0.05;
/** Afflux : au moins ce nombre de requêtes en 15 minutes, et 8 fois la moyenne de la veille. */
const SURGE_MIN = 3_000;
const SURGE_FACTOR = 8;
/** Sans 2 heures de données, la moyenne ne veut rien dire : pas d'alerte. */
const SURGE_HISTORY = 8;
/** Requêtes coupées par Cloudflare en 15 minutes (calcul ou mémoire). */
const CPU_KILLS = 40;

/** Toutes les 15 minutes : un mail s'il se passe quelque chose d'anormal, au plus un toutes les 6 heures par sujet. */
export async function checkAlerts(env: AnalyticsEnv): Promise<void> {
    if (!env.CF_ANALYTICS_TOKEN || !env.CF_ACCOUNT_ID || !env.DB || !env.EMAIL || !env.CONTACT_EMAIL) return;
    const recent = `index1 = 'req' AND timestamp > NOW() - INTERVAL '15' MINUTE`;
    const [now15, day, failing, cloud] = await Promise.all([
        sql(env, `SELECT blob5 AS bot, double1 >= 500 AS failed, SUM(_sample_interval) AS n FROM ${DATASET} WHERE ${recent} GROUP BY bot, failed`),
        sql(env, `SELECT toStartOfInterval(timestamp, INTERVAL '15' MINUTE) AS slot, blob5 AS bot, SUM(_sample_interval) AS n FROM ${DATASET} WHERE index1 = 'req' AND timestamp > NOW() - INTERVAL '1' DAY AND timestamp <= NOW() - INTERVAL '15' MINUTE GROUP BY slot, bot`).catch(() => []),
        sql(env, `SELECT double1 AS status, blob2 AS path, blob3 AS note, blob5 AS bot, SUM(_sample_interval) AS n FROM ${DATASET} WHERE ${recent} AND double1 >= 500 GROUP BY status, path, note, bot ORDER BY n DESC LIMIT 10`),
        outcomes(env, new Date(Date.now() - 15 * 60_000)).catch(() => []),
    ]);

    let humans = 0, humanErrors = 0, total = 0;
    const robots = new Map<string, number>();
    const counted = (row: Row) => row.bot !== INTERNAL && !String(row.bot).includes(SEARCH_ENGINE);
    for (const row of now15.filter(counted)) {
        total += n(row.n);
        if (row.bot) robots.set(String(row.bot), (robots.get(String(row.bot)) ?? 0) + n(row.n));
        else {
            humans += n(row.n);
            if (n(row.failed) === 1) humanErrors += n(row.n);
        }
    }
    // Moyenne des seuls quarts d'heure qui ont des données.
    const past = day.filter(counted);
    const slots = new Set(past.map(row => row.slot)).size;
    const average = past.reduce((sum, row) => sum + n(row.n), 0) / Math.max(1, slots);
    const killed = cloud.filter(row => row.status === 'exceededResources').reduce((sum, row) => sum + row.requests, 0);

    const alerts: { kind: string; subject: string; lines: string[] }[] = [];
    if (humanErrors >= HUMAN_ERRORS && humanErrors >= humans * HUMAN_ERROR_RATE) {
        alerts.push({ kind: 'errors', subject: `${humanErrors} erreurs chez de vrais visiteurs`, lines: [
            `${humanErrors} requêtes de vrais visiteurs ont échoué (erreur serveur) sur ${humans} ces 15 dernières minutes.`,
            '', 'Les plus fréquentes :',
            ...failing.map(row => `- ${row.status} ${row.path}${row.note ? ` (${row.note})` : ''} : ${n(row.n)} fois, ${row.bot ? `robot ${row.bot}` : 'humains'}`),
        ] });
    }
    if (slots >= SURGE_HISTORY && total >= SURGE_MIN && total >= average * SURGE_FACTOR) {
        const top = [...robots].sort((a, b) => b[1] - a[1]).slice(0, 5);
        alerts.push({ kind: 'surge', subject: `afflux de ${total} requêtes en 15 minutes`, lines: [
            `${total} requêtes ces 15 dernières minutes, contre ${Math.round(average)} en moyenne par quart d'heure depuis 24 heures (Google, Bing et les appels du site à lui-même ne sont pas comptés).`,
            `Dont ${humans} de visiteurs et ${total - humans} de robots reconnus. Une attaque peut se faire passer pour des visiteurs.`,
            ...(top.length ? ['', 'Robots les plus actifs :', ...top.map(([name, count]) => `- ${name} : ${count}`)] : []),
            '', 'Si ce sont des robots inconnus, tu peux les bloquer dans Cloudflare : sakugaa.com > Security > Security rules.',
        ] });
    }
    if (killed >= CPU_KILLS) {
        alerts.push({ kind: 'cpu', subject: `${killed} requêtes coupées par Cloudflare`, lines: [
            `Cloudflare a coupé ${killed} requêtes ces 15 dernières minutes : elles ont dépassé la limite de calcul ou de mémoire.`,
            'Cloudflare ne dit pas si c\'étaient des visiteurs ou des robots. Avec l\'offre payante, ça ne devrait presque jamais arriver : c\'est sans doute un problème dans le code.',
        ] });
    }
    if (!alerts.length) return;

    // Créée au premier besoin : elle ne garde que la date du dernier mail de chaque sujet.
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS alerts (kind TEXT PRIMARY KEY, sent_at INTEGER NOT NULL)').run();
    const nowSeconds = Math.floor(Date.now() / 1000);
    for (const alert of alerts) {
        const last = await env.DB.prepare('SELECT sent_at FROM alerts WHERE kind = ?').bind(alert.kind).first<{ sent_at: number }>();
        if (last && nowSeconds - last.sent_at < ALERT_PAUSE) continue;
        await env.EMAIL.send({
            to: env.CONTACT_EMAIL,
            from: { email: 'contact@sakugaa.com', name: 'Sakugaa' },
            subject: `[Sakugaa] Alerte : ${alert.subject}`,
            text: [...alert.lines, '', 'Le détail : https://sakugaa.com/admin', '', 'Tu ne recevras pas d\'autre mail sur ce sujet pendant 6 heures.'].join('\n'),
        });
        await env.DB.prepare('INSERT INTO alerts (kind, sent_at) VALUES (?, ?) ON CONFLICT(kind) DO UPDATE SET sent_at = excluded.sent_at').bind(alert.kind, nowSeconds).run();
    }
}
