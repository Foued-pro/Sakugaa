/**
 * Début et fin de chaque passage, à l'image près : on cherche tout près le changement de plan
 * commun aux deux vidéos. Les numéros d'image commencent à zéro.
 */

export const FRAME = 1001 / 24000;

/** Images « first » à « last » de « a » ; « shift » les mène à celles de « b ». */
export interface Passage {
    first: number;
    last: number;
    shift: number;
    /** Le bord tombe sur une image de « b » à part, souvent filmée pile entre deux plans. */
    strayStart?: boolean;
    strayEnd?: boolean;
    /** Cadrage des dessins qui a servi à trouver ce passage. */
    zoom?: number;
}

/** Une des deux vidéos, vue image par image. */
export interface Frames {
    count: number;
    /** Changement des contours depuis l'image d'avant, de 0 à 1 environ. */
    change: (index: number) => number;
}

/** On recule plus qu'on ne coupe : la recherche rate plus souvent un bout de plan qu'elle n'en ajoute. */
const OUTWARD = 48;
const INWARD = 14;
/** Écart toléré entre les deux changements de plan. */
const SLACK = 2;
const WINDOW = 6;
const MIN_CHANGE = 0.12;
const SURE_CHANGE = 0.5;
const RATIO = 3;
const DISTANCE_COST = 0.008;
/** Un plan commun à l'intérieur du passage n'est pas une raison de le couper. */
const INWARD_COST = 0.04;
const SLIP_COST = 0.08;
const MIN_SCORE = 0.15;
const UNSURE = 0.4;
/** Au-dessous, ce peut être un simple changement de pose. */
const CLEAR = 0.7;
/** Un dessin très clair change peu les contours. */
const MIN_FAINT = 0.3;
const MIN_NEXT = 8;
const MAX_NEXT = 150;

/** Force d'un changement de plan, de 0 à 1 ; 0 si l'image change comme ses voisines. */
function cutStrength({ count, change }: Frames, index: number): number {
    if (index <= 0 || index >= count) return index === 0 || index === count ? 1 : 0;
    const value = change(index);
    if (value < MIN_CHANGE) return 0;
    const around: number[] = [];
    for (let i = index - WINDOW; i <= index + WINDOW; i++) if (Math.abs(i - index) > 1 && i > 0 && i < count) around.push(change(i));
    around.sort((x, y) => x - y);
    const usual = around[around.length >> 1] ?? 0;
    if (value >= RATIO * usual) return Math.min(1, value / SURE_CHANGE);
    // Dans une scène très agitée, on ne peut pas en être certain.
    return value >= SURE_CHANGE ? UNSURE : 0;
}

type Direction = 1 | -1;
interface Cut { cut: number; slip: number }

/**
 * Changement de plan commun le plus net autour de « edge » ; « outward » vaut -1 pour un début, 1 pour
 * une fin. On ne dépasse pas un changement de plan net qui n'existe que dans une des deux vidéos.
 */
function commonCut(a: Frames, b: Frames, edge: number, shift: number, outward: Direction, inward: number, reach: number): Cut | null {
    let best: (Cut & { score: number }) | null = null;
    let limit = reach;
    for (let move = -inward; move <= limit; move++) {
        const cut = edge + outward * move;
        const strengthA = cutStrength(a, cut);
        if (move > 0 && limit === reach && Math.max(strengthA, cutStrength(b, cut + shift)) >= CLEAR) limit = Math.min(reach, move + SLACK);
        if (!strengthA) continue;
        for (let slip = -SLACK; slip <= SLACK; slip++) {
            const strengthB = cutStrength(b, cut + shift + slip);
            if (!strengthB) continue;
            const score = strengthA * strengthB - (move < 0 ? INWARD_COST : DISTANCE_COST) * Math.abs(move) - SLIP_COST * Math.abs(slip);
            if (score > MIN_SCORE && score > (best?.score ?? 0)) best = { cut, slip, score };
        }
    }
    return best;
}

/** Avance jusqu'au premier changement de plan d'une des deux vidéos. */
function spread(a: Frames, b: Frames, edge: number, shift: number, outward: Direction, reach: number): number {
    for (let move = 0; move <= reach; move++) {
        const at = edge + outward * move;
        if (Math.max(cutStrength(a, at), cutStrength(b, at + shift)) >= CLEAR) return at;
    }
    return edge + outward * reach;
}

/** Le plan voisin a la même longueur dans les deux vidéos et se ressemble : c'est encore le même passage. */
function nextShot(a: Frames, b: Frames, edge: number, shift: number, outward: Direction, reach: number, alike: Alike): number | null {
    for (let move = MIN_NEXT; move <= Math.min(reach, MAX_NEXT); move++) {
        const cut = edge + outward * move;
        const inA = cutStrength(a, cut);
        const inB = Math.max(...[-1, 0, 1].map(slip => cutStrength(b, cut + shift + slip)));
        if (inA >= UNSURE && inB >= MIN_FAINT && alike(Math.min(edge, cut), Math.max(edge, cut) - 1, shift)) return cut;
        // Un changement net des dessins, sans équivalent dans l'animation : ce n'est plus le même passage.
        if (inB >= CLEAR && ![-1, 0, 1].some(slip => cutStrength(a, cut + slip) >= UNSURE)) return null;
    }
    return null;
}

/** Image différente de ses deux voisines. */
const isStray = (frames: Frames, index: number) => index > 0 && index < frames.count - 1 && cutStrength(frames, index) > 0 && cutStrength(frames, index + 1) > 0;

/** Les images « first » à « last » de « a » ressemblent-elles à celles de « b » à ce décalage ? */
export type Alike = (first: number, last: number, shift: number) => boolean;

export function exactEdges(passages: Passage[], a: Frames, b: Frames, alike: Alike): Passage[] {
    // Les fins sont ici la première image d'après.
    const result = passages.map(({ first, last, shift, zoom = 0 }) => ({ first, end: last + 1, shift, zoom }));
    result.forEach((passage, index) => {
        /** Images libres avant (ou après) ce passage, dans les deux vidéos. */
        const room = (outward: Direction, edge: number) => {
            const ends = outward < 0 ? [edge, edge + passage.shift] : [a.count - edge, b.count - edge - passage.shift];
            const other = result[index + outward];
            if (other) {
                const limit = outward < 0 ? other.end : other.first;
                ends.push(outward * (limit - edge));
                const gapB = outward * (limit + other.shift - edge - passage.shift);
                if (gapB >= -INWARD) ends.push(gapB);
            }
            return Math.max(0, Math.min(...ends));
        };
        const find = (edge: number, outward: Direction) => {
            const free = room(outward, edge);
            const common = commonCut(a, b, edge, passage.shift, outward, INWARD, Math.min(OUTWARD, free + SLACK));
            return { common, at: common?.cut ?? spread(a, b, edge, passage.shift, outward, Math.min(OUTWARD, free)) };
        };
        const start = find(passage.first, -1);
        const end = find(passage.end, 1);
        if (end.at - start.at < 2 * SLACK) return;
        passage.first = start.at;
        passage.end = end.at;
        // Les changements de plan donnent le décalage exact, sauf s'ils se contredisent.
        const slips = [start.common, end.common].filter(cut => cut !== null).map(cut => cut.slip);
        if (slips.length && slips.every(slip => slip === slips[0])) passage.shift += slips[0]!;
        for (let cut = nextShot(a, b, passage.first, passage.shift, -1, room(-1, passage.first), alike); cut !== null; cut = nextShot(a, b, passage.first, passage.shift, -1, room(-1, passage.first), alike)) passage.first = cut;
        for (let cut = nextShot(a, b, passage.end, passage.shift, 1, room(1, passage.end), alike); cut !== null; cut = nextShot(a, b, passage.end, passage.shift, 1, room(1, passage.end), alike)) passage.end = cut;
    });
    result.forEach((passage, index) => {
        const before = result[index - 1];
        if (before && before.end > passage.first) before.end = passage.first;
    });
    return result.filter(({ first, end }) => end > first).map(({ first, end, shift, zoom }) => ({
        first, last: end - 1, shift, zoom, strayStart: isStray(b, first + shift), strayEnd: isStray(b, end - 1 + shift),
    }));
}
