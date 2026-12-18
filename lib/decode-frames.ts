import type { Incoming } from '@/lib/incoming';
import { videoSamples } from '@/lib/mp4-window';

/** Images envoyées d'avance au décodeur : assez pour l'occuper, sans remplir la mémoire. */
const QUEUE = 24;
const STALL_MS = 8000;

type Source = Pick<Incoming, 'file' | 'ready' | 'index'>;
type Track = NonNullable<ReturnType<typeof videoSamples>>;
type OnFrame = (frame: VideoFrame, index: number) => void;

/**
 * Lit une vidéo d'une traite, sans se déplacer image par image dans un lecteur : environ
 * dix fois plus rapide. Appelle `onFrame` pour chaque moment de `times` (croissants, en secondes).
 * Commence dès que l'index est là, sans attendre la fin du téléchargement.
 * Renvoie false si ce navigateur ou cette vidéo ne le permet pas.
 */
export async function decodeFrames(source: Source, timesFor: (duration: number) => number[], signal: AbortSignal, onFrame: OnFrame): Promise<boolean> {
    if (typeof VideoDecoder === 'undefined') return false;
    await source.index();
    const track = videoSamples(source.file);
    if (!track) return false;
    // La carte graphique refuse certains fichiers un peu abîmés, que le décodeur logiciel lit très bien.
    return await decodeTrack(source, track, track.config, timesFor(track.duration), signal, onFrame)
        || decodeTrack(source, track, { ...track.config, hardwareAcceleration: 'prefer-software' }, timesFor(track.duration), signal, onFrame);
}

async function decodeTrack({ file, ready }: Source, track: Track, config: VideoDecoderConfig, times: number[], signal: AbortSignal, onFrame: OnFrame): Promise<boolean> {
    if (!(await VideoDecoder.isConfigSupported(config).catch(() => null))?.supported) return false;
    signal.throwIfAborted();

    const stamp = (time: number) => Math.round(time * 1e6);
    const shown = [...new Set(track.samples.map(({ time }) => stamp(time)))].sort((a, b) => a - b);
    // Chaque moment appartient à la dernière image affichée avant lui.
    const wanted = new Map<number, number[]>();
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
        decoder.configure(config);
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
