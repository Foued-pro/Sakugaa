/** Calage image par image : pour chaque image de l'animation, le rang de son dessin, ou -1 s'il n'existe pas. */
import type { Piece } from '@/lib/pieces';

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
