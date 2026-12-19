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
    /** Vitesse de la deuxième pendant ce passage, 1 si absente : un dessin peut durer plus ou moins longtemps que sa pose. */
    rate?: number;
    /** Première et dernière image nettes de la deuxième vidéo, si le bord tombe sur une image parasite. */
    earliest?: number;
    latest?: number;
}

/** Trou trop court pour y arrêter une vidéo. */
const SMALL_GAP = 0.35;
const SAME_PACE = 0.15;
/** La fin d'un passage est le début de l'image d'après : en attendant, on reste sur la dernière à lui. */
const HALF_FRAME = 1001 / 48000;

/** Moment de la deuxième vidéo pour un moment de ce passage. */
export const momentIn = ({ from, offset, rate = 1 }: Piece, time: number): number => from + offset + (time - from) * rate;
const endOf = (piece: Piece): number => momentIn(piece, piece.to);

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
        return before && after && after.from - before.to <= SMALL_GAP && Math.abs(momentIn(after, after.from) - endOf(before)) <= SMALL_GAP;
    };
    let [first, last] = [at, at];
    while (follows(first)) first--;
    while (follows(last + 1)) last++;
    return [first, last];
}

/** Part de vitesse ajoutée ou retirée par seconde d'écart. */
const CORRECTION = 8;
const MAX_CORRECTION = 0.8;
/** Au-dessous, les navigateurs refusent : la vidéo attend. */
const MIN_RATE = 0.07;
/** On vise un peu plus loin : le navigateur change de vitesse avec un léger retard, et la suite est connue. */
const AHEAD = 0.06;
const MAX_PACE = 2.5;
/** Vitesse de la deuxième vidéo pour tomber juste un peu plus tard, quand la première sera à « time » + AHEAD. */
export function paceTo(pieces: Piece[], time: number, other: number, rate: number): number {
    const ahead = AHEAD * rate;
    const now = placeFor(pieces, time);
    const then = placeFor(pieces, time + ahead);
    // Changement de plan tout proche : on ne le rejoint pas en accélérant.
    const aim = Math.abs(then.time - now.time - ahead) > RESEEK ? now.time + now.rate * ahead : then.time;
    const value = rate * Math.round(Math.min(MAX_PACE, (aim - other) / ahead) * 20) / 20;
    return value < MIN_RATE ? 0 : value;
}

/** Retard de l'image affichée sur l'heure annoncée par la vidéo : il n'est pas le même d'une vidéo à l'autre. */
export function watchDelay(video: HTMLVideoElement): { value: number; stop: () => void } {
    const delay = { value: 0, stop: () => undefined as void };
    if (!('requestVideoFrameCallback' in video)) return delay;
    let request = 0;
    const onFrame: VideoFrameRequestCallback = (_, { mediaTime }) => {
        const late = video.currentTime - mediaTime;
        if (!video.paused && Math.abs(late) < 0.1) delay.value += (late - delay.value) * 0.1;
        request = video.requestVideoFrameCallback(onFrame);
    };
    request = video.requestVideoFrameCallback(onFrame);
    delay.stop = () => video.cancelVideoFrameCallback(request);
    return delay;
}

/** Sans calage trouvé, les deux vont à la même vitesse : il n'y a qu'un retard ou une avance à rattraper. */
export function followRate(rate: number, drift: number): number {
    const wanted = 1 - Math.max(-MAX_CORRECTION, Math.min(MAX_CORRECTION, drift * CORRECTION));
    const value = rate * Math.round(wanted * 20) / 20;
    return value < MIN_RATE ? 0 : value;
}
/** Changement de décalage trop grand pour être rattrapé en douceur. */
export const RESEEK = 0.1;

export interface Place {
    time: number;
    /** Vitesse à donner à la deuxième vidéo. */
    rate: number;
    /** Durée du moment sans équivalent, en secondes. */
    gap: number;
    offset: number;
    /** Rien ne correspond dans la deuxième vidéo : elle attend le passage suivant. */
    held: boolean;
}

/** Moment de la deuxième vidéo qui va avec ce moment de la première. */
export function placeFor(pieces: Piece[], time: number): Place {
    const index = Math.max(0, pieces.findLastIndex(piece => piece.from <= time));
    const piece = pieces[index]!;
    const { from, to, rate = 1, earliest = -Infinity, latest = Infinity } = piece;
    const next = pieces[index + 1];
    const held = time >= to;
    const other = Math.min(latest, Math.max(earliest, momentIn(piece, held ? Math.max(from, to - HALF_FRAME) : time)));
    return {
        time: other, offset: other - time, rate: held ? 0 : rate, held, gap: held ? (next?.from ?? Infinity) - to : 0,
    };
}

/** Y a-t-il des images qui n'existent que dans la première vidéo ? */
export const hasExtra = (pieces: Piece[]): boolean => pieces.some((piece, index) => (pieces[index + 1]?.from ?? piece.to) - piece.to > HALF_FRAME);
