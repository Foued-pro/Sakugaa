/** Passe des passages trouvés par la recherche aux dessins exacts, image par image. */
import { FRAME, type Passage } from '@/lib/exact-edges';
import type { Framing, Gray } from '@/lib/framing';
import type { Piece } from '@/lib/pieces';
import { cutsOf, followPoses, motionOf, REACH, resemblance, slidesOf, wholeFraming, type DescribeJob, type ScoreJob } from '@/lib/poses';

/** Toutes les images d'une vidéo, à sa vraie cadence. */
export interface Film {
    images: Gray[];
    /** Début de chaque image, en secondes, puis fin de la dernière. */
    starts: number[];
}

interface Run {
    describe: (job: DescribeJob) => Promise<Float32Array[]>;
    score: (job: ScoreJob) => Promise<Float32Array>;
}

/** Images confiées à chaque cœur. */
const CHUNK = 40;
/** Une image sur deux suffit pour suivre le glissement du cadrage. */
const SLIDE_STEP = 2;
/** Deux passages presque au même rythme, séparés par moins que ça, n'en font qu'un : la première recherche a raté ce qui est entre les deux. */
const JOIN_GAP = 2;
const JOIN_SHIFT = 8;
/** Écart rattrapé au tout début. */
const START_GAP = 0.35;

/** Image affichée à ce moment. */
function imageAt({ starts }: Film, time: number): number {
    let [low, high] = [0, starts.length - 2];
    while (low < high) {
        const middle = (low + high + 1) >> 1;
        if (starts[middle]! <= time) low = middle; else high = middle - 1;
    }
    return low;
}
const middleOf = ({ starts }: Film, index: number) => (starts[index]! + starts[index + 1]!) / 2;

/** Images qui se suivent dans le même plan, et leur place probable dans l'autre vidéo. */
interface Stretch { first: number; middle: number[]; /** Limites dans l'autre vidéo. */ min: number; max: number; zoom: number }

function stretchesOf(passages: Passage[], a: Film, b: Film): Stretch[] {
    const [endA, endB] = [a.images.length - 1, b.images.length - 1];
    const joined: Passage[][] = [];
    for (const passage of passages) {
        const before = joined.at(-1)?.at(-1);
        const close = before && (passage.first - before.last - 1) * FRAME <= JOIN_GAP && Math.abs(passage.shift - before.shift) <= JOIN_SHIFT && (passage.zoom ?? 0) === (before.zoom ?? 0);
        if (close) joined.at(-1)!.push(passage); else joined.push([passage]);
    }
    return joined.flatMap((group, at) => {
        const [head, tail] = [group[0]!, group.at(-1)!];
        const [before, after] = [joined[at - 1]?.at(-1), joined[at + 1]?.[0]];
        let start = head.first * FRAME;
        // Quelques images de plus au départ : on commence au tout début commun.
        const common = Math.max(0, -head.shift * FRAME);
        if (at === 0 && start - common <= START_GAP) start = common;
        const end = (tail.last + 1) * FRAME;
        const first = a.starts.findIndex((_, index) => index <= endA && middleOf(a, index) >= start);
        if (first < 0) return [];
        const middle: number[] = [];
        for (let index = first; index <= endA && middleOf(a, index) < end; index++) {
            const time = middleOf(a, index);
            const at = Math.max(0, group.findLastIndex(passage => passage.first * FRAME <= time));
            const [own, next] = [group[at]!, group[at + 1]];
            // Entre deux passages, on glisse de l'un à l'autre.
            const part = next ? Math.max(0, time / FRAME - own.last - 1) / Math.max(1, next.first - own.last - 1) : 0;
            middle.push(imageAt(b, time + (own.shift + (next ? (next.shift - own.shift) * Math.min(1, part) : 0)) * FRAME));
        }
        if (!middle.length) return [];
        // Les bords trouvés dans l'autre vidéo, et jamais le plan du passage voisin.
        const low = imageAt(b, (head.first + head.shift + (head.strayStart ? 1.5 : 0.5)) * FRAME);
        const high = imageAt(b, (tail.last + tail.shift + (tail.strayEnd ? -0.5 : 0.5)) * FRAME);
        const reachLow = before && before.last + before.shift < head.first + head.shift ? imageAt(b, (before.last + before.shift + 1.5) * FRAME) : 0;
        const reachHigh = after && after.first + after.shift > tail.last + tail.shift ? imageAt(b, (after.first + after.shift - 0.5) * FRAME) : endB;
        return [{
            first, middle, zoom: head.zoom ?? 0,
            min: head.strayStart ? low : Math.min(low, Math.max(reachLow, low - REACH)),
            max: tail.strayEnd ? high : Math.max(high, Math.min(reachHigh, high + REACH)),
        }];
    });
}

const chunks = <T>(list: T[], size: number): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, index) => list.slice(index * size, (index + 1) * size));

/** Deux poses qui se ressemblent moins que ça sont deux dessins différents. */
const SAME_POSE = 0.55;
const SAME_DRAWING = 0.95;
/** Avance nette de la pose qui garde le dessin. */
const CLEARLY = 0.1;
/** Part de la note habituelle du passage sous laquelle rien ne correspond. */
const POOR = 0.45;
const NEIGHBOURS = 6;
/** Une ou deux images floues au milieu d'une suite sûre en font partie. */
const SHORT = 3;
/** Image tenue : presque identique à la précédente. */
const HELD = 0.97;

/** Dessin de chaque image de « a » ; -1 quand il n'existe pas. */
async function drawingsOf({ first, middle, min, max, zoom }: Stretch, a: Film, b: Film, framings: Framing[], ratio: number, run: Run): Promise<number[]> {
    const [lowest, highest] = [Math.max(0, Math.min(min, ...middle) - REACH), Math.min(b.images.length - 1, Math.max(max, ...middle) + REACH)];
    const describe = async (images: Gray[], framing: Framing, drawn: boolean) =>
        (await Promise.all(chunks(images, CHUNK).map(part => run.describe({ kind: 'describe', images: part, framing, ratio, drawn })))).flat();
    const [wholeA, wholeB] = await Promise.all([
        describe(a.images.slice(first, first + middle.length), wholeFraming, false),
        describe(b.images.slice(lowest, highest + 1), framings[zoom]!, true),
    ]);
    const cutsA = cutsOf(wholeA);
    const [movingA, movingB] = [motionOf(wholeA, cutsA), motionOf(wholeB, cutsOf(wholeB))];
    const places = middle.map(index => index - lowest);

    const score = async (picks: number[], slides?: number[]) => {
        const parts = await Promise.all(chunks(picks, CHUNK).map((part, at) => {
            const own = part.map(index => places[index]!);
            const [from, to] = [Math.max(0, Math.min(...own) - REACH), Math.max(...own) + REACH + 1];
            return run.score({
                kind: 'score',
                a: [part.map(index => wholeA[index]!), part.map(index => movingA[index]!)],
                b: [wholeB.slice(from, to), movingB.slice(from, to)],
                middle: own.map(index => index - from),
                ...(slides && { slides: slides.slice(at * CHUNK, (at + 1) * CHUNK) }),
            });
        }));
        const all = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
        let offset = 0;
        for (const part of parts) { all.set(part, offset); offset += part.length; }
        return all;
    };
    const every = places.map((_, index) => index);
    const fresh = every.map(index => cutsA.includes(index));
    const shots = [0, ...cutsA];
    const picked = every.filter(index => (index - shots.findLast(cut => cut <= index)!) % SLIDE_STEP === 0);
    const some = slidesOf(await score(picked), picked.map(index => fresh[index]!));
    let at = 0;
    const slides = every.map(index => {
        while (at + 1 < picked.length && picked[at + 1]! <= index) at++;
        // Le plus proche des deux, sans passer au plan suivant.
        const after = at + 1 < picked.length && !fresh[picked[at + 1]!] && picked[at + 1]! - index < index - picked[at]!;
        return some[after ? at + 1 : at]!;
    });
    const path = followPoses(await score(every, slides), places, fresh, min - lowest, max - lowest);
    if (!path.length) return middle.map(() => -1);

    const usual = path.map(pose => pose.score).sort((x, y) => x - y)[path.length >> 1]!;
    const poor = (index: number) => path[index]!.score < usual * POOR;
    const taken = path.map((pose, index) => {
        for (let other = Math.max(0, index - NEIGHBOURS); other <= Math.min(path.length - 1, index + NEIGHBOURS); other++) {
            const rival = path[other]!;
            if (rival.score - pose.score <= CLEARLY) continue;
            // Deux poses pour un même dessin : il va à celle qui lui ressemble le plus.
            if (rival.index !== pose.index && resemblance(wholeB[rival.index]!, wholeB[pose.index]!) <= SAME_DRAWING) continue;
            if (resemblance(movingA[index]!, movingA[other]!) < SAME_POSE) return true;
        }
        return false;
    });
    const result = path.map((pose, index) => (taken[index] || poor(index) ? -1 : pose.index + lowest));
    for (let start = 1; start < result.length; start++) {
        if (result[start]! >= 0 || result[start - 1]! < 0) continue;
        let end = start;
        while (end < result.length && result[end]! < 0) end++;
        const run = every.slice(start, end);
        const sure = end < result.length && run.length <= SHORT && !run.some(index => taken[index])
            // Une image de chaque côté, du début à la fin, sans changement de plan.
            && every.slice(start, end + 1).every(index => !fresh[index] && path[index]!.index === path[index - 1]!.index + 1);
        if (sure) for (const index of run) result[index] = path[index]!.index + lowest;
        start = end;
    }
    const held = (index: number, from: number) => {
        if (result[index]! < 0 && (result[from] ?? -1) >= 0 && resemblance(wholeA[index]!, wholeA[from]!) > HELD) result[index] = result[from]!;
    };
    for (let index = 1; index < result.length; index++) held(index, index - 1);
    for (let index = result.length - 2; index >= 0; index--) held(index, index + 1);
    return result;
}

/** Marge gardée avant et après l'image voulue, en part de sa durée. */
const MARGIN = 0.25;
const MAX_RATE = 4;

/** Morceaux les plus longs possibles qui montrent chaque fois la bonne image, chacun à sa vitesse. */
function piecesOf(first: number, drawings: number[], a: Film, b: Film): Piece[] {
    const pieces: Piece[] = [];
    let index = 0;
    while (index < drawings.length) {
        if (drawings[index]! < 0) { index++; continue; }
        const anchor = middleOf(a, first + index);
        const start = middleOf(b, drawings[index]!);
        let [slowest, fastest] = [0, MAX_RATE];
        let last = index;
        for (let next = index + 1; next < drawings.length && drawings[next]! >= 0; next++) {
            const drawing = drawings[next]!;
            const margin = (b.starts[drawing + 1]! - b.starts[drawing]!) * MARGIN;
            const passed = middleOf(a, first + next) - anchor;
            const low = Math.max(slowest, (b.starts[drawing]! + margin - start) / passed);
            const high = Math.min(fastest, (b.starts[drawing + 1]! - margin - start) / passed);
            if (low > high) break;
            [slowest, fastest, last] = [low, high, next];
        }
        // Une image seule garde la vitesse de la vidéo, sans déborder sur le dessin d'après.
        const rate = Math.min(fastest, Math.max(slowest, 1));
        const from = a.starts[first + index]!;
        pieces.push({ from, to: a.starts[first + last + 1]!, offset: start - (anchor - from) * rate - from, ...(Math.abs(rate - 1) > 1e-3 && { rate }) });
        index = last + 1;
    }
    return pieces;
}

export async function exactPoses(passages: Passage[], a: Film, b: Film, framings: Framing[], ratio: number, run: Run): Promise<Piece[]> {
    const pieces: Piece[] = [];
    for (const stretch of stretchesOf(passages, a, b)) pieces.push(...piecesOf(stretch.first, await drawingsOf(stretch, a, b, framings, ratio, run), a, b));
    return pieces;
}
