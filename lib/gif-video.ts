/**
 * Transforme un GIF animé en petite vidéo, dans le navigateur : il peut ensuite être lu image par
 * image et calé sur l'animation, comme les autres dessins.
 */
import { readGif } from '@/lib/gif';
import { box, concat, words } from '@/lib/mp4-window';

const SCALE = 24000;
const FRAME = 1001;
const MAX_FRAMES = 3600;
const KEY_EVERY = 24;
const QUEUE = 12;
/** H.264 simple, que tous les navigateurs savent lire. */
const CODEC = 'avc1.42e028';

const text = (value: string) => new TextEncoder().encode(value);
const shorts = (...values: number[]) => Uint8Array.from(values.flatMap(value => [(value >> 8) & 255, value & 255]));
const MATRIX = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000];

interface Chunk { data: Uint8Array<ArrayBuffer>; key: boolean; /** Rang d'affichage. */ rank: number }

function writeMp4(chunks: Chunk[], avcC: Uint8Array<ArrayBuffer>, width: number, height: number): Uint8Array<ArrayBuffer> {
    const length = chunks.length * FRAME;
    const type = box('ftyp', text('isom'), words(512), text('isomiso2avc1mp41'));
    const index = (mediaStart: number) => {
        let offset = mediaStart;
        const offsets = chunks.map(({ data }) => { const at = offset; offset += data.byteLength; return at; });
        return box('moov',
            box('mvhd', words(0, 0, 0, SCALE, length, 0x10000, 0x01000000, 0, 0, ...MATRIX, 0, 0, 0, 0, 0, 0, 2)),
            box('trak',
                box('tkhd', words(3, 0, 0, 1, 0, length, 0, 0, 0, 0, ...MATRIX, width << 16, height << 16)),
                box('mdia',
                    box('mdhd', words(0, 0, 0, SCALE, length, 0x55c40000)),
                    box('hdlr', words(0, 0), text('vide'), words(0, 0, 0), new Uint8Array(1)),
                    box('minf',
                        box('vmhd', words(1, 0, 0)),
                        box('dinf', box('dref', words(0, 1), box('url ', words(1)))),
                        box('stbl',
                            box('stsd', words(0, 1), box('avc1',
                                words(0), shorts(0, 1), words(0, 0, 0, 0), shorts(width, height), words(0x480000, 0x480000, 0), shorts(1),
                                new Uint8Array(32), shorts(24, 0xffff), box('avcC', avcC))),
                            box('stts', words(0, 1, chunks.length, FRAME)),
                            box('ctts', words(0x01000000, chunks.length, ...chunks.flatMap(({ rank }, i) => [1, (rank - i) * FRAME]))),
                            box('stss', words(0, chunks.filter(({ key }) => key).length, ...chunks.flatMap(({ key }, i) => (key ? [i + 1] : [])))),
                            box('stsc', words(0, 1, 1, 1, 1)),
                            box('stsz', words(0, 0, chunks.length, ...chunks.map(({ data }) => data.byteLength))),
                            box('stco', words(0, chunks.length, ...offsets)))))));
    };
    return concat([type, index(type.byteLength + index(0).byteLength + 8), box('mdat', ...chunks.map(({ data }) => data))]);
}

/** Rejette si ce GIF n'est pas animé ou si ce navigateur ne sait pas créer de vidéo. */
export async function gifToVideo(file: Uint8Array, signal: AbortSignal): Promise<Uint8Array<ArrayBuffer>> {
    const gif = readGif(file);
    if (!gif || typeof VideoEncoder === 'undefined') throw new Error('GIF illisible');
    // Le format vidéo n'accepte que des dimensions paires.
    const [width, height] = [gif.width + (gif.width & 1), gif.height + (gif.height & 1)];
    const config: VideoEncoderConfig = {
        codec: CODEC, width, height, framerate: SCALE / FRAME, avc: { format: 'avc' },
        bitrate: Math.min(12_000_000, Math.max(2_500_000, width * height * 10)),
    };
    if (!(await VideoEncoder.isConfigSupported(config)).supported) throw new Error('Encodage impossible');

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas indisponible');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);

    const chunks: Chunk[] = [];
    let avcC: Uint8Array<ArrayBuffer> | undefined;
    let failure: unknown;
    const encoder = new VideoEncoder({
        output: (chunk, metadata) => {
            const description = metadata?.decoderConfig?.description;
            if (description) avcC ??= new Uint8Array(ArrayBuffer.isView(description) ? description.buffer.slice(description.byteOffset, description.byteOffset + description.byteLength) as ArrayBuffer : (description as ArrayBuffer).slice(0));
            const data = new Uint8Array(chunk.byteLength);
            chunk.copyTo(data);
            chunks.push({ data, key: chunk.type === 'key', rank: Math.round(((chunk.timestamp / 1e6) * SCALE) / FRAME) });
        },
        error: error => { failure ??= error; },
    });
    const stamp = (rank: number) => Math.round(((rank * FRAME) / SCALE) * 1e6);
    let count = 0;
    let drawings = 0;
    try {
        encoder.configure(config);
        for (const { pixels, duration } of gif.frames()) {
            drawings++;
            context.putImageData(new ImageData(pixels, gif.width, gif.height), 0, 0);
            // Les durées d'un GIF sont arrondies : on retrouve le nombre d'images de cinéma.
            for (let left = Math.max(1, Math.round((duration * SCALE) / FRAME)); left > 0 && count < MAX_FRAMES; left--, count++) {
                const frame = new VideoFrame(canvas, { timestamp: stamp(count), duration: stamp(1) });
                encoder.encode(frame, { keyFrame: count % KEY_EVERY === 0 });
                frame.close();
            }
            while (encoder.encodeQueueSize > QUEUE && !failure) await new Promise(resolve => setTimeout(resolve, 2));
            signal.throwIfAborted();
            if (failure) throw failure;
        }
        await encoder.flush();
    } finally {
        if (encoder.state !== 'closed') encoder.close();
    }
    if (failure || !avcC || drawings < 2 || chunks.length !== count) throw new Error('GIF non converti');
    return writeMp4(chunks, avcC, width, height);
}
