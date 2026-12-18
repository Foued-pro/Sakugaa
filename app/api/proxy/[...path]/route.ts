import { NextRequest, NextResponse } from "next/server";
import { cachedFetch } from "@/lib/edge-cache";

const IMAGE = /^(?:(?:preview|sample|jpeg)\/)?[a-f0-9]{32}\.(?:jpg|jpeg|png|gif|webp)$/i;
const VIDEO = /^[a-f0-9]{32}\.(?:mp4|webm|mov)$/i;

/** La raison est lue par worker.ts pour les statistiques, puis retirée. */
const failed = (reason: string) =>
    new NextResponse('Fetch failed', { status: 502, headers: { 'X-Sakugaa-Note': `Sakugabooru image: ${reason}`.replace(/[^\x20-\x7e]/g, ' ').slice(0, 200) } });

export async function GET(
    _request: NextRequest,
    context: { params: Promise<{ path: string[] }> }
) {
    const path = (await context.params).path.join('/');
    const sourceUrl = `https://www.sakugabooru.com/data/${path}`;

    // Les vidéos ne transitent plus par ici : on renvoie vers le CDN source,
    // qui sait répondre aux requêtes partielles (voir lib/proxy.ts).
    if (VIDEO.test(path)) return NextResponse.redirect(sourceUrl, 308);
    if (!IMAGE.test(path)) return NextResponse.json({ error: 'Invalid path' }, { status: 400 });

    try {
        const response = await cachedFetch(sourceUrl, 2592000, {
            headers: { 'User-Agent': 'Sakugaa/1.0 (https://sakugaa.com)' },
        });
        if (!response.ok) {
            if (response.status === 404) return new NextResponse('Not found', { status: 404 });
            return failed(`HTTP ${response.status}`);
        }
        return new NextResponse(response.body, {
            headers: {
                'Content-Type': response.headers.get('content-type') || 'image/jpeg',
                'Cache-Control': 'public, max-age=2592000, immutable',
                'CDN-Cache-Control': 'public, max-age=2592000',
            },
        });
    } catch (error) {
        console.error('Proxy fetch error:', error);
        return failed(error instanceof Error ? error.message : 'unknown error');
    }
}
