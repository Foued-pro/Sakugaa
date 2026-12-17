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
