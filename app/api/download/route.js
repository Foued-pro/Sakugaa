import { NextResponse } from "next/server";

export const runtime = 'edge';

// Seuls les fichiers de Sakugabooru sont autorisés : sans ce contrôle, n'importe
// qui pouvait faire passer n'importe quel site par sakugaa.com.
const ALLOWED = /^https:\/\/(?:www\.)?sakugabooru\.com\/data\/[a-f0-9]{32}\.(mp4|webm|mov|gif|jpg|jpeg|png)$/i;

export async function GET(request) {
    const { searchParams } = new URL(request.url);
    const match = (searchParams.get('url') || '').match(ALLOWED);
    if (!match) return NextResponse.json({ error: 'Invalid URL' }, { status: 400 });

    const id = (searchParams.get('id') || '').replace(/\D/g, '') || 'clip';

    try {
        const response = await fetch(match[0]);
        if (!response.ok) return NextResponse.json({ error: 'File unavailable' }, { status: 502 });

        const headers = new Headers({
            'Content-Disposition': `attachment; filename="sakuga-${id}.${match[1].toLowerCase()}"`,
            'Content-Type': response.headers.get('Content-Type') || 'application/octet-stream',
        });
        const length = response.headers.get('Content-Length');
        if (length) headers.set('Content-Length', length);
        return new NextResponse(response.body, { headers });
    } catch {
        return NextResponse.json({ error: 'Download failed' }, { status: 502 });
    }
}
