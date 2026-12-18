import type { Incoming } from '@/lib/incoming';
import { videoSamples } from '@/lib/mp4-window';

/** Images envoyées d'avance au décodeur : assez pour l'occuper, sans remplir la mémoire. */
const QUEUE = 24;
const STALL_MS = 8000;

/**
 * Lit une vidéo d'une traite, sans se déplacer image par image dans un lecteur : environ
 * dix fois plus rapide. Appelle `onFrame` pour chaque moment de `times` (croissants, en secondes).
 * Commence dès que l'index est là, sans attendre la fin du téléchargement.
 * Renvoie false si ce navigateur ou cette vidéo ne le permet pas.
 */
export async function decodeFrames({ file, ready, index }: Pick<Incoming, 'file' | 'ready' | 'index'>, timesFor: (duration: number) => number[], signal: AbortSignal, onFrame: (frame: VideoFrame, index: number) => void): Promise<boolean> {
    if (typeof VideoDecoder === 'undefined') return false;
    await index();
    const track = videoSamples(file);
    if (!track || !(await VideoDecoder.isConfigSupported(track.config).catch(() => null))?.supported) return false;
    signal.throwIfAborted();

    const stamp = (time: number) => Math.round(time * 1e6);
    const shown = [...new Set(track.samples.map(({ time }) => stamp(time)))].sort((a, b) => a - b);
    // Chaque moment appartient à la dernière image affichée avant lui.
    const wanted = new Map<number, number[]>();
    const times = timesFor(track.duration);
    let at = 0;
    times.forEach((time, index) => {
        while (at + 1 < shown.length && shown[at + 1]! <= stamp(time)) at++;
        const key = shown[at]!;
        wanted.set(key, [...(wanted.get(key) ?? []), index]);
    });

    let done = 0;
    let failure: unknown;
    const decoder = new VideoDecoder({
        output: frame => {
            try {
                for (const index of signal.aborted ? [] : wanted.get(frame.timestamp) ?? []) { onFrame(frame, index); done++; }
                // Certains fichiers ont deux images au même moment.
                wanted.delete(frame.timestamp);
            } catch (error) {
                failure ??= error;
            } finally {
                frame.close();
            }
        },
        error: error => { failure ??= error; },
    });
    const room = () => new Promise<void>(resolve => {
        const timer = setTimeout(() => { failure ??= new Error('Décodeur bloqué'); resolve(); }, STALL_MS);
        decoder.addEventListener('dequeue', () => { clearTimeout(timer); resolve(); }, { once: true });
    });
    try {
        decoder.configure(track.config);
        for (const { offset, size, key, time } of track.samples) {
            await ready(offset, offset + size);
            while (decoder.decodeQueueSize > QUEUE && !failure) await room();
            signal.throwIfAborted();
            if (failure) return false;
            decoder.decode(new EncodedVideoChunk({ type: key ? 'key' : 'delta', timestamp: stamp(time), data: file.subarray(offset, offset + size) }));
        }
        await decoder.flush();
    } catch {
        signal.throwIfAborted();
        return false;
    } finally {
        if (decoder.state !== 'closed') decoder.close();
    }
    return !failure && done === times.length;
}
