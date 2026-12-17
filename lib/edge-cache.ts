/**
 * Cache partagé du centre de données Cloudflare (Cache API).
 *
 * Il évite de rappeler Sakugabooru à chaque visite, sans base ni stockage à
 * créer dans Cloudflare. En local avec `next dev`, il n'existe pas : on appelle
 * simplement la source.
 */
import { getCloudflareContext } from '@opennextjs/cloudflare';

function getCache(): Cache | null {
    const storage = (globalThis as { caches?: CacheStorage & { default?: Cache } }).caches;
    return storage?.default ?? null;
}

function runInBackground(task: Promise<unknown>) {
    const safe = task.catch(() => {});
    try {
        getCloudflareContext().ctx.waitUntil(safe);
    } catch {
        // Hors de Cloudflare : la promesse se termine d'elle-même.
    }
}

export async function cachedFetch(url: string, ttlSeconds: number, init?: RequestInit): Promise<Response> {
    const cache = getCache();
    const hit = await cache?.match(url).catch(() => undefined);
    if (hit) return hit;

    const response = await fetch(url, { ...init, cache: 'no-store' });
    if (!cache || !response.ok) return response;

    const [forVisitor, forCache] = response.body ? response.body.tee() : [null, null];
    const type = response.headers.get('content-type') ?? 'application/octet-stream';
    runInBackground(cache.put(url, new Response(forCache, {
        headers: { 'Content-Type': type, 'Cache-Control': `public, max-age=${ttlSeconds}` },
    })));
    return new Response(forVisitor, { headers: { 'Content-Type': type } });
}
