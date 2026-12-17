export interface SplitMp4 {
    /** Position de la case vidéo (mdat) et taille de son en-tête. */
    start: number;
    headerSize: number;
    /** Position de la suite du fichier, où se trouve l'index (moov). */
    end: number;
}

/**
 * Cherche, dans le début d'un MP4, une case vidéo placée avant l'index.
 * Renvoie null si l'index est déjà au début, ou si le fichier est illisible.
 */
export function findTrailingIndex(head: Uint8Array): SplitMp4 | null {
    const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
    let offset = 0;
    while (offset + 16 <= head.byteLength) {
        const type = String.fromCharCode(...head.subarray(offset + 4, offset + 8));
        const isLong = view.getUint32(offset) === 1;
        const size = isLong ? Number(view.getBigUint64(offset + 8)) : view.getUint32(offset);
        if (type === 'moov' || size < 8) return null;
        if (type === 'mdat') return { start: offset, headerSize: isLong ? 16 : 8, end: offset + size };
        offset += size;
    }
    return null;
}

/**
 * Recolle le début d'un MP4 et son index en une mini-vidéo lisible. Les images
 * gardent leur position d'origine : seule la taille de la case vidéo change.
 */
export function joinHeadAndIndex(head: Uint8Array, index: Uint8Array, { start, headerSize }: SplitMp4): Uint8Array<ArrayBuffer> {
    const file = new Uint8Array(head.byteLength + index.byteLength);
    file.set(head);
    file.set(index, head.byteLength);
    const view = new DataView(file.buffer);
    const size = head.byteLength - start;
    if (headerSize === 16) view.setBigUint64(start + 8, BigInt(size));
    else view.setUint32(start, size);
    return file;
}
