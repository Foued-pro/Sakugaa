import { getCloudflareContext } from '@opennextjs/cloudflare';
import { edgeCache, runInBackground } from '@/lib/edge-cache';

const SITE = 'https://sakugaa.com';
/** Les images visibles à l'ouverture : la page les attend, mais pas plus longtemps que ça. */
const MAX_WAIT_MS = 4_000;
/** À changer quand les réglages d'extraction changent, pour refaire les images. */
const VERSION = 3;

export const frameKey = (file: string, time?: string) =>
    `${SITE}/api/frame/${file.toLowerCase()}?v=${VERSION}${time ? `&t=${time}` : ''}`;

interface Env { WORKER_SELF_REFERENCE?: { fetch(url: string): Promise<Response> } }

async function prepare(frame: string, self: NonNullable<Env['WORKER_SELF_REFERENCE']>, cache: Cache) {
    const file = frame.slice(frame.lastIndexOf('/') + 1);
    const hit = await cache.match(frameKey(file));
    if (hit) return void await hit.body?.cancel();
    // Un appel par image : chacune a son propre temps de calcul, la page n'est pas ralentie.
    const response = await self.fetch(SITE + frame);
    await response.body?.cancel();
}

/**
 * Fabrique les images nettes qui n'existent pas encore, avant d'envoyer la page.
 * Les premières sont attendues, les suivantes se font en arrière-plan.
 */
export async function prepareFrames(frames: string[], visible = 9): Promise<void> {
    let self: Env['WORKER_SELF_REFERENCE'];
    try {
        self = (getCloudflareContext().env as unknown as Env).WORKER_SELF_REFERENCE;
    } catch {
        // Hors de Cloudflare : rien à préparer.
    }
    const cache = edgeCache();
    if (!self || !cache || process.env.NODE_ENV === 'development') return;

    const all = [...new Set(frames.filter(Boolean))];
    const run = (list: string[]) => Promise.all(list.map(frame => prepare(frame, self, cache).catch(() => {})));
    // Les images visibles d'abord : les autres ne leur prennent pas de temps.
    const first = run(all.slice(0, visible));
    runInBackground(first.then(() => run(all.slice(visible))));
    await Promise.race([first, new Promise(resolve => setTimeout(resolve, MAX_WAIT_MS))]);
}
