/** Lecture des GIF animés : chaque image complète, avec sa durée. */
export interface Gif {
    width: number;
    height: number;
    /** Images l'une après l'autre ; `pixels` est réutilisé d'une image à l'autre. */
    frames: () => Generator<{ pixels: Uint8ClampedArray<ArrayBuffer>; /** Durée, en secondes. */ duration: number }>;
}

/** Durée d'affichage des GIF qui n'en donnent pas, comme dans les navigateurs. */
const DEFAULT_DELAY = 10;

/** Décompression LZW des numéros de couleur. */
function unpack(data: Uint8Array, minimum: number, count: number): Uint8Array {
    const output = new Uint8Array(count);
    const prefix = new Uint16Array(4096);
    const suffix = new Uint8Array(4096);
    const stack = new Uint8Array(4097);
    const clear = 1 << minimum;
    for (let i = 0; i < clear; i++) suffix[i] = i;
    let [size, next, previous, first] = [minimum + 1, clear + 2, -1, 0];
    let [bits, held, written] = [0, 0, 0];
    for (const byte of data) {
        bits |= byte << held;
        held += 8;
        while (held >= size) {
            const code = bits & ((1 << size) - 1);
            bits >>>= size;
            held -= size;
            if (code === clear) { size = minimum + 1; next = clear + 2; previous = -1; continue; }
            if (code === clear + 1 || code > next || (code === next && previous < 0)) return output;
            let depth = 0;
            let at = code;
            if (code === next) { stack[depth++] = first; at = previous; }
            while (at > clear) { stack[depth++] = suffix[at]!; at = prefix[at]!; }
            first = suffix[at]!;
            stack[depth++] = first;
            while (depth && written < count) output[written++] = stack[--depth]!;
            if (previous >= 0 && next < 4096) {
                prefix[next] = previous;
                suffix[next++] = first;
                if (next === 1 << size && size < 12) size++;
            }
            previous = code;
            if (written >= count) return output;
        }
    }
    return output;
}

/** null si ce n'est pas un GIF. */
export function readGif(file: Uint8Array): Gif | null {
    if (String.fromCharCode(...file.subarray(0, 4)) !== 'GIF8') return null;
    const word = (at: number) => file[at]! | (file[at + 1]! << 8);
    const [width, height] = [word(6), word(8)];
    const colorsAt = (flags: number, at: number) => (flags & 0x80 ? file.subarray(at, at + 3 * (2 << (flags & 7))) : null);
    const common = colorsAt(file[10]!, 13);

    function* frames() {
        const pixels = new Uint8ClampedArray(width * height * 4).fill(255);
        let at = 13 + (common?.length ?? 0);
        let [delay, transparent, disposal] = [0, -1, 0];
        const skip = () => { while (file[at]) at += file[at]! + 1; at++; };
        while (at < file.length) {
            const kind = file[at++];
            if (kind === 0x21) {
                if (file[at++] === 0xf9) {
                    const flags = file[at + 1]!;
                    delay = word(at + 2);
                    transparent = flags & 1 ? file[at + 4]! : -1;
                    disposal = (flags >> 2) & 7;
                }
                skip();
                continue;
            }
            if (kind !== 0x2c) return;
            const [left, top, w, h, flags] = [word(at), word(at + 2), word(at + 4), word(at + 6), file[at + 8]!];
            at += 9;
            const colors = colorsAt(flags, at) ?? common;
            at += flags & 0x80 ? 3 * (2 << (flags & 7)) : 0;
            const minimum = file[at++]!;
            const parts: number[] = [];
            const start = at;
            skip();
            for (let i = start; file[i]; i += file[i]! + 1) parts.push(i);
            const data = new Uint8Array(parts.reduce((sum, i) => sum + file[i]!, 0));
            parts.reduce((offset, i) => { data.set(file.subarray(i + 1, i + 1 + file[i]!), offset); return offset + file[i]!; }, 0);
            if (!colors || !w || !h) return;

            const before = disposal === 3 ? pixels.slice() : null;
            const indexes = unpack(data, minimum, w * h);
            // Images entrelacées : les lignes arrivent dans le désordre.
            const rows = flags & 0x40
                ? [[0, 8], [4, 8], [2, 4], [1, 2]].flatMap(([from, step]) => Array.from({ length: Math.max(0, Math.ceil((h - from!) / step!)) }, (_, i) => from! + i * step!))
                : null;
            for (let line = 0; line < h; line++) {
                const y = top + (rows ? rows[line]! : line);
                if (y >= height) continue;
                for (let x = 0; x < w && left + x < width; x++) {
                    const index = indexes[line * w + x]!;
                    if (index === transparent) continue;
                    pixels.set(colors.subarray(index * 3, index * 3 + 3), (y * width + left + x) * 4);
                }
            }
            yield { pixels, duration: (delay > 1 ? delay : DEFAULT_DELAY) / 100 };
            if (before) pixels.set(before);
            else if (disposal === 2) {
                for (let y = top; y < Math.min(height, top + h); y++) pixels.fill(255, (y * width + left) * 4, (y * width + Math.min(width, left + w)) * 4);
            }
            [delay, transparent, disposal] = [0, -1, 0];
        }
    }
    return { width, height, frames };
}
