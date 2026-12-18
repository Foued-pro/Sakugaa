/**
 * Calage de deux vidéos, passage par passage : les dessins n'ont pas toujours tous les plans
 * de l'animation, ni exactement le même rythme.
 */
export interface Piece {
    /** Passage de la première vidéo, en secondes. */
    from: number;
    to: number;
    /** Avance de la deuxième vidéo sur la première pendant ce passage, en secondes. */
    offset: number;
}

/** Trou trop court pour y arrêter une vidéo. */
const SMALL_GAP = 0.35;
const SAME_PACE = 0.15;

/** Passages bout à bout ; il ne reste un trou que là où la deuxième vidéo n'a rien à montrer. */
export function joinPieces(pieces: Piece[]): Piece[] {
    const result: Piece[] = [];
    for (const piece of pieces) {
        const previous = result.at(-1);
        if (previous) {
            const change = Math.abs(piece.offset - previous.offset);
            if (change < 0.01) { previous.to = piece.to; continue; }
            if (piece.from - previous.to <= SMALL_GAP || change <= SAME_PACE) previous.to = piece.from;
        }
        result.push({ ...piece });
    }
    return result;
}

/** Moment de la deuxième vidéo qui va avec ce moment de la première ; « held » : elle attend le passage suivant. */
export function placeFor(pieces: Piece[], time: number): { time: number; offset: number; held: boolean } {
    const index = Math.max(0, pieces.findLastIndex(piece => piece.from <= time));
    const { to, offset } = pieces[index]!;
    const held = time > to && index < pieces.length - 1;
    return { time: (held ? to : time) + offset, offset, held };
}

/** L'inverse : moment de la première vidéo qui va avec ce moment de la deuxième. */
export function reversePlace(pieces: Piece[], time: number): number {
    const piece = pieces.findLast(({ from, offset }) => from + offset <= time) ?? pieces[0]!;
    return Math.min(time - piece.offset, piece === pieces.at(-1) ? Infinity : piece.to);
}
