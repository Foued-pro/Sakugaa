import { downloaded, MAX_BYTES } from '@/lib/align';
import { openFrames, type FrameReader } from '@/lib/frame-reader';
import { receive } from '@/lib/incoming';

/** Peu de morceaux à la fois : le début, dont on a besoin tout de suite, arrive plus vite. */
const AT_ONCE = 1;

async function open(src: string, original: string, signal: AbortSignal, onFail: () => void): Promise<FrameReader | null> {
    const file = await downloaded(src);
    signal.throwIfAborted();
    if (file) return openFrames({ file, ready: async () => undefined, index: async () => undefined }, onFail);
    // Calage déjà connu : la vidéo n'a pas encore été téléchargée. On commence sans attendre la fin.
    if (!original.endsWith('.mp4')) return null;
    return openFrames(await receive(original, MAX_BYTES, signal, () => undefined, AT_ONCE), onFail);
}

/** Les images de chaque vidéo demandée (« original » vide : pas de vidéo de ce côté) ; null si l'une d'elles ne peut pas être lue ainsi. */
export async function openFilms(sources: string[], originals: string[], signal: AbortSignal, onFail: () => void): Promise<(FrameReader | null)[] | null> {
    const films = await Promise.all(sources.map((src, side) => (originals[side] ? open(src, originals[side], signal, onFail).catch(() => null) : null)));
    if (!signal.aborted && films.every((film, side) => film || !originals[side])) return films;
    for (const film of films) film?.close();
    return null;
}
