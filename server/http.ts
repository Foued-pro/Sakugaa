export function json(data: unknown, status = 200, cookies: string[] = []): Response {
    const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    for (const cookie of cookies) headers.append('Set-Cookie', cookie);
    return new Response(JSON.stringify(data), { status, headers });
}
export const fail = (status: number, error: string) => json({ error }, status);

/** Corps JSON, ou null s'il est trop gros ou illisible. */
export async function readJson(request: Request, maxBytes: number): Promise<Record<string, unknown> | null> {
    if (!request.headers.get('content-type')?.startsWith('application/json') || !request.body) return null;
    const decoder = new TextDecoder();
    let size = 0;
    let text = '';
    for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
        size += chunk.byteLength;
        if (size > maxBytes) return null;
        text += decoder.decode(chunk, { stream: true });
    }
    try {
        const body: unknown = JSON.parse(text + decoder.decode());
        return typeof body === 'object' && body !== null && !Array.isArray(body) ? body as Record<string, unknown> : null;
    } catch {
        return null;
    }
}
