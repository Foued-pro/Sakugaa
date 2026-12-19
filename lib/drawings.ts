/** Calage image par image : pour chaque image de l'animation, le rang de son dessin, ou -1 s'il n'existe pas. */
import { momentIn, type Piece } from '@/lib/pieces';

/** Marge gardée avant et après l'image voulue, en part de sa durée. */
const MARGIN = 0.25;
const MAX_RATE = 4;

const middleOf = (starts: number[], index: number) => (starts[index]! + starts[index + 1]!) / 2;

/** Morceaux les plus longs possibles qui montrent chaque fois la bonne image, chacun à sa vitesse. « starts » : début de chaque image, puis fin de la dernière. */
export function piecesOf(drawings: number[], startsA: number[], startsB: number[]): Piece[] {
    const pieces: Piece[] = [];
    let index = 0;
    while (index < drawings.length) {
        if (drawings[index]! < 0) { index++; continue; }
        const anchor = middleOf(startsA, index);
        const start = middleOf(startsB, drawings[index]!);
        let [slowest, fastest] = [0, MAX_RATE];
        let last = index;
        for (let next = index + 1; next < drawings.length && drawings[next]! >= 0; next++) {
            const drawing = drawings[next]!;
            const margin = (startsB[drawing + 1]! - startsB[drawing]!) * MARGIN;
            const passed = middleOf(startsA, next) - anchor;
            const low = Math.max(slowest, (startsB[drawing]! + margin - start) / passed);
            const high = Math.min(fastest, (startsB[drawing + 1]! - margin - start) / passed);
            if (low > high) break;
            [slowest, fastest, last] = [low, high, next];
        }
        // Une image seule garde la vitesse de la vidéo, sans déborder sur le dessin d'après.
        const rate = Math.min(fastest, Math.max(slowest, 1));
        const from = startsA[index]!;
        pieces.push({ from, to: startsA[last + 1]!, offset: start - (anchor - from) * rate - from, ...(Math.abs(rate - 1) > 1e-3 && { rate }) });
        index = last + 1;
    }
    return pieces;
}

/** L'inverse : le dessin de chaque image, d'après le calage. */
export function drawingsIn(pieces: Piece[], startsA: number[], startsB: number[]): number[] {
    return startsA.slice(0, -1).map((_, index) => {
        const time = middleOf(startsA, index);
        const piece = pieces.findLast(({ from }) => from <= time);
        if (!piece || time >= piece.to) return -1;
        const other = momentIn(piece, time);
        return other < 0 || other >= startsB.at(-1)! ? -1 : startsB.findLastIndex(start => start <= other);
    });
}

/**
 * Montre ce dessin de la première à la dernière image données, ou aucun (-1). Les dessins voisins
 * sont raccourcis pour lui laisser la place : ils ne reviennent jamais en arrière.
 */
export function holdDrawing(drawings: number[], first: number, last: number, drawing: number): number[] {
    const result = drawings.map((own, index) => (index >= first && index <= last ? drawing : own));
    if (drawing < 0) return result;
    // Un autre plan peut aller chercher ses dessins plus tôt ou plus loin : on s'arrête avant lui.
    const follows = (index: number) => drawings[index]! >= 0 && drawings[index + 1]! >= 0 && drawings[index]! <= drawings[index + 1]!;
    for (let index = last + 1; index < drawings.length && follows(index - 1) && drawings[index]! < drawing; index++) result[index] = drawing;
    for (let index = first - 1; index >= 0 && follows(index) && drawings[index]! > drawing; index--) result[index] = drawing;
    return result;
}
