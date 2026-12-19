import { downloaded, MAX_BYTES } from '@/lib/align';
import { openFrames, type FrameReader } from '@/lib/frame-reader';
import { receive } from '@/lib/incoming';

/** Peu de morceaux à la fois : le début, dont on a besoin tout de suite, arrive plus vite. */
const AT_ONCE = 1;

export type PairFrames = [FrameReader, FrameReader];

async function open(src: string, original: string, signal: AbortSignal): Promise<FrameReader | null> {
    const file = await downloaded(src);
    signal.throwIfAborted();
    if (file) return openFrames({ file, ready: async () => undefined, index: async () => undefined });
    // Calage déjà connu : la vidéo n'a pas encore été téléchargée. On commence sans attendre la fin.
    if (!original.endsWith('.mp4')) return null;
    return openFrames(await receive(original, MAX_BYTES, signal, () => undefined, AT_ONCE));
}

/** Les images des deux vidéos ; null si l'une des deux ne peut pas être lue ainsi. */
export async function openPair(sources: [string, string], originals: [string, string], signal: AbortSignal): Promise<PairFrames | null> {
    const [left, right] = await Promise.all(sources.map((src, side) => open(src, originals[side]!, signal).catch(() => null)));
    if (left && right && !signal.aborted) return [left, right];
    left?.close();
    right?.close();
    return null;
}
