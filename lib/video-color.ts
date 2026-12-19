/** Couleurs d'une vidéo H.264 : notre extraction doit les lire comme le lecteur du navigateur, sinon la teinte change à chaque pause. */

const PRIMARIES: Record<number, VideoColorPrimaries> = { 1: 'bt709', 5: 'bt470bg', 6: 'smpte170m' };
const TRANSFERS: Record<number, VideoTransferCharacteristics> = { 1: 'bt709', 6: 'smpte170m', 13: 'iec61966-2-1' };
const MATRICES: Record<number, VideoMatrixCoefficients> = { 1: 'bt709', 5: 'bt470bg', 6: 'smpte170m' };
/** Valeur qui veut dire « non précisé ». */
const UNKNOWN = 2;
/** À partir de cette hauteur, les navigateurs supposent les couleurs de la haute définition. */
const HD_HEIGHT = 720;
/** Profils dont les réglages disent aussi le format des couleurs. */
const HIGH_PROFILES = [100, 110, 122, 244, 44, 83, 86, 118, 128, 138, 139, 134, 135];

export interface ColorCodes { primaries: number; transfer: number; matrix: number; full: boolean }

/** Ce que disent les images elles-mêmes, d'après leurs réglages (« avcC ») ; null si elles ne précisent rien. */
function codesIn(avcC: Uint8Array): ColorCodes | null {
    if (!((avcC[5] ?? 0) & 31)) return null;
    const raw = avcC.subarray(9, 8 + (avcC[6]! << 8 | avcC[7]!));
    // Un octet de bourrage est glissé après deux zéros.
    const bytes = raw.filter((value, i) => !(value === 3 && i >= 2 && !raw[i - 1] && !raw[i - 2]));
    let at = 0;
    const bits = (count: number) => {
        let value = 0;
        for (; count > 0; count--, at++) {
            if (at >= bytes.length * 8) throw new RangeError('Réglages incomplets');
            value = value * 2 + (bytes[at >> 3]! >> (7 - (at & 7)) & 1);
        }
        return value;
    };
    const unsigned = () => {
        let zeros = 0;
        while (!bits(1)) zeros++;
        return 2 ** zeros - 1 + bits(zeros);
    };
    const signed = () => {
        const value = unsigned();
        return value % 2 ? (value + 1) / 2 : -value / 2;
    };
    const skipList = (size: number) => {
        for (let i = 0, last = 8, next = 8; i < size; i++) {
            if (next) next = (last + signed() + 256) % 256;
            last = next || last;
        }
    };

    const profile = bits(8);
    bits(16);
    unsigned();
    if (HIGH_PROFILES.includes(profile)) {
        const chroma = unsigned();
        if (chroma === 3) bits(1);
        unsigned();
        unsigned();
        bits(1);
        if (bits(1)) for (let i = 0; i < (chroma === 3 ? 12 : 8); i++) if (bits(1)) skipList(i < 6 ? 16 : 64);
    }
    unsigned();
    const order = unsigned();
    if (order === 0) {
        unsigned();
    } else if (order === 1) {
        bits(1);
        signed();
        signed();
        for (let count = unsigned(); count > 0; count--) signed();
    }
    unsigned();
    bits(1);
    unsigned();
    unsigned();
    if (!bits(1)) bits(1);
    bits(1);
    if (bits(1)) for (let i = 0; i < 4; i++) unsigned();
    if (!bits(1)) return null;
    // Format des pixels, puis zone visible.
    if (bits(1) && bits(8) === 255) bits(32);
    if (bits(1)) bits(1);
    if (!bits(1)) return null;
    bits(3);
    const full = bits(1) === 1;
    if (!bits(1)) return { primaries: UNKNOWN, transfer: UNKNOWN, matrix: UNKNOWN, full };
    return { primaries: bits(8), transfer: bits(8), matrix: bits(8), full };
}

/** `stored` : ce que dit le fichier autour des images, utile quand elles-mêmes ne précisent rien. */
export function colorSpaceOf(avcC: Uint8Array, stored: ColorCodes | null, height: number): VideoColorSpaceInit | undefined {
    let own: ColorCodes | null = null;
    try { own = codesIn(avcC); } catch { /* Réglages illisibles : on fait comme s'ils ne disaient rien. */ }
    const pick = (name: 'primaries' | 'transfer' | 'matrix') => [own?.[name], stored?.[name]].find(code => code && code !== UNKNOWN);
    const usual = height < HD_HEIGHT ? 6 : 1;
    const matrix = MATRICES[pick('matrix') ?? usual];
    const primaries = PRIMARIES[pick('primaries') ?? usual];
    const transfer = TRANSFERS[pick('transfer') ?? usual];
    // Couleurs rares : le décodeur s'en sort mieux seul.
    return matrix && primaries && transfer ? { matrix, primaries, transfer, fullRange: own?.full || stored?.full || false } : undefined;
}
