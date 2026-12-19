/**
 * Découpe un MP4 autour d'une image : de l'image complète qui la précède jusqu'à
 * elle. On évite ainsi de lire toute la vidéo pour n'en extraire qu'un instant.
 */
import type { ColorCodes } from '@/lib/video-color';

type Bytes = Uint8Array<ArrayBuffer>;
interface Box { type: string; start: number; body: number; end: number }

/** Images ajoutées après la cible, pour que le décodeur la restitue bien. */
const TRAILING_SAMPLES = 6;

const viewOf = (data: Bytes) => new DataView(data.buffer, data.byteOffset, data.byteLength);

function boxes(data: Bytes, from: number, to: number): Box[] {
    const view = viewOf(data);
    const list: Box[] = [];
    let start = from;
    while (start + 8 <= to) {
        let size = view.getUint32(start);
        let header = 8;
        if (size === 1) {
            if (start + 16 > to) break;
            size = Number(view.getBigUint64(start + 8));
            header = 16;
        }
        const end = size === 0 ? to : start + size;
        if (end > to || end < start + header) break;
        list.push({ type: String.fromCharCode(...data.subarray(start + 4, start + 8)), start, body: start + header, end });
        start = end;
    }
    return list;
}

/** Partie du fichier où se trouve l'index, d'après ses premiers octets ; null si on ne peut pas le savoir. */
export function indexRegion(head: Bytes, size: number): { start: number; end: number } | null {
    const view = viewOf(head);
    let at = 0;
    while (at + 16 <= head.byteLength) {
        const short = view.getUint32(at);
        const length = short === 1 ? Number(view.getBigUint64(at + 8)) : short || size - at;
        if (length < 8 || at + length > size) return null;
        if (view.getUint32(at + 4) === 0x6d6f6f76) return { start: at, end: at + length };
        at += length;
    }
    // Au-delà de ce qui est reçu, sans doute après les images : tout ce qui suit est nécessaire.
    return at < size ? { start: at, end: size } : null;
}

function find(data: Bytes, parent: Box, ...path: string[]): Box | undefined {
    let box: Box | undefined = parent;
    for (const type of path) {
        if (!box) return undefined;
        box = boxes(data, box.body, box.end).find(child => child.type === type);
    }
    return box;
}

export function concat(parts: Bytes[]): Bytes {
    const out = new Uint8Array(parts.reduce((sum, part) => sum + part.byteLength, 0));
    let offset = 0;
    for (const part of parts) {
        out.set(part, offset);
        offset += part.byteLength;
    }
    return out;
}

export function box(type: string, ...parts: Bytes[]): Bytes {
    const body = concat(parts);
    const out = new Uint8Array(body.byteLength + 8);
    viewOf(out).setUint32(0, out.byteLength);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(body, 8);
    return out;
}

export function words(...values: number[]): Bytes {
    const out = new Uint8Array(values.length * 4);
    const view = viewOf(out);
    values.forEach((value, i) => view.setInt32(i * 4, value | 0));
    return out;
}

/** Table « nombre, valeur » développée : une valeur par image. */
function runs(data: Bytes, table: Box): number[] {
    const view = viewOf(data);
    const values: number[] = [];
    for (let i = 0, at = table.body + 8; i < view.getUint32(table.body + 4); i++, at += 8) {
        const value = view.getInt32(at + 4);
        for (let n = view.getUint32(at); n > 0; n--) values.push(value);
    }
    return values;
}

export interface Mp4Window {
    /** Partie du fichier à lire. */
    start: number;
    end: number;
    /** Position de l'image voulue dans la mini-vidéo, en secondes. */
    time: number;
    build(media: Bytes): Bytes;
}

/** Où se trouve chaque image de la vidéo, et quand elle s'affiche. `file` doit contenir l'index complet (moov). */
function readTrack(file: Bytes) {
    const view = viewOf(file);
    const moov = boxes(file, 0, file.byteLength).find(child => child.type === 'moov');
    if (!moov) return null;

    const tracks = boxes(file, moov.body, moov.end).filter(child => child.type === 'trak');
    const track = tracks.find(candidate => {
        const handler = find(file, candidate, 'mdia', 'hdlr');
        return handler && String.fromCharCode(...file.subarray(handler.body + 8, handler.body + 12)) === 'vide';
    });
    const movieHeader = find(file, moov, 'mvhd');
    const mediaHeader = track && find(file, track, 'mdia', 'mdhd');
    const info = track && find(file, track, 'mdia', 'minf');
    const table = info && find(file, info, 'stbl');
    if (!track || !movieHeader || !mediaHeader || !info || !table) return null;

    const part = (parent: Box, type: string) => find(file, parent, type);
    const [stsd, stts, stsc, stsz] = ['stsd', 'stts', 'stsc', 'stsz'].map(type => part(table, type));
    const chunks = part(table, 'stco') ?? part(table, 'co64');
    if (!stsd || !stts || !stsc || !stsz || !chunks) return null;

    const durations = runs(file, stts);
    const count = view.getUint32(stsz.body + 8);
    if (!count || durations.length < count) return null;
    const compositionTable = part(table, 'ctts');
    const shifts = compositionTable ? runs(file, compositionTable) : [];
    const shift = (i: number) => shifts[i] ?? 0;

    const fixedSize = view.getUint32(stsz.body + 4);
    const size = (i: number) => fixedSize || view.getUint32(stsz.body + 12 + i * 4);
    const decode: number[] = [];
    for (let i = 0, at = 0; i < count; i++) {
        decode.push(at);
        at += durations[i] ?? 0;
    }
    const shownAt = (i: number) => (decode[i] ?? 0) + shift(i);

    // Position de chaque image dans le fichier.
    const offsets: number[] = [];
    const chunkCount = view.getUint32(chunks.body + 4);
    const runsCount = view.getUint32(stsc.body + 4);
    for (let chunk = 1, run = 0; chunk <= chunkCount && offsets.length < count; chunk++) {
        while (run + 1 < runsCount && view.getUint32(stsc.body + 8 + (run + 1) * 12) <= chunk) run++;
        let offset = chunks.type === 'co64'
            ? Number(view.getBigUint64(chunks.body + 8 + (chunk - 1) * 8))
            : view.getUint32(chunks.body + 8 + (chunk - 1) * 4);
        for (let n = view.getUint32(stsc.body + 8 + run * 12 + 4); n > 0 && offsets.length < count; n--) {
            const index = offsets.length;
            offsets.push(offset);
            offset += size(index);
        }
    }
    if (offsets.length < count) return null;

    // Le lecteur compte le temps à partir du début indiqué par la liste de montage.
    const mediaScale = view.getUint32(mediaHeader.body + (view.getUint8(mediaHeader.body) ? 20 : 12));
    const movieScale = view.getUint32(movieHeader.body + (view.getUint8(movieHeader.body) ? 20 : 12));
    const edits = find(file, track, 'edts', 'elst');
    let origin = 0;
    /** Délai écrit avant la première image. */
    let delay = 0;
    if (edits) {
        const wide = view.getUint8(edits.body) === 1;
        for (let i = 0, at = edits.body + 8; i < view.getUint32(edits.body + 4); i++, at += wide ? 20 : 12) {
            const start = wide ? Number(view.getBigInt64(at + 8)) : view.getInt32(at + 4);
            if (start >= 0) { origin = start; break; }
            delay += (wide ? Number(view.getBigUint64(at)) : view.getUint32(at)) / movieScale * mediaScale;
        }
    }
    const keys = part(table, 'stss');
    const isKey = keys ? new Set(Array.from({ length: view.getUint32(keys.body + 4) }, (_, i) => view.getUint32(keys.body + 8 + i * 4) - 1)) : null;
    return { view, track, movieHeader, info, table, part, stsd, durations, count, shift, size, shownAt, offsets, mediaScale, movieScale, origin: origin - delay, isKey };
}

export interface VideoSample { offset: number; size: number; key: boolean; /** Moment d'affichage, en secondes. */ time: number }

/** Images d'une vidéo H.264 dans l'ordre de décodage, pour les lire sans lecteur ; null pour un autre format. */
export function videoSamples(file: Bytes): { config: VideoDecoderConfig; samples: VideoSample[]; duration: number; color: ColorCodes | null } | null {
    const found = readTrack(file);
    if (!found) return null;
    const { view, stsd, count, shownAt, offsets, size, durations, mediaScale, origin, isKey } = found;
    const entry = boxes(file, stsd.body + 8, stsd.end)[0];
    if (!entry || !/^avc[13]$/.test(entry.type)) return null;
    const avcC = boxes(file, entry.body + 78, entry.end).find(child => child.type === 'avcC');
    if (!avcC) return null;
    const colr = boxes(file, entry.body + 78, entry.end).find(child => child.type === 'colr' && view.getUint32(child.body) === 0x6e636c78);
    const codec = `${entry.type}.${Array.from(file.subarray(avcC.body + 1, avcC.body + 4), byte => byte.toString(16).padStart(2, '0')).join('')}`;
    const samples = Array.from({ length: count }, (_, i): VideoSample => ({
        offset: offsets[i]!, size: size(i), key: !isKey || isKey.has(i), time: (shownAt(i) - origin) / mediaScale,
    }));
    return {
        color: colr ? { primaries: view.getUint16(colr.body + 4), transfer: view.getUint16(colr.body + 6), matrix: view.getUint16(colr.body + 8), full: view.getUint8(colr.body + 10) > 127 } : null,
        config: { codec, codedWidth: view.getUint16(entry.body + 24), codedHeight: view.getUint16(entry.body + 26), description: file.slice(avcC.body, avcC.end) },
        samples,
        duration: samples.reduce((end, { time }, i) => Math.max(end, time + (durations[i] ?? 0) / mediaScale), 0),
    };
}

/** `time` est l'instant voulu, en secondes. */
export function findWindow(file: Bytes, time: number): Mp4Window | null {
    const found = readTrack(file);
    if (!found) return null;
    const { track, movieHeader, info, part, stsd, durations, count, shift, size, shownAt, offsets, mediaScale, movieScale, origin, isKey } = found;
    const wanted = time * mediaScale + origin;

    let target = 0;
    for (let i = 0; i < count; i++) {
        const at = shownAt(i);
        if (at <= wanted && (at > shownAt(target) || shownAt(target) > wanted)) target = i;
    }
    let key = target;
    if (isKey) {
        key = 0;
        for (const index of isKey) if (index <= target && shownAt(index) <= shownAt(target)) key = index;
    }

    const samples = Array.from({ length: Math.min(count, target + TRAILING_SAMPLES + 1) - key }, (_, i) => key + i);
    const start = Math.min(...samples.map(i => offsets[i] ?? 0));
    const end = Math.max(...samples.map(i => (offsets[i] ?? 0) + size(i)));
    const length = samples.reduce((sum, i) => sum + (durations[i] ?? 0), 0);

    const copy = (source: Box) => file.slice(source.start, source.end);
    const copies = (parent: Box, ...types: string[]) =>
        boxes(file, parent.body, parent.end).filter(child => types.includes(child.type)).map(copy);
    const mdia = part(track, 'mdia')!;

    const index = (mediaStart: number) => box('moov',
        copy(movieHeader),
        box('trak',
            ...copies(track, 'tkhd'),
            box('edts', box('elst', words(0, 1, Math.ceil(length / mediaScale * movieScale), shift(key), 0x10000))),
            box('mdia',
                ...copies(mdia, 'mdhd', 'hdlr'),
                box('minf',
                    ...copies(info, 'vmhd', 'dinf'),
                    box('stbl',
                        copy(stsd),
                        box('stts', words(0, samples.length, ...samples.flatMap(i => [1, durations[i] ?? 0]))),
                        box('ctts', words(0x01000000, samples.length, ...samples.flatMap(i => [1, shift(i)]))),
                        box('stss', words(0, 1, 1)),
                        box('stsc', words(0, 1, 1, 1, 1)),
                        box('stsz', words(0, 0, samples.length, ...samples.map(size))),
                        box('stco', words(0, samples.length, ...samples.map(i => (offsets[i] ?? 0) - start + mediaStart)))
                    )))));

    return {
        start,
        end,
        time: (shownAt(target) - shownAt(key) + (durations[target] ?? 0) / 2) / mediaScale,
        build(media) {
            const type = box('ftyp', new TextEncoder().encode('isom'), words(512), new TextEncoder().encode('isomiso2avc1mp41'));
            const mediaStart = type.byteLength + index(0).byteLength + 8;
            return concat([type, index(mediaStart), box('mdat', media)]);
        },
    };
}
