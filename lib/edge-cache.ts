/**
 * Cache Cloudflare devant l'API et les images de Sakugabooru.
 * - Réponse fraîche : servie telle quelle.
 * - Réponse périmée : servie aussitôt, puis rafraîchie en arrière-plan. Si
 *   Sakugabooru est en panne, le site garde donc la dernière version connue.
 * - Le corps n'est jamais gardé en mémoire : un Worker n'a que 128 Mo.
 */
import { getCloudflareContext } from '@opennextjs/cloudflare';

const TIMEOUT_MS = 8_000;
/** Attente avant chaque nouvel essai. */
const RETRY_DELAYS_MS = [400, 1_200];
/** Attente totale, tous essais compris : le visiteur attend. */
const GIVE_UP_MS = 10_000;
/** Un nouvel essai n'a de sens que s'il lui reste ce temps-là. */
const MIN_TRY_MS = 1_500;
const STALE_SECONDS = 86_400;
const FRESH_UNTIL = 'X-Fresh-Until';

export function edgeCache(): Cache | null {
    return (globalThis as { caches?: CacheStorage & { default?: Cache } }).caches?.default ?? null;
}

export function runInBackground(task: Promise<unknown>) {
    const safe = task.catch(() => {});
    try {
        getCloudflareContext().ctx.waitUntil(safe);
    } catch {
        // Hors de Cloudflare : la promesse se termine d'elle-même.
    }
}

/** Le délai couvre l'attente de la réponse, pas la lecture du corps. */
export async function fetchWithTimeout(url: string, init: RequestInit = {}, timeout = TIMEOUT_MS): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
        return await fetch(url, { ...init, cache: 'no-store', signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
}

async function fetchWithRetry(url: string, init?: RequestInit): Promise<Response> {
    const deadline = Date.now() + GIVE_UP_MS;
    for (const delay of RETRY_DELAYS_MS) {
        const response = await fetchWithTimeout(url, init, Math.min(TIMEOUT_MS, deadline - Date.now())).catch((error: unknown) => {
            if (Date.now() + delay + MIN_TRY_MS > deadline) throw error;
            return null;
        });
        if (response && ((response.status !== 429 && response.status < 500) || Date.now() + delay + MIN_TRY_MS > deadline)) return response;
        await response?.body?.cancel();
        await new Promise(resolve => setTimeout(resolve, delay));
    }
    return fetchWithTimeout(url, init, Math.max(MIN_TRY_MS, deadline - Date.now()));
}

function store(cache: Cache, url: string, response: Response, ttl: number) {
    return cache.put(url, new Response(response.body, {
        headers: {
            'Content-Type': response.headers.get('content-type') ?? 'application/octet-stream',
            'Cache-Control': `public, max-age=${ttl + STALE_SECONDS}`,
            [FRESH_UNTIL]: String(Date.now() + ttl * 1000),
        },
    }));
}

export async function cachedFetch(url: string, ttl: number, init?: RequestInit): Promise<Response> {
    const cache = edgeCache();
    const hit = await cache?.match(url).catch(() => undefined);
    if (cache && hit) {
        if (Date.now() > Number(hit.headers.get(FRESH_UNTIL) ?? 0)) {
            runInBackground(fetchWithRetry(url, init).then(res => res.ok ? store(cache, url, res, ttl) : undefined));
        }
        return hit;
    }

    const response = await fetchWithRetry(url, init);
    if (cache && response.ok) runInBackground(store(cache, url, response.clone(), ttl));
    return response;
}
