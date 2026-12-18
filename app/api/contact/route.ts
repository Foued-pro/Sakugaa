import { getCloudflareContext } from '@opennextjs/cloudflare';
import { contactEmail, parseContact } from '@/lib/contact';
import { rateLimitKey } from '@/lib/rate-limit';
import { recordServerEvent, type AnalyticsDataset } from '@/server/analytics';

const SENDER = 'contact@sakugaa.com';
const MAX_BODY = 30_000;
const ALLOWED_ORIGIN = 'https://sakugaa.com';

type ContactEnv = {
    EMAIL?: { send(message: { to: string; from: { email: string; name: string }; replyTo: string; subject: string; text: string; html: string }): Promise<unknown> };
    CONTACT_LIMIT?: { limit(options: { key: string }): Promise<{ success: boolean }> };
    /** Adresse qui reçoit les messages : secret Cloudflare, le dépôt étant public. */
    CONTACT_EMAIL?: string;
    ANALYTICS?: AnalyticsDataset;
};

const reply = (status: number) => Response.json({ ok: status === 200 }, { status });

function isAllowedOrigin(request: Request): boolean {
    if (request.headers.get('sec-fetch-site') === 'cross-site') return false;
    const origin = request.headers.get('origin');
    if (!origin) return true;
    if (origin === ALLOWED_ORIGIN) return true;
    if (process.env.NODE_ENV !== 'production' && /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin)) {
        return true;
    }
    return false;
}

async function readBoundedText(request: Request, maxBytes: number): Promise<string | null> {
    const contentLength = Number(request.headers.get('content-length') ?? '0');
    if (Number.isFinite(contentLength) && contentLength > maxBytes) return null;

    if (!request.body) return '';
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;

    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        total += value.byteLength;
        if (total > maxBytes) {
            await reader.cancel().catch(() => {});
            return null;
        }
        chunks.push(value);
    }

    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return new TextDecoder().decode(merged);
}

export async function POST(request: Request) {
    if (!isAllowedOrigin(request)) return reply(403);
    if (!request.headers.get('content-type')?.startsWith('application/json')) return reply(415);

    const raw = await readBoundedText(request, MAX_BODY);
    if (raw === null) return reply(413);

    let body: unknown;
    try {
        body = JSON.parse(raw);
    } catch {
        return reply(400);
    }

    // Champ piège rempli : on répond « envoyé » au robot sans rien envoyer.
    if ((body as { website?: unknown } | null)?.website) return reply(200);

    const contact = parseContact(body);
    if (!contact) return reply(400);

    const env = getCloudflareContext().env as unknown as ContactEnv;
    if (!env.EMAIL || !env.CONTACT_EMAIL) {
        console.error('Contact : EMAIL ou CONTACT_EMAIL non configuré');
        return reply(503);
    }

    const key = rateLimitKey(request);
    if (env.CONTACT_LIMIT && !(await env.CONTACT_LIMIT.limit({ key })).success) return reply(429);

    try {
        await env.EMAIL.send({
            to: env.CONTACT_EMAIL,
            from: { email: SENDER, name: 'Sakugaa' },
            replyTo: contact.email,
            ...contactEmail(contact),
        });
        recordServerEvent(env, request, 'contact');
        return reply(200);
    } catch (error) {
        console.error('Contact : envoi refusé', (error as { code?: string }).code ?? 'inconnu');
        return reply(502);
    }
}
