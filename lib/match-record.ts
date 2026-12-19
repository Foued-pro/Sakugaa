/** Calages gardés sur le serveur : leur forme, leur contrôle, et quand deux résultats disent la même chose. */
import type { Framing } from './framing';
import { momentIn, type Piece } from './pieces';

/** À augmenter quand la recherche change : les anciens résultats sont refaits, sauf ceux vérifiés à la main. */
export const MATCH_VERSION = 8;

interface StillRecord { time: number | null; sure: boolean; framing: Framing | null; ratio: number; sheet: number }
/** Deux vidéos (« pieces », null sans calage sûr), ou une vidéo et un dessin fixe (« still »). */
export type MatchRecord = { pieces: Piece[] | null; /** Images par seconde des deux vidéos. */ fps?: Rates | undefined } | { still: StillRecord };
export type Rates = [number, number];

const FRAME = 1001 / 24000;
const MAX_SECONDS = 36_000;
const MAX_PIECES = 3000;
const MAX_RATE = 8;
const MAX_FPS = 240;
/** Écart accepté entre deux navigateurs, et part des moments où il doit être respecté. */
const SAME_OFFSET = 1.2 * FRAME;
const SAME_SHARE = 0.95;
/** Un moment sur lequel les comparer, toutes les trois images. */
const SAMPLE = 3 * FRAME;
const MAX_COMPARED = 3600;

const VIDEO = /\/([a-f0-9]{32})\.mp4$/i;
const IMAGE = /\/([a-f0-9]{32})\.(?:jpe?g|png)$/i;
export const PAIR = /^[a-f0-9]{32}-[a-f0-9]{32}$/;
/** Nom d'une paire, d'après ses fichiers ; vide pour un GIF, que chaque navigateur doit de toute façon convertir. */
export function pairKey(video: string, other: string): string {
    const [a, b] = [video.match(VIDEO)?.[1], (other.match(VIDEO) ?? other.match(IMAGE))?.[1]];
    return a && b ? `${a}-${b}`.toLowerCase() : '';
}

const within = (value: unknown, min: number, max: number): value is number => typeof value === 'number' && value >= min && value <= max;
const tidy = (value: number) => Math.round(value * 1e6) / 1e6;
const object = (value: unknown) => (typeof value === 'object' && value !== null ? value as Record<string, unknown> : null);

function parsePiece(value: unknown): Piece | null {
    const { from, to, offset, rate, earliest, latest } = object(value) ?? {};
    if (!within(from, 0, MAX_SECONDS) || !within(to, from, MAX_SECONDS) || !within(offset, -MAX_SECONDS, MAX_SECONDS)) return null;
    return {
        from: tidy(from), to: tidy(to), offset: tidy(offset),
        ...(within(rate, 0, MAX_RATE) && rate !== 1 && { rate: tidy(rate) }),
        ...(within(earliest, 0, MAX_SECONDS) && { earliest: tidy(earliest) }),
        ...(within(latest, 0, MAX_SECONDS) && { latest: tidy(latest) }),
    };
}

function parseStill(value: unknown): StillRecord | null {
    const { time, sure, framing, ratio, sheet } = object(value) ?? {};
    if ((time !== null && !within(time, 0, MAX_SECONDS)) || !within(ratio, 0.1, 10) || !within(sheet, 0.1, 10)) return null;
    const { kind, zoom, dx, dy } = object(framing) ?? {};
    const valid = (kind === 'crop' || kind === 'whole') && within(zoom, 0.2, 2) && within(dx, -1, 1) && within(dy, -1, 1);
    return {
        time: time === null ? null : tidy(time),
        sure: sure === true,
        framing: valid ? { kind, zoom: tidy(zoom), dx: tidy(dx), dy: tidy(dy) } : null,
        ratio: tidy(ratio),
        sheet: tidy(sheet),
    };
}

/** Image signalée par un visiteur : le dessin montré n'est pas le bon. Numéros comptés à partir de 1, comme à l'écran. */
export interface WrongFrame { /** Moment de l'animation, en secondes. */ time: number; frame: number; drawing: number }
const MAX_FRAMES = MAX_SECONDS * MAX_FPS;
export function parseWrongFrame(value: unknown): WrongFrame | null {
    const { time, frame, drawing } = object(value) ?? {};
    return within(time, 0, MAX_SECONDS) && within(frame, 1, MAX_FRAMES) && within(drawing, 1, MAX_FRAMES) ? { time: tidy(time), frame: Math.round(frame), drawing: Math.round(drawing) } : null;
}

/** Résultat reçu, contrôlé champ par champ ; undefined s'il n'est pas valable. */
export function parseRecord(value: unknown): MatchRecord | undefined {
    const body = object(value);
    if (!body) return undefined;
    if ('still' in body) {
        const still = parseStill(body.still);
        return still ? { still } : undefined;
    }
    const fps = Array.isArray(body.fps) && body.fps.length === 2 && body.fps.every(value => within(value, 1, MAX_FPS)) ? { fps: body.fps.map(tidy) as Rates } : {};
    if (body.pieces === null) return { pieces: null, ...fps };
    if (!Array.isArray(body.pieces) || !body.pieces.length || body.pieces.length > MAX_PIECES) return undefined;
    const pieces: Piece[] = [];
    for (const item of body.pieces) {
        const piece = parsePiece(item);
        const last = pieces.at(-1);
        if (!piece || (last && piece.from < last.from)) return undefined;
        pieces.push(piece);
    }
    return { pieces, ...fps };
}

/** Un passage peut aller « jusqu'à l'infini », ce que le JSON ne sait pas écrire. */
export const recordOf = (pieces: Piece[] | null, fps?: Rates): MatchRecord => ({ ...(fps && { fps }), pieces: pieces && pieces.map(piece => ({ ...piece, to: Math.min(piece.to, MAX_SECONDS) })) });

const close = (a: number, b: number, gap: number) => Math.abs(a - b) <= gap;

const momentAt = (pieces: Piece[], time: number) => {
    const piece = pieces.findLast(item => item.from <= time && time <= item.to);
    return piece && momentIn(piece, time);
};

export function sameRecord(a: MatchRecord, b: MatchRecord): boolean {
    if ('still' in a || 'still' in b) {
        if (!('still' in a && 'still' in b)) return false;
        const [x, y] = [a.still.time, b.still.time];
        return x === null || y === null ? x === y : close(x, y, SAME_OFFSET);
    }
    if (!a.pieces || !b.pieces) return a.pieces === b.pieces;
    const [first, second] = [a.pieces, b.pieces];
    const end = Math.min(MAX_COMPARED, Math.max(first.at(-1)!.to, second.at(-1)!.to));
    let [seen, same] = [0, 0];
    for (let time = 0; time <= end; time += SAMPLE) {
        const [x, y] = [momentAt(first, time), momentAt(second, time)];
        if (x === undefined && y === undefined) continue;
        seen++;
        if (x !== undefined && y !== undefined && close(x, y, SAME_OFFSET)) same++;
    }
    return seen > 0 && same >= seen * SAME_SHARE;
}
