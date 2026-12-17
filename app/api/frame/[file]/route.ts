import { getCloudflareContext } from '@opennextjs/cloudflare';
import { edgeCache, fetchWithTimeout } from '@/lib/edge-cache';
import { frameKey } from '@/lib/frames';
import { findTrailingIndex, joinHeadAndIndex } from '@/lib/mp4';

/**
 * Première image d'un clip, nette, extraite par Cloudflare. La vidéo démarre sur
 * cette même image : le passage de la miniature à la lecture est invisible.
 */
const VIDEO = /^[a-f0-9]{32}\.mp4$/i;
const WIDTH = 1280;
const HEAD_BYTES = 1_000_000;
const MAX_INDEX_BYTES = 2_000_000;
/** En dessous de ce poids, l'image est noire, blanche ou presque unie. */
const BLANK_BYTES = 22_000;
const MONTH = 2_592_000;
const HOUR = 3_600;
const HEADERS = { 'User-Agent': 'Sakugaa/1.0 (https://sakugaa.com)' };

interface Media {
    input(video: ReadableStream<Uint8Array>): {
        transform(options: { width: number; fit: 'scale-down' }): {
            output(options: { mode: 'frame'; time: string; format: 'jpg' }): { response(): Promise<Response> };
        };
    };
}

async function extractAt(media: Media, video: Uint8Array<ArrayBuffer>, time: string): Promise<ArrayBuffer | null> {
    const body = new Response(video).body;
    if (!body) return null;
    const image = await media.input(body)
        .transform({ width: WIDTH, fit: 'scale-down' })
        .output({ mode: 'frame', time, format: 'jpg' })
        .response();
    return image.ok ? image.arrayBuffer() : null;
}

/** Première image, ou celle d'une seconde plus tard si le clip s'ouvre sur un écran vide. */
async function extract(media: Media, video: Uint8Array<ArrayBuffer>): Promise<ArrayBuffer | null> {
    const first = await extractAt(media, video, '0s');
    if (!first || first.byteLength >= BLANK_BYTES) return first;
    const later = await extractAt(media, video, '1s').catch(() => null);
    const best = later && later.byteLength > first.byteLength ? later : first;
    // Toujours vide : la miniature de Sakugabooru sera plus parlante.
    return best.byteLength >= BLANK_BYTES / 3 ? best : null;
}

async function readRange(url: string, range: string, maxBytes: number): Promise<Uint8Array<ArrayBuffer> | null> {
    const response = await fetchWithTimeout(url, { headers: { ...HEADERS, Range: `bytes=${range}` } });
    // Sans réponse partielle, on recevrait la vidéo entière.
    if (response.status !== 206 || Number(response.headers.get('content-length')) > maxBytes) {
        await response.body?.cancel();
        return null;
    }
    return new Uint8Array(await response.arrayBuffer());
}

/** Lit environ 1 Mo, quelle que soit la taille de la vidéo. */
async function firstFrame(media: Media, url: string): Promise<ArrayBuffer | null> {
    const head = await readRange(url, `0-${HEAD_BYTES - 1}`, HEAD_BYTES);
    if (!head) return null;
    const split = findTrailingIndex(head);
    if (!split || split.end <= head.byteLength) return extract(media, head);
    const index = await readRange(url, `${split.end}-`, MAX_INDEX_BYTES);
    return index && extract(media, joinHeadAndIndex(head, index, split));
}

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
    const { file } = await params;
    if (!VIDEO.test(file)) return new Response('Not found', { status: 404 });

    // L'extraction ne marche pas avec « next dev » : on prend les images du site en ligne.
    if (process.env.NODE_ENV === 'development') return Response.redirect(`https://sakugaa.com/api/frame/${file}`);

    const cache = edgeCache();
    const key = frameKey(file);
    const hit = await cache?.match(key).catch(() => undefined);
    if (hit) return hit.headers.get('content-type') === 'image/jpeg' ? hit : new Response('Not found', { status: 404 });

    let media: Media | undefined;
    try {
        media = (getCloudflareContext().env as unknown as { MEDIA?: Media }).MEDIA;
    } catch {
        // Hors de Cloudflare : le navigateur garde la miniature de Sakugabooru.
    }
    if (!media) return new Response('Not available', { status: 404 });

    const image = await firstFrame(media, `https://www.sakugabooru.com/data/${file}`).catch((error: unknown) => {
        console.warn('Image non extraite', file, error instanceof Error ? error.message : error);
        return null;
    });
    const response = image
        ? new Response(image, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': `public, max-age=${MONTH}, immutable` } })
        // Échec mémorisé une heure, pour ne pas relire la vidéo à chaque visite.
        : new Response('failed', { headers: { 'Content-Type': 'text/plain', 'Cache-Control': `public, max-age=${HOUR}` } });
    // Attendu : la page envoyée juste après doit trouver l'image dans le cache.
    await cache?.put(key, response.clone()).catch(() => {});
    return image ? response : new Response('Not found', { status: 404, headers: { 'Cache-Control': `public, max-age=${HOUR}` } });
}
