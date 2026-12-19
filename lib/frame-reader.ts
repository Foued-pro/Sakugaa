/**
 * Images d'une vidéo, sorties une par une et gardées prêtes un peu à l'avance. C'est nous qui choisissons
 * laquelle montrer et quand, au lieu du lecteur du navigateur : deux vidéos restent ainsi sur la bonne paire.
 */
import type { Incoming } from '@/lib/incoming';
import { videoSamples } from '@/lib/mp4-window';
import { colorSpaceOf } from '@/lib/video-color';

export type Source = Pick<Incoming, 'file' | 'ready' | 'index'>;

/** Images envoyées d'avance au décodeur. */
const QUEUE = 4;
/** Certains fichiers ne rendent une image qu'après en avoir reçu une quinzaine d'autres. */
const IN_FLIGHT = 20;
const STALL_MS = 8000;
/** Mémoire accordée aux images prêtes d'une vidéo, en octets. */
const MEMORY = 130_000_000;
const MIN_AHEAD = 10;
const MAX_AHEAD = 24;
/** Images gardées juste avant celle demandée, pour reculer sans tout relire. */
const BEHIND = 12;

export interface FrameReader {
    /** Nombre d'images à demander d'avance. */
    ahead: number;
    count: number;
    duration: number;
    /** Images par seconde. */
    fps: number;
    /** Rang de l'image affichée à ce moment. */
    at: (time: number) => number;
    /** Début d'une image, en secondes. */
    start: (order: number) => number;
    /** Milieu d'une image, en secondes. */
    middle: (order: number) => number;
    /** Images à préparer, la plus urgente d'abord ; les autres sont oubliées. */
    want: (orders: number[]) => void;
    get: (order: number) => ImageBitmap | undefined;
    close: () => void;
}

/** null si ce navigateur ou cette vidéo ne le permet pas ; `onFail` si on ne s'en aperçoit qu'en cours de route. */
export async function openFrames(source: Source, onFail: () => void): Promise<FrameReader | null> {
    if (typeof VideoDecoder === 'undefined' || typeof createImageBitmap === 'undefined') return null;
    await source.index();
    const track = videoSamples(source.file);
    if (!track || !track.samples.length || !track.samples[0]!.key) return null;
    const colorSpace = colorSpaceOf(track.config.description as Uint8Array, track.color, track.config.codedHeight ?? 0);
    const config: VideoDecoderConfig = { ...track.config, ...(colorSpace && { colorSpace }) };
    const software: VideoDecoderConfig = { ...config, hardwareAcceleration: 'prefer-software' };
    const supported = async (choice: VideoDecoderConfig) => Boolean((await VideoDecoder.isConfigSupported(choice).catch(() => null))?.supported);
    const configs = [config, software];
    const usable = await Promise.all(configs.map(supported));
    const choices = configs.filter((_, index) => usable[index]);
    if (!choices.length) return null;

    const { samples } = track;
    const stamp = (time: number) => Math.round(time * 1e6);
    const stamps = [...new Set(samples.map(({ time }) => stamp(time)))].sort((a, b) => a - b);
    const starts = [...stamps.map(value => value / 1e6)];
    starts.push(Math.max(track.duration, starts.at(-1)! + 0.001));
    // La cadence la plus courante : une image tenue plus longtemps ne doit pas la fausser.
    const gaps = starts.slice(1).map((start, index) => start - starts[index]!).sort((a, b) => a - b);
    const orderOf = new Map(stamps.map((value, order) => [value, order]));
    /** Place de chaque image dans le fichier, et de l'image complète d'où partir pour la lire. */
    const place = new Map<number, number>();
    const keyOf: number[] = [];
    samples.forEach(({ time, key }, index) => {
        const order = orderOf.get(stamp(time))!;
        if (!place.has(order)) place.set(order, index);
        keyOf.push(key ? index : keyOf[index - 1]!);
    });
    const { codedWidth = 1920, codedHeight = 1080 } = track.config;
    const ahead = Math.max(MIN_AHEAD, Math.min(MAX_AHEAD, Math.floor(MEMORY / (codedWidth * codedHeight * 4))));

    const cache = new Map<number, ImageBitmap>();
    const making = new Set<number>();
    let wanted: number[] = [];
    let wantedSet = new Set<number>();
    let choice = 0;
    let failed = false;
    let closed = false;
    const fail = () => { failed = true; onFail(); };
    let pumping = false;

    let decoder: VideoDecoder | null = null;
    /** Lecture en cours : où elle a commencé, la prochaine image à envoyer, et celles déjà rendues. */
    let first = 0;
    let next = 0;
    let given = new Set<number>();
    let broken = false;
    let wake = () => {};
    const progress = (limit: number) => new Promise<boolean>(resolve => {
        const timer = setTimeout(() => resolve(false), limit);
        wake = () => { clearTimeout(timer); resolve(true); };
    });

    const missing = () => wanted.find(order => !cache.has(order) && !making.has(order));
    const forget = () => {
        for (const [order, image] of cache) {
            if (cache.size <= ahead + IN_FLIGHT) break;
            if (wantedSet.has(order)) continue;
            cache.delete(order);
            image.close();
        }
    };

    const keep = (frame: VideoFrame) => {
        const order = orderOf.get(frame.timestamp);
        if (order !== undefined) given.add(order);
        const target = missing();
        // Les images traversées pour arriver à la bonne ne servent pas, sauf ses voisines ; celles d'après serviront bientôt.
        const useful = order !== undefined && !closed && !cache.has(order) && !making.has(order) && (wantedSet.has(order) || (target !== undefined && order > target - BEHIND));
        if (!useful) {
            frame.close();
            return wake();
        }
        making.add(order);
        createImageBitmap(frame).then(image => {
            if (closed) return image.close();
            cache.set(order, image);
            forget();
        }, () => { broken = true; }).finally(() => {
            frame.close();
            making.delete(order);
            wake();
        });
    };
    const stopDecoder = () => {
        if (decoder && decoder.state !== 'closed') decoder.close();
        decoder = null;
    };
    const startFrom = (sample: number) => {
        if (!decoder || decoder.state === 'closed') {
            const mine = new VideoDecoder({
                output: frame => { if (decoder === mine) keep(frame); else frame.close(); },
                error: () => { if (decoder === mine) { broken = true; wake(); } },
            });
            mine.addEventListener('dequeue', () => wake());
            decoder = mine;
        } else {
            decoder.reset();
        }
        decoder.configure(choices[choice]!);
        first = next = sample;
        given = new Set();
    };

    const pump = async () => {
        if (pumping) return;
        pumping = true;
        try {
            for (let target = missing(); target !== undefined && !closed && !failed; target = missing()) {
                if (broken) {
                    // La carte graphique refuse certains fichiers un peu abîmés, que le décodeur logiciel lit très bien.
                    broken = false;
                    stopDecoder();
                    if (++choice >= choices.length) { fail(); break; }
                }
                const sample = place.get(target)!;
                const key = keyOf[sample]!;
                if (!decoder || sample < first || given.has(target) || key > next) startFrom(key);
                const running: VideoDecoder = decoder!;
                if (next >= samples.length) {
                    await running.flush();
                    if (!given.has(target)) broken = true;
                    // Après une fin de lecture, le décodeur repart forcément d'une image complète.
                    stopDecoder();
                    continue;
                }
                if (running.decodeQueueSize >= QUEUE || next - first - given.size >= IN_FLIGHT) {
                    if (!await progress(STALL_MS)) broken = true;
                    continue;
                }
                const { offset, size, key: complete, time } = samples[next]!;
                const version = next;
                await source.ready(offset, offset + size);
                if (closed || broken || next !== version || running.state !== 'configured') continue;
                running.decode(new EncodedVideoChunk({ type: complete ? 'key' : 'delta', timestamp: stamp(time), data: source.file.subarray(offset, offset + size) }));
                next++;
            }
        } catch {
            if (!closed && !broken) fail();
        } finally {
            pumping = false;
            // Une erreur pendant la fin de lecture : on réessaie avec l'autre décodeur.
            if (broken && !failed && !closed) void pump();
        }
    };

    return {
        ahead,
        count: stamps.length,
        duration: starts.at(-1)!,
        fps: 1 / gaps[gaps.length >> 1]!,
        start: order => starts[order]!,
        at: time => {
            let [low, high] = [0, stamps.length - 1];
            while (low < high) {
                const half = (low + high + 1) >> 1;
                if (starts[half]! <= time) low = half; else high = half - 1;
            }
            return low;
        },
        middle: order => (starts[order]! + starts[order + 1]!) / 2,
        want: orders => {
            if (closed) return;
            wanted = orders;
            wantedSet = new Set(orders);
            void pump();
        },
        get: order => cache.get(order),
        close: () => {
            closed = true;
            wake();
            stopDecoder();
            for (const image of cache.values()) image.close();
            cache.clear();
        },
    };
}
