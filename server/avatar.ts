/** Photos de profil : un petit JPEG carré, préparé par le navigateur et revérifié ici. */
import { AVATAR_MAX_BYTES, AVATAR_SIZE } from '../lib/account-rules';
import { randomToken } from './crypto';
import type { ReadyEnv } from './env';

/** Vrai JPEG aux dimensions exactes : une petite image peut sinon en annoncer une gigantesque. */
export function isAvatar(bytes: Uint8Array): boolean {
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) return false;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let sized = false;
    for (let at = 2; at + 9 < bytes.length;) {
        if (bytes[at] !== 0xff) return false;
        const marker = bytes[at + 1]!;
        // Début des données : toutes les dimensions ont été vues.
        if (marker === 0xda) return sized;
        // SOF0 à SOF15, sauf les trois codes réservés à autre chose.
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
            if (sized || view.getUint16(at + 5) !== AVATAR_SIZE || view.getUint16(at + 7) !== AVATAR_SIZE) return false;
            sized = true;
        }
        const length = view.getUint16(at + 2);
        if (length < 2) return false;
        at += 2 + length;
    }
    return false;
}

async function readBytes(request: Request): Promise<Uint8Array | null> {
    if (request.headers.get('content-type') !== 'image/jpeg' || !request.body) return null;
    const bytes = new Uint8Array(AVATAR_MAX_BYTES);
    let size = 0;
    for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
        if (size + chunk.byteLength > AVATAR_MAX_BYTES) return null;
        bytes.set(chunk, size);
        size += chunk.byteLength;
    }
    return bytes.slice(0, size);
}

/** Adresse de la nouvelle photo, ou null si le fichier est refusé. */
export async function saveAvatar(request: Request, env: ReadyEnv, userId: string): Promise<string | null> {
    const bytes = await readBytes(request);
    if (!bytes || !isAvatar(bytes)) return null;
    // Nouvelle adresse à chaque photo : l'ancienne ne reste pas affichée depuis un cache.
    const id = randomToken().slice(0, 22);
    await env.DB.prepare('INSERT INTO avatars (id, user_id, image) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET id = excluded.id, image = excluded.image')
        .bind(id, userId, bytes).run();
    return id;
}

export async function serveAvatar(id: string, env: ReadyEnv): Promise<Response> {
    const row = await env.DB.prepare('SELECT a.image FROM avatars a JOIN users u ON u.id = a.user_id WHERE a.id = ? AND u.banned = 0')
        .bind(id).first<{ image: ArrayBuffer | number[] }>();
    return new Response(row && new Uint8Array(row.image), {
        status: row ? 200 : 404,
        headers: {
            // Type imposé : le fichier ne peut pas être lu comme une page web.
            'Content-Type': 'image/jpeg',
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': "default-src 'none'; sandbox",
            'Cache-Control': row ? 'public, max-age=3600' : 'no-store',
        },
    });
}
