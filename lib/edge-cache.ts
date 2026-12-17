/**
 * Cache multi-niveaux (mémoire L1 + Cloudflare Cache API L2), avec :
 * - timeout réseau de 12s et 1 retry automatique sur erreur transitoire,
 * - déduplication des requêtes simultanées (anti-stampede),
 * - Stale-While-Revalidate / Stale-If-Error (actif en local comme en prod).
 */
import { getCloudflareContext } from '@opennextjs/cloudflare';

const FETCH_TIMEOUT_MS = 12_000;
const RETRY_DELAY_MS = 400;
const STALE_MIN_TTL_S = 86_400;
const MEMORY_MAX_ENTRIES = 250;
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

interface CachedPayload {
    body: ArrayBuffer;
    type: string;
    status: number;
    ok: boolean;
}

interface MemoryEntry {
    payload: CachedPayload;
    freshUntil: number;
    staleUntil: number;
}

const memoryCache = new Map<string, MemoryEntry>();
const inFlight = new Map<string, Promise<CachedPayload>>();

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

function toResponse(payload: CachedPayload): Response {
    return new Response(payload.body.slice(0), {
        status: payload.status,
        headers: { 'Content-Type': payload.type },
    });
}

function storeMemory(url: string, payload: CachedPayload, ttlSeconds: number) {
    if (!payload.ok) return;
    const now = Date.now();
    const staleSeconds = Math.max(ttlSeconds * 24, STALE_MIN_TTL_S);
    if (!memoryCache.has(url) && memoryCache.size >= MEMORY_MAX_ENTRIES) {
        const oldest = memoryCache.keys().next().value;
        if (oldest) memoryCache.delete(oldest);
    }
    memoryCache.set(url, {
        payload,
        freshUntil: now + ttlSeconds * 1000,
        staleUntil: now + staleSeconds * 1000,
    });
}

async function storeCloudflare(cache: Cache, url: string, payload: CachedPayload, ttlSeconds: number) {
    if (!payload.ok) return;
    const maxAge = Math.max(ttlSeconds * 24, STALE_MIN_TTL_S);
    const freshUntil = Date.now() + ttlSeconds * 1000;
    await cache.put(url, new Response(payload.body.slice(0), {
        status: payload.status,
        headers: {
            'Content-Type': payload.type,
            'Cache-Control': `public, max-age=${maxAge}`,
            'X-Fresh-Until': String(freshUntil),
        },
    }));
}

async function fetchOnce(url: string, init?: RequestInit): Promise<CachedPayload> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
        const response = await fetch(url, {
            ...init,
            cache: 'no-store',
            signal: init?.signal ?? controller.signal,
        });
        const body = await response.arrayBuffer();
        const type = response.headers.get('content-type') ?? 'application/octet-stream';
        return { body, type, status: response.status, ok: response.ok };
    } finally {
        clearTimeout(timer);
    }
}

async function fetchWithRetry(url: string, init?: RequestInit): Promise<CachedPayload> {
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
        if (attempt > 0) {
            await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
        }
        try {
            const payload = await fetchOnce(url, init);
            if (attempt === 0 && RETRYABLE_STATUSES.has(payload.status)) continue;
            return payload;
        } catch (error) {
            lastError = error;
        }
    }
    const reason = lastError instanceof Error ? lastError.message : 'network error';
    throw new Error(`Sakugabooru timeout or network error (${reason})`);
}

function fetchDeduped(url: string, init?: RequestInit): Promise<CachedPayload> {
    const existing = inFlight.get(url);
    if (existing) return existing;

    const promise = fetchWithRetry(url, init).finally(() => {
        inFlight.delete(url);
    });

    inFlight.set(url, promise);
    return promise;
}

async function refreshEntry(cache: Cache | null, url: string, ttlSeconds: number, init?: RequestInit) {
    const payload = await fetchDeduped(url, init);
    storeMemory(url, payload, ttlSeconds);
    if (cache) await storeCloudflare(cache, url, payload, ttlSeconds);
}

export async function cachedFetch(url: string, ttlSeconds: number, init?: RequestInit): Promise<Response> {
    const cache = getCache();
    const mem = memoryCache.get(url);
    const now = Date.now();
    if (mem) {
        if (now < mem.freshUntil) return toResponse(mem.payload);
        if (now < mem.staleUntil) {
            runInBackground(refreshEntry(cache, url, ttlSeconds, init));
            return toResponse(mem.payload);
        }
        memoryCache.delete(url);
    }

    const hit = await cache?.match(url).catch(() => undefined);
    if (hit) {
        const freshUntil = Number(hit.headers.get('X-Fresh-Until') ?? 0);
        if (now >= freshUntil && cache) {
            runInBackground(refreshEntry(cache, url, ttlSeconds, init));
        }
        return hit;
    }

    const payload = await fetchDeduped(url, init);
    storeMemory(url, payload, ttlSeconds);
    if (cache && payload.ok) {
        runInBackground(storeCloudflare(cache, url, payload, ttlSeconds));
    }
    return toResponse(payload);
}

/** Normalise l'adresse IP du visiteur (préfixe /64 en IPv6) pour le rate limiting. */
export function rateLimitKey(request: Request): string {
    const ip = request.headers.get('cf-connecting-ip')?.trim() || 'unknown';
    if (!ip.includes(':')) return ip;
    const [head = '', tail] = ip.split('::');
    const left = head ? head.split(':') : [];
    const right = tail ? tail.split(':') : [];
    const missing = Math.max(0, 8 - left.length - right.length);
    const full = [...left, ...Array<string>(missing).fill('0'), ...right];
    return full.slice(0, 4).map(part => part.padStart(4, '0')).join(':');
}
