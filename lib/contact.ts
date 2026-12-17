export const CONTACT_LIMITS = { name: 100, email: 254, message: 5000 } as const;

type ContactMessage = { name: string; email: string; message: string };

/** Renvoie un message nettoyé, ou null si un champ est absent, trop long ou invalide. */
export function parseContact(body: unknown): ContactMessage | null {
    if (typeof body !== 'object' || body === null) return null;
    const read = (key: keyof typeof CONTACT_LIMITS) => {
        const value = (body as Record<string, unknown>)[key];
        if (typeof value !== 'string') return null;
        const text = value.trim();
        return text && text.length <= CONTACT_LIMITS[key] ? text : null;
    };
    const name = read('name')?.replace(/\s+/g, ' ');
    const email = read('email');
    const message = read('message');
    if (!name || !email || !message) return null;
    return /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(email) ? { name, email, message } : null;
}

const escapeHtml = (text: string) =>
    text.replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);

/** E-mail reçu par le propriétaire du site, en version texte et HTML. */
export function contactEmail({ name, email, message }: ContactMessage) {
    const [safeName, safeEmail, safeMessage] = [name, email, message].map(escapeHtml);
    return {
        subject: `[Sakugaa] Message de ${name}`,
        text: `De : ${name}\nE-mail : ${email}\n\n${message}\n\n--\nRéponds à cet e-mail pour écrire directement à ${name}.`,
        html: `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:24px 16px;background:#f5f3ff;font-family:Arial,Helvetica,sans-serif;color:#1a1a1a">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;padding:28px">
<p style="margin:0 0 20px;font-size:20px;font-weight:bold">Nouveau message</p>
<p style="margin:0 0 6px;font-size:15px"><span style="color:#6b7280">De :</span> <strong>${safeName}</strong></p>
<p style="margin:0 0 20px;font-size:15px"><span style="color:#6b7280">E-mail :</span> <a href="mailto:${safeEmail}" style="color:#7c3aed">${safeEmail}</a></p>
<div style="border-top:1px solid #e5e7eb;padding:20px 0;font-size:16px;line-height:1.6;white-space:pre-wrap;word-break:break-word">${safeMessage}</div>
<p style="margin:0;border-top:1px solid #e5e7eb;padding-top:16px;font-size:13px;color:#6b7280">Réponds à cet e-mail pour écrire directement à ${safeName}.</p>
</div></body></html>`,
    };
}
