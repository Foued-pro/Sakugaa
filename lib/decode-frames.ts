import type { Incoming } from '@/lib/incoming';
import { videoSamples } from '@/lib/mp4-window';

/** Images envoyées d'avance au décodeur : assez pour l'occuper, sans remplir la mémoire. */
const QUEUE = 24;
const STALL_MS = 8000;

type Source = Pick<Incoming, 'file' | 'ready' | 'index'>;
type Track = NonNullable<ReturnType<typeof videoSamples>>;
/** « indexes » : les moments demandés que cette image couvre ; « order » : son rang dans la vidéo. */
type OnFrame = (frame: VideoFrame, indexes: number[], order: number) => void;
/** Moments demandés, d'après la durée et le début de chaque image. */
type Plan = (duration: number, starts: number[]) => number[];

/**
 * Lit une vidéo d'une traite, sans se déplacer image par image dans un lecteur : environ
 * dix fois plus rapide. Appelle `onFrame` pour chaque image, dans l'ordre, avec les moments demandés
 * (croissants, en secondes) qu'elle couvre.
 * Commence dès que l'index est là, sans attendre la fin du téléchargement.
 * Renvoie false si ce navigateur ou cette vidéo ne le permet pas.
 */
export async function decodeFrames(source: Source, plan: Plan, signal: AbortSignal, onFrame: OnFrame): Promise<boolean> {
    if (typeof VideoDecoder === 'undefined') return false;
    await source.index();
    const track = videoSamples(source.file);
    if (!track) return false;
    // La carte graphique refuse certains fichiers un peu abîmés, que le décodeur logiciel lit très bien.
    return await decodeTrack(source, track, track.config, plan, signal, onFrame)
        || decodeTrack(source, track, { ...track.config, hardwareAcceleration: 'prefer-software' }, plan, signal, onFrame);
}

async function decodeTrack({ file, ready }: Source, track: Track, config: VideoDecoderConfig, plan: Plan, signal: AbortSignal, onFrame: OnFrame): Promise<boolean> {
    if (!(await VideoDecoder.isConfigSupported(config).catch(() => null))?.supported) return false;
    signal.throwIfAborted();

    const stamp = (time: number) => Math.round(time * 1e6);
    const shown = [...new Set(track.samples.map(({ time }) => stamp(time)))].sort((a, b) => a - b);
    const times = plan(track.duration, shown.map(value => value / 1e6));
    const orders = new Map(shown.map((value, order) => [value, order]));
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
                const order = orders.get(frame.timestamp);
                if (signal.aborted || order === undefined) return;
                const indexes = wanted.get(frame.timestamp) ?? [];
                onFrame(frame, indexes, order);
                done += indexes.length;
                // Certains fichiers ont deux images au même moment.
                orders.delete(frame.timestamp);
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
