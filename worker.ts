/**
 * Entrée du Worker. Fabriquer une page avec Next prend 80 à 300 ms de calcul,
 * ce qui est lent et facturé au-delà de l'offre. On répond donc
 * depuis le cache avant de démarrer Next chaque fois que c'est possible.
 */
// @ts-expect-error : fichier créé par « opennextjs-cloudflare build », sans types.
import next from './.open-next/worker.js';
import { parseAndValidateFlightRouterState } from 'next/dist/server/app-render/parse-and-validate-flight-router-state';
import { errorNote } from './lib/error-note';
import { frameKey, frameResponse, frameStoreKey, frameTime, type FrameStore } from './lib/frame-key';
import { accountResponse } from './server/accounts';
import { checkAlerts, isInternal, logRequest, recordHit, type AnalyticsEnv } from './server/analytics';
import { isReady } from './server/env';
import { currentUser } from './server/session';

interface Env extends AnalyticsEnv {
    VERSION?: { id: string };
    WORKER_SELF_REFERENCE?: { fetch(request: Request): Promise<Response> };
    FRAMES?: FrameStore;
}
interface Context { waitUntil(task: Promise<unknown>): void }
/** Note laissée par une route pour les statistiques (« overloaded »…), retirée avant l'envoi. */
const NOTE = 'x-sakugaa-note';

const FRESH_MS = 600_000;
/** Une page périmée est encore servie ce temps-là, pendant qu'une neuve se prépare. */
const KEEP_SECONDS = 86_400;
const REFRESH_LOCK_SECONDS = 60;
const FRESH_UNTIL = 'X-Fresh-Until';
const REFRESH = 'X-Sakugaa-Refresh';
/** Position du visiteur dans le site, envoyée par Next pendant la navigation. */
const ROUTER_STATE = 'next-router-state-tree';
const PAGE_CACHE_CONTROL = 'private, no-cache, no-store, max-age=0, must-revalidate';

const ADMIN_PAGE = '/admin';
const FRAME = /^\/api\/frame\/([a-f0-9]{32}\.mp4)$/i;
/** Robots qui cherchent des failles WordPress ou des fichiers secrets. */
const SCANNER = /\/(wp-|wordpress|xmlrpc|\.env|\.git)|\.php$/i;
/** Next répond différemment selon ces en-têtes : ils font partie de la clé. */
const VARY = ['rsc', ROUTER_STATE, 'next-router-prefetch', 'next-router-segment-prefetch', 'next-url'];
/** Traces d'une erreur survenue en cours de page : cette réponse ne doit pas être gardée. */
const BROKEN = /\$RX\(|data-dgst=|:E\{"digest"/;

const pageCache = () => (globalThis as unknown as { caches: { default: Cache } }).caches.default;

/** Image déjà extraite : dans le cache de cette ville, sinon dans R2, commun à toutes les villes. */
async function cachedFrame(url: URL, file: string, env: Env, ctx: Context): Promise<Response | undefined> {
    const time = frameTime(url);
    const key = frameKey(file, time);
    const hit = await pageCache().match(key);
    if (hit?.headers.get('content-type') === 'image/jpeg') return hit;
    await hit?.body?.cancel();
    const stored = await env.FRAMES?.get(frameStoreKey(file, time)).catch(() => null);
    if (!stored) return undefined;
    const response = frameResponse(await stored.arrayBuffer());
    ctx.waitUntil(pageCache().put(key, response.clone()).catch(() => {}));
    return response;
}

async function pageKey(request: Request, url: URL, version: string): Promise<string> {
    const variant = JSON.stringify(VARY.map(name => request.headers.get(name)));
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(variant));
    const hash = [...new Uint8Array(digest, 0, 12)].map(byte => byte.toString(16).padStart(2, '0')).join('');
    // La version évite de servir une page qui réclame les fichiers d'une ancienne mise en ligne.
    return `${url.origin}/__page/${version}/${hash}${url.pathname}${url.search}`;
}

async function storePage(key: string, response: Response) {
    const body = await response.text();
    const html = response.headers.get('content-type')?.includes('text/html');
    if (BROKEN.test(body) || (html && !body.trimEnd().endsWith('</html>'))) return;
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', `public, max-age=${KEEP_SECONDS}`);
    headers.set(FRESH_UNTIL, String(Date.now() + FRESH_MS));
    // Le cache de Cloudflare ne sait pas gérer Vary : la clé s'en charge.
    headers.delete('Vary');
    await pageCache().put(key, new Response(body, { headers }));
}

/** Dans une demande à part : elle a son propre temps de calcul. */
async function refreshPage(key: string, request: Request, env: Env) {
    const lock = `${key}${key.includes('?') ? '&' : '?'}__lock`;
    if (!env.WORKER_SELF_REFERENCE || await pageCache().match(lock)) return;
    await pageCache().put(lock, new Response('1', { headers: { 'Cache-Control': `public, max-age=${REFRESH_LOCK_SECONDS}` } }));
    const headers = new Headers(request.headers);
    headers.set(REFRESH, '1');
    // Sans adresse de visiteur, l'appel est reconnu comme venant du site (voir isInternal).
    headers.delete('cf-connecting-ip');
    const response = await env.WORKER_SELF_REFERENCE.fetch(new Request(request.url, { headers }));
    // Lue jusqu'au bout, sinon la page s'arrête en cours de route.
    await response.arrayBuffer();
}

/**
 * Next répond 500 quand l'en-tête de position est abîmé. Sans lui, il envoie simplement la page entière.
 * Retiré avant Next, et pas après l'erreur : Next redirige selon ces en-têtes, et tournerait en rond.
 */
function withValidState(request: Request): Request {
    const state = request.headers.get(ROUTER_STATE);
    if (state === null) return request;
    try {
        parseAndValidateFlightRouterState(state);
        return request;
    } catch {
        const headers = new Headers(request.headers);
        headers.delete(ROUTER_STATE);
        return new Request(request, { headers });
    }
}

async function servePage(request: Request, url: URL, version: string, env: Env, ctx: Context): Promise<Response> {
    const key = await pageKey(request, url, version);
    const hit = request.headers.has(REFRESH) && isInternal(request) ? undefined : await pageCache().match(key);
    if (hit) {
        if (Date.now() > Number(hit.headers.get(FRESH_UNTIL))) ctx.waitUntil(refreshPage(key, request, env).catch(() => {}));
        const headers = new Headers(hit.headers);
        headers.delete(FRESH_UNTIL);
        headers.set('Cache-Control', PAGE_CACHE_CONTROL);
        headers.set('Vary', VARY.join(', '));
        return new Response(hit.body, { headers });
    }
    const response: Response = await next.fetch(request, env, ctx);
    if (response.status === 200 && !response.headers.has('set-cookie')) {
        ctx.waitUntil(storePage(key, response.clone()).catch(() => {}));
    }
    return response;
}

async function handle(request: Request, url: URL, env: Env, ctx: Context): Promise<Response> {
    if (SCANNER.test(url.pathname)) return new Response('Not found', { status: 404 });
    const account = await accountResponse(request, url, env, ctx);
    if (account) return account;
    if (request.method !== 'GET') return next.fetch(request, env, ctx);

    // Page des statistiques : une vraie page introuvable pour tous sauf l'admin, et jamais gardée en cache.
    if (url.pathname === ADMIN_PAGE) {
        const user = isReady(env) ? await currentUser(request, env).catch(() => null) : null;
        if (!user?.admin) return next.fetch(new Request(new URL('/__missing', url), request), env, ctx);
        return next.fetch(request, env, ctx);
    }

    const file = url.pathname.match(FRAME)?.[1];
    if (file) return (await cachedFrame(url, file, env, ctx)) ?? next.fetch(request, env, ctx);

    const isPage = !url.pathname.startsWith('/api/') && !url.pathname.startsWith('/_next/') && !url.pathname.startsWith('/cdn-cgi/');
    return isPage && env.VERSION?.id ? servePage(withValidState(request), url, env.VERSION.id, env, ctx) : next.fetch(request, env, ctx);
}

const worker = {
    async fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
        const url = new URL(request.url);
        if (url.pathname === '/api/hit') return recordHit(request, env);
        let response: Response;
        try {
            response = await handle(request, url, env, ctx);
        } catch (error) {
            ctx.waitUntil(logRequest(env, request, url, 500, error instanceof Error ? error.message : 'exception'));
            throw error;
        }
        const note = response.headers.get(NOTE);
        if (note) {
            response = new Response(response.body, response);
            response.headers.delete(NOTE);
        }
        const reason = note ?? (response.status >= 500 ? errorNote(ctx) : '');
        ctx.waitUntil(logRequest(env, request, url, response.status, reason));
        return response;
    },

    /** Toutes les 15 minutes (voir « triggers » dans wrangler.jsonc). */
    async scheduled(_controller: unknown, env: Env, ctx: Context) {
        ctx.waitUntil(checkAlerts(env).catch(error => console.error('Alertes', error instanceof Error ? error.message : error)));
    },
};

export default worker;
