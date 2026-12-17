import { getCloudflareContext } from '@opennextjs/cloudflare';
import { parseContact } from '@/lib/contact';

const SENDER = 'contact@sakugaa.com';
const MAX_BODY = 30_000;

type ContactEnv = {
    EMAIL?: { send(message: { to: string; from: { email: string; name: string }; replyTo: string; subject: string; text: string }): Promise<unknown> };
    CONTACT_LIMIT?: { limit(options: { key: string }): Promise<{ success: boolean }> };
    /** Adresse qui reçoit les messages : secret Cloudflare, le dépôt étant public. */
    CONTACT_EMAIL?: string;
};

const reply = (status: number) => Response.json({ ok: status === 200 }, { status });

export async function POST(request: Request) {
    if (!request.headers.get('content-type')?.startsWith('application/json')) return reply(415);

    const raw = await request.text();
    if (raw.length > MAX_BODY) return reply(413);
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

    const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
    if (env.CONTACT_LIMIT && !(await env.CONTACT_LIMIT.limit({ key: ip })).success) return reply(429);

    try {
        await env.EMAIL.send({
            to: env.CONTACT_EMAIL,
            from: { email: SENDER, name: 'Sakugaa' },
            replyTo: contact.email,
            subject: `[Sakugaa] Message from ${contact.name}`,
            text: `${contact.message}\n\n— ${contact.name} <${contact.email}>`,
        });
        return reply(200);
    } catch (error) {
        console.error('Contact : envoi refusé', (error as { code?: string }).code ?? 'inconnu');
        return reply(502);
    }
}
