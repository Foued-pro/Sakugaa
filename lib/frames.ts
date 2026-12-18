import { getCloudflareContext } from '@opennextjs/cloudflare';
import { edgeCache, runInBackground } from '@/lib/edge-cache';
import { frameKey } from '@/lib/frame-key';
import { isRobotVisit } from '@/lib/robot-visit';

const SITE = 'https://sakugaa.com';
/** Cloudflare refuse les extractions au-delà d'un certain nombre à la fois. */
const AT_ONCE = 3;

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
 * Fabrique en arrière-plan les images nettes du bas de la liste, pour qu'elles soient
 * prêtes quand on y descend. La page n'attend pas : le navigateur demande lui-même
 * les premières et montre la miniature de Sakugabooru en attendant.
 */
export function prepareFrames(frames: string[], visible = 9): void {
    let self: Env['WORKER_SELF_REFERENCE'];
    try {
        const { env, ctx } = getCloudflareContext();
        // Un robot ne descend pas dans la page : rien à préparer pour lui.
        if (isRobotVisit(ctx)) return;
        self = (env as unknown as Env).WORKER_SELF_REFERENCE;
    } catch {
        // Hors de Cloudflare : rien à préparer.
    }
    const cache = edgeCache();
    if (!self || !cache || process.env.NODE_ENV === 'development') return;

    const later = [...new Set(frames.filter(Boolean))].slice(visible);
    const run = async (list: string[]) => {
        const queue = [...list];
        await Promise.all(Array.from({ length: AT_ONCE }, async () => {
            for (let frame = queue.shift(); frame; frame = queue.shift()) await prepare(frame, self, cache).catch(() => {});
        }));
    };
    if (later.length) runInBackground(run(later));
}
