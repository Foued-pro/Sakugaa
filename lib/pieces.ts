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
    /** Première et dernière image nettes de la deuxième vidéo, si le bord tombe sur une image parasite. */
    earliest?: number;
    latest?: number;
}

/** Trou trop court pour y arrêter une vidéo. */
const SMALL_GAP = 0.35;
const SAME_PACE = 0.15;
/** La fin d'un passage est le début de l'image d'après : en attendant, on reste sur la dernière à lui. */
const HALF_FRAME = 1001 / 48000;

/** Passages bout à bout ; il ne reste un trou que là où la deuxième vidéo n'a rien à montrer. */
export function joinPieces(pieces: Piece[]): Piece[] {
    const result: Piece[] = [];
    for (const piece of pieces) {
        const previous = result.at(-1);
        if (previous) {
            const change = Math.abs(piece.offset - previous.offset);
            if (change < 0.01) {
                previous.to = piece.to;
                delete previous.latest;
                if (piece.latest !== undefined) previous.latest = piece.latest;
                continue;
            }
            if (piece.from - previous.to <= SMALL_GAP || change <= SAME_PACE) previous.to = piece.from;
        }
        result.push({ ...piece });
    }
    // Quelques images de plus au départ : on commence au tout début commun.
    const start = result[0] && Math.max(0, -result[0].offset);
    if (start !== undefined && Math.abs(result[0]!.from - start) <= SMALL_GAP) result[0]!.from = start;
    return result;
}

/** Premier et dernier passage qui se suivent avec presque le même décalage : pour l'œil, c'est un seul passage. */
export function runOf(pieces: Piece[], at: number): [number, number] {
    const follows = (index: number) => {
        const [before, after] = [pieces[index - 1], pieces[index]];
        return before && after && after.from - before.to < 0.01 && Math.abs(after.offset - before.offset) <= SMALL_GAP;
    };
    let [first, last] = [at, at];
    while (follows(first)) first--;
    while (follows(last + 1)) last++;
    return [first, last];
}

/** Part de vitesse ajoutée ou retirée par seconde d'écart. */
const CORRECTION = 6;
const MAX_CORRECTION = 0.5;
/** Vitesse de la deuxième vidéo : les dessins attendent ou sautent parfois une image, rattrapée d'autant plus vite qu'ils sont loin. */
export const catchUp = (rate: number, drift: number): number =>
    rate * (1 - Math.max(-MAX_CORRECTION, Math.min(MAX_CORRECTION, Math.round(drift * CORRECTION * 20) / 20)));
/** Changement de décalage trop grand pour être rattrapé en douceur. */
export const RESEEK = 0.1;

export interface Place {
    time: number;
    offset: number;
    /** La deuxième vidéo attend le passage suivant. */
    held: boolean;
    /** Elle reprend juste où elle s'est arrêtée : ce passage n'existe que dans la première. */
    extra: boolean;
}

/** Moment de la deuxième vidéo qui va avec ce moment de la première. */
export function placeFor(pieces: Piece[], time: number): Place {
    const index = Math.max(0, pieces.findLastIndex(piece => piece.from <= time));
    const { to, offset, earliest = -Infinity, latest = Infinity } = pieces[index]!;
    const next = pieces[index + 1];
    const held = time > to && next !== undefined;
    return { time: Math.min(latest, Math.max(earliest, (held ? to - HALF_FRAME : time) + offset)), offset, held, extra: held && Math.abs(next.from + next.offset - to - offset) <= SMALL_GAP };
}

/** Y a-t-il des passages qui n'existent que dans la première vidéo ? */
export const hasExtra = (pieces: Piece[]): boolean => pieces.some((piece, index) => {
    const next = pieces[index + 1];
    return next !== undefined && placeFor(pieces, (piece.to + next.from) / 2).extra;
});
