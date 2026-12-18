import { NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { rateLimitKey } from '@/lib/rate-limit';

// Seuls les fichiers de Sakugabooru sont autorisés : sans ce contrôle, n'importe
// qui pouvait faire passer n'importe quel site par sakugaa.com.
const ALLOWED = /^https:\/\/(?:www\.)?sakugabooru\.com\/data\/[a-f0-9]{32}\.(mp4|webm|mov|gif|jpg|jpeg|png)$/i;
const MAX_DOWNLOAD_BYTES = 150 * 1024 * 1024;
const CONNECT_TIMEOUT_MS = 15_000;
const LIMIT_PER_MIN = 10;
const WINDOW_MS = 60_000;
const RETRY_AFTER_S = 15;
/** Un morceau de fichier (« part=début-fin », fin comprise), pour en télécharger plusieurs à la fois. */
const PART = /^(\d{1,10})-(\d{1,10})$/;
const MAX_PART_BYTES = 8 * 1024 * 1024;
const PARTS_PER_MIN = 200;

type Limiter = { limit(options: { key: string }): Promise<{ success: boolean }> };
type DownloadEnv = { DOWNLOAD_LIMIT?: Limiter; DOWNLOAD_PART_LIMIT?: Limiter };

// Repli en mémoire pour `next dev` local (hors Cloudflare Workers).
const localHits = new Map<string, number[]>();

function tooManyResponse() {
    return NextResponse.json(
        { error: 'Too many downloads', retryAfter: RETRY_AFTER_S },
        { status: 429, headers: { 'Retry-After': String(RETRY_AFTER_S) } }
    );
}

function checkLocalLimit(key: string, max: number): boolean {
    const now = Date.now();
    const recent = (localHits.get(key) ?? []).filter(t => now - t < WINDOW_MS);
    if (recent.length >= max) {
        localHits.set(key, recent);
        return false;
    }
    recent.push(now);
    localHits.set(key, recent);
    return true;
}

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const match = (searchParams.get('url') || '').match(ALLOWED);
    if (!match || !match[1]) return NextResponse.json({ error: 'Invalid URL' }, { status: 400 });

    const id = (searchParams.get('id') || '').replace(/\D/g, '') || 'clip';
    const wanted = searchParams.get('part');
    const bounds = wanted?.match(PART);
    const [from, to] = [Number(bounds?.[1]), Number(bounds?.[2])];
    if (wanted !== null && !(to >= from && to - from < MAX_PART_BYTES)) return NextResponse.json({ error: 'Invalid part' }, { status: 400 });
    const key = rateLimitKey(request);

    let usedCloudflareLimiter = false;
    try {
        const env = getCloudflareContext().env as unknown as DownloadEnv;
        const limiter = bounds ? env.DOWNLOAD_PART_LIMIT : env.DOWNLOAD_LIMIT;
        if (limiter) {
            usedCloudflareLimiter = true;
            if (!(await limiter.limit({ key })).success) return tooManyResponse();
        }
    } catch {
        // Hors de Cloudflare (ex. next dev) : on utilise le repli mémoire local.
    }

    if (!usedCloudflareLimiter && !checkLocalLimit(bounds ? `part:${key}` : key, bounds ? PARTS_PER_MIN : LIMIT_PER_MIN)) {
        return tooManyResponse();
    }

    try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), CONNECT_TIMEOUT_MS);
        const response = await fetch(match[0], {
            headers: { 'User-Agent': 'Sakugaa/1.0 (https://sakugaa.com)', ...(bounds && { Range: `bytes=${from}-${to}` }) },
            signal: controller.signal,
        }).finally(() => clearTimeout(timer));

        if (!response.ok) return NextResponse.json({ error: 'File unavailable' }, { status: 502 });

        if (bounds) {
            const size = response.headers.get('Content-Range')?.match(/^bytes (\d+)-\d+\/(\d+)$/);
            if (response.status !== 206 || Number(size?.[1]) !== from) {
                await response.body?.cancel().catch(() => {});
                return NextResponse.json({ error: 'File unavailable' }, { status: 502 });
            }
            return new NextResponse(response.body, {
                headers: {
                    'Content-Type': 'application/octet-stream',
                    'X-Content-Type-Options': 'nosniff',
                    'Cache-Control': 'private, max-age=3600',
                    'X-File-Size': size![2]!,
                },
            });
        }

        const length = response.headers.get('Content-Length');
        if (length && Number(length) > MAX_DOWNLOAD_BYTES) {
            await response.body?.cancel().catch(() => {});
            return NextResponse.redirect(match[0], 307);
        }

        const headers = new Headers({
            'Content-Disposition': `attachment; filename="sakuga-${id}.${match[1].toLowerCase()}"`,
            'Content-Type': 'application/octet-stream',
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'private, max-age=3600',
        });
        if (length && /^\d+$/.test(length)) {
            headers.set('Content-Length', length);
            // Content-Length se perd en route quand le fichier est envoyé au fur et à mesure.
            headers.set('X-File-Size', length);
        }

        return new NextResponse(response.body, { headers });
    } catch {
        return NextResponse.json({ error: 'Download failed' }, { status: 502 });
    }
}
