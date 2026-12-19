/**
 * Trouve le dessin exact de chaque image, à la vraie cadence des deux vidéos. Une pose peut durer
 * trois images d'un côté et une seule de l'autre, et la caméra des dessins ne bouge pas toujours
 * comme celle de l'animation : on cherche ensemble la bonne image et le glissement du cadrage.
 */
import { frameImage, type Framing, type Gray } from '@/lib/framing';

/** Assez fin pour distinguer deux poses voisines. */
export const FINE = { width: 192, height: 108 };
const CELL = 4;
const COLS = FINE.width / CELL;
const ROWS = FINE.height / CELL;
const ANGLES = 4;
const CELLS = COLS * ROWS;
const LENGTH = CELLS * ANGLES;

/** Images essayées de chaque côté de celle que la première recherche a trouvée. */
export const REACH = 8;
const SPAN = 2 * REACH + 1;
/** Glissement du cadrage essayé, en cases. */
const SLIDE_X = 7;
const SLIDE_Y = 3;
const WIDE = 2 * SLIDE_X + 1;
const TALL = 2 * SLIDE_Y + 1;
const SLIDES = WIDE * TALL;

const SIZE = FINE.width * FINE.height;
const strength = new Float32Array(SIZE);
const angle = new Float32Array(SIZE);
const around = new Float32Array(SIZE);
const channel = new Float32Array(SIZE);
const soft = new Float32Array(SIZE);
const halfway = new Float32Array(SIZE);

/** Moyenne glissante sur les lignes, puis sur les colonnes ; les bords sont prolongés. */
function blur(source: Float32Array, output: Float32Array, radius: number) {
    const { width, height } = FINE;
    const pass = (from: Float32Array, to: Float32Array, lines: number, count: number, line: number, next: number) => {
        for (let l = 0; l < lines; l++) {
            const start = l * line;
            let sum = 0;
            for (let i = -radius; i <= radius; i++) sum += from[start + Math.min(count - 1, Math.max(0, i)) * next]!;
            for (let i = 0; i < count; i++) {
                to[start + i * next] = sum / (2 * radius + 1);
                sum += from[start + Math.min(count - 1, i + radius + 1) * next]! - from[start + Math.max(0, i - radius) * next]!;
            }
        }
    };
    pass(source, halfway, height, width, width, 1);
    pass(halfway, output, width, height, 1, width);
}

/** Le décor des dessins est souvent à peine tracé : le renforcer autant que les personnages tromperait la recherche. */
const FINISHED = 0.03;
const DRAWN = 0.2;

/** Contours par case et par direction : les quatre directions d'une case se suivent. */
function describe(image: Float32Array, floor: number): Float32Array {
    const { width, height } = FINE;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = y * width + x;
            const dx = x > 0 && x < width - 1 ? image[i + 1]! - image[i - 1]! : 0;
            const dy = y > 0 && y < height - 1 ? image[i + width]! - image[i - width]! : 0;
            strength[i] = Math.sqrt(dx * dx + dy * dy);
            let turn = Math.atan2(dy, dx) + Math.PI;
            while (turn >= Math.PI) turn -= Math.PI;
            angle[i] = (turn / Math.PI) * ANGLES;
        }
    }
    blur(strength, around, 12);
    const result = new Float32Array(LENGTH);
    for (let direction = 0; direction < ANGLES; direction++) {
        for (let i = 0; i < SIZE; i++) {
            const gap = Math.abs(angle[i]! - direction);
            const near = 1 - Math.min(gap, ANGLES - gap);
            channel[i] = near > 0 ? (strength[i]! / (around[i]! + floor)) * near : 0;
        }
        blur(channel, soft, 4);
        for (let row = 0; row < ROWS; row++) {
            for (let col = 0; col < COLS; col++) {
                result[(row * COLS + col) * ANGLES + direction] = Math.sqrt(Math.max(0, soft[(row * CELL + 2) * width + col * CELL + 2]!));
            }
        }
    }
    return result;
}

export interface DescribeJob { kind: 'describe'; images: Gray[]; framing: Framing; ratio: number; drawn: boolean }
export const describePoses = ({ images, framing, ratio, drawn }: DescribeJob): Float32Array[] =>
    images.map(image => describe(frameImage(image, framing, ratio, FINE), drawn ? DRAWN : FINISHED));

/** Sommes et sommes des carrés depuis le coin, pour connaître celles de n'importe quel rectangle. */
interface Sums { plain: Float64Array; square: Float64Array }
function sumsOf(feature: Float32Array): Sums {
    const plain = new Float64Array((COLS + 1) * (ROWS + 1));
    const square = new Float64Array((COLS + 1) * (ROWS + 1));
    for (let row = 0; row < ROWS; row++) {
        let [line, lineSquare] = [0, 0];
        for (let col = 0; col < COLS; col++) {
            for (let k = (row * COLS + col) * ANGLES, end = k + ANGLES; k < end; k++) { line += feature[k]!; lineSquare += feature[k]! ** 2; }
            const at = (row + 1) * (COLS + 1) + col + 1;
            plain[at] = plain[at - COLS - 1]! + line;
            square[at] = square[at - COLS - 1]! + lineSquare;
        }
    }
    return { plain, square };
}
const within = (sums: Float64Array, x: number, y: number, width: number, height: number) => {
    const [top, bottom] = [y * (COLS + 1) + x, (y + height) * (COLS + 1) + x];
    return sums[bottom + width]! - sums[bottom]! - sums[top + width]! + sums[top]!;
};

/** Ressemblance de -1 à 1 sur la zone commune, quand « b » a glissé de (dx, dy) cases. */
function alike(a: Float32Array, sumsA: Sums, b: Float32Array, sumsB: Sums, dx: number, dy: number): number {
    const [width, height] = [COLS - Math.abs(dx), ROWS - Math.abs(dy)];
    const [ax, ay, bx, by] = [Math.max(0, -dx), Math.max(0, -dy), Math.max(0, dx), Math.max(0, dy)];
    let [s0, s1, s2, s3] = [0, 0, 0, 0];
    for (let row = 0; row < height; row++) {
        let i = ((row + ay) * COLS + ax) * ANGLES;
        let j = ((row + by) * COLS + bx) * ANGLES;
        for (const end = i + width * ANGLES; i < end; i += 4, j += 4) {
            s0 += a[i]! * b[j]!;
            s1 += a[i + 1]! * b[j + 1]!;
            s2 += a[i + 2]! * b[j + 2]!;
            s3 += a[i + 3]! * b[j + 3]!;
        }
    }
    const count = width * height * ANGLES;
    const [sumA, sumB] = [within(sumsA.plain, ax, ay, width, height), within(sumsB.plain, bx, by, width, height)];
    const spreadA = within(sumsA.square, ax, ay, width, height) - sumA * sumA / count;
    const spreadB = within(sumsB.square, bx, by, width, height) - sumB * sumB / count;
    return (s0 + s1 + s2 + s3 - sumA * sumB / count) / (Math.sqrt(Math.max(0, spreadA * spreadB)) + 1e-3);
}

export interface ScoreJob {
    kind: 'score';
    /** Image entière, puis ce qui y bouge. */
    a: [Float32Array[], Float32Array[]];
    b: [Float32Array[], Float32Array[]];
    /** Place dans « b » de l'image du milieu, pour chaque image de « a ». */
    middle: number[];
    /** Glissement déjà connu, pour chaque image de « a » ; sinon ils sont tous essayés, une image sur deux. */
    slides?: number[];
}

/** Note de chaque image de « b » proche, pour chaque glissement ; NaN là où rien n'a été essayé. */
export function scorePoses({ a, b, middle, slides }: ScoreJob): Float32Array {
    const scores = new Float32Array(middle.length * SPAN * SLIDES).fill(NaN);
    const [sumsA, sumsB] = [a.map(list => list.map(sumsOf)), b.map(list => list.map(sumsOf))];
    middle.forEach((center, i) => {
        const known = slides?.[i];
        for (let d = 0; d < SPAN; d += known === undefined ? 2 : 1) {
            const j = center + d - REACH;
            if (j < 0 || j >= b[0].length) continue;
            for (let s = 0; s < SLIDES; s++) {
                const [dx, dy] = [s % WIDE, Math.floor(s / WIDE)];
                if (known !== undefined && (Math.abs(dx - known % WIDE) > 1 || Math.abs(dy - Math.floor(known / WIDE)) > 1)) continue;
                scores[(i * SPAN + d) * SLIDES + s] = [0, 1].reduce((sum, k) => sum + alike(a[k]![i]!, sumsA[k]![i]!, b[k]![j]!, sumsB[k]![j]!, dx - SLIDE_X, dy - SLIDE_Y), 0);
            }
        }
    });
    return scores;
}

/** Meilleure note d'un même cadrage pour chaque groupe de « size » images notées. */
export function bestOf(scores: Float32Array, size: number): number[] {
    return Array.from({ length: scores.length / (size * SPAN * SLIDES) }, (_, group) => {
        let top = 0;
        for (let s = 0; s < SLIDES; s++) {
            let sum = 0;
            for (let i = group * size; i < (group + 1) * size; i++) {
                let best = 0;
                for (let d = 0; d < SPAN; d++) best = Math.max(best, scores[(i * SPAN + d) * SLIDES + s]! || 0);
                sum += best;
            }
            top = Math.max(top, sum / size);
        }
        return top;
    });
}

const CUT = 0.35;
const still = SLIDE_Y * WIDE + SLIDE_X;
export const resemblance = (a: Float32Array, b: Float32Array) => alike(a, sumsOf(a), b, sumsOf(b), 0, 0);

/** Premières images de chaque plan. */
export function cutsOf(features: Float32Array[]): number[] {
    const same = features.map((feature, index) => (index ? resemblance(features[index - 1]!, feature) : 1));
    return same.flatMap((value, index) => (value < CUT && value === Math.min(...same.slice(Math.max(0, index - 3), index + 4)) ? [index] : []));
}

/** Ce qui bouge : l'image moins la moyenne de ses voisines du même plan. */
export function motionOf(features: Float32Array[], cuts: number[]): Float32Array[] {
    const edges = [0, ...cuts, features.length];
    const result: Float32Array[] = [];
    for (let k = 0; k + 1 < edges.length; k++) {
        const [start, end] = [edges[k]!, edges[k + 1]!];
        const sum = new Float64Array(LENGTH);
        let [from, to] = [start, start];
        for (let index = start; index < end; index++) {
            for (; to < Math.min(end, index + REACH + 1); to++) { const added = features[to]!; for (let i = 0; i < LENGTH; i++) sum[i] = sum[i]! + added[i]!; }
            for (; from < index - REACH; from++) { const removed = features[from]!; for (let i = 0; i < LENGTH; i++) sum[i] = sum[i]! - removed[i]!; }
            const [feature, moving] = [features[index]!, new Float32Array(LENGTH)];
            for (let i = 0; i < LENGTH; i++) moving[i] = feature[i]! - sum[i]! / (to - from);
            result.push(moving);
        }
    }
    return result;
}

/** Prix d'un cran de glissement : la caméra bouge doucement, sauf d'un plan à l'autre. */
const SLIDE_COST = 0.4;
const FAST_COST = 0.15;
const FAST = 2;
const NEW_SHOT_COST = 0.4;
const MAX_SKIP = 3;
/** Prix d'une image où les dessins n'avancent pas comme l'animation. Ferme : sans raison claire, chacun avance d'une image. */
export const STEADY = 0.15;
/** Prix d'une pose qui change d'un seul côté : les deux changent ensemble. */
export const TOGETHER = 0.6;
/** Presque libre : pour savoir si un plan a ses dessins, pas lesquels montrer. */
export const LOOSE = 0.01;

/** Glissements voisins, à « reach » crans au plus, et leur distance. */
function neighbours(reach: number): { slide: number; far: number }[][] {
    return Array.from({ length: SLIDES }, (_, s) => Array.from({ length: SLIDES }, (__, slide) => ({
        slide, far: Math.max(Math.abs((slide % WIDE) - (s % WIDE)), Math.abs(Math.floor(slide / WIDE) - Math.floor(s / WIDE))),
    })).filter(({ far }) => far <= reach));
}

/** Glissement le plus probable pour chaque image notée ; « fresh » : première image d'un plan. */
export function slidesOf(scores: Float32Array, fresh: boolean[]): number[] {
    const near = neighbours(FAST);
    const back: Int16Array[] = [];
    let totals = new Float64Array(SLIDES);
    fresh.forEach((start, i) => {
        const next = new Float64Array(SLIDES);
        const from = new Int16Array(SLIDES);
        const free = totals.indexOf(Math.max(...totals));
        for (let s = 0; s < SLIDES; s++) {
            let best = 0;
            for (let d = 0; d < SPAN; d++) best = Math.max(best, scores[(i * SPAN + d) * SLIDES + s]! || 0);
            let top = start ? totals[free]! - NEW_SHOT_COST : -Infinity;
            from[s] = free;
            for (const { slide, far } of near[s]!) {
                const total = totals[slide]! - far * FAST_COST;
                if (total > top) { top = total; from[s] = slide; }
            }
            next[s] = top + best;
        }
        totals = next;
        back.push(from);
    });
    let s = totals.reduce((top, total, at) => (total > totals[top]! ? at : top), still);
    const path: number[] = [];
    for (let i = fresh.length - 1; i >= 0; i--) { path.unshift(s); s = back[i]![s]!; }
    return path;
}

/** Ce qu'on attend du rythme. */
interface Pace {
    /** Prix d'une image où les dessins n'avancent pas d'une image. */
    uneven: number;
    /** Prix d'un changement de pose d'un seul côté. */
    apart: number;
    /** Changement depuis l'image d'avant, de 0 à 1 ; pour « b », selon le nombre d'images passées. */
    a: number[];
    b: number[][];
}

/** Changement de pose, de 0 (image tenue) à 1. */
const changeOf = (before: Float32Array | undefined, after: Float32Array) => (before ? Math.min(1, Math.max(0, 1 - resemblance(before, after) - STILL_NOISE) / NEW_POSE) : 1);
const STILL_NOISE = 0.01;
const NEW_POSE = 0.3;
export const changesOf = (features: Float32Array[], skip: number): number[] => features.map((feature, index) => (skip ? changeOf(features[index - skip], feature) : 0));
export const paceOf = (a: Float32Array[], b: Float32Array[]): Pick<Pace, 'a' | 'b'> => ({ a: changesOf(a, 1), b: Array.from({ length: MAX_SKIP + 1 }, (_, skip) => changesOf(b, skip)) });

export interface Pose { /** Image de « b ». */ index: number; score: number }

/** Meilleure suite : les dessins avancent toujours, mais chacun dure le temps qu'il veut. */
export function followPoses(scores: Float32Array, middle: number[], fresh: boolean[], min: number, max: number, pace: Pace): Pose[] {
    const count = middle.length;
    const near = neighbours(1);
    const back: Int32Array[] = [];
    let totals = new Float64Array(SPAN * SLIDES);
    for (let i = 0; i < count; i++) {
        const next = new Float64Array(SPAN * SLIDES).fill(-Infinity);
        const from = new Int32Array(SPAN * SLIDES).fill(-1);
        const moved = i ? middle[i]! - middle[i - 1]! : 0;
        /** Meilleur état d'avant pour chaque image de « b », quel que soit son cadrage. */
        const free = fresh[i] && i ? Array.from({ length: SPAN }, (_, d) => {
            let top = d * SLIDES;
            for (let state = top; state < (d + 1) * SLIDES; state++) if (totals[state]! > totals[top]!) top = state;
            return top;
        }) : null;
        for (let d = 0; d < SPAN; d++) {
            const j = middle[i]! + d - REACH;
            if (j < min || j > max) continue;
            for (let s = 0; s < SLIDES; s++) {
                const state = d * SLIDES + s;
                const score = scores[i * SPAN * SLIDES + state]!;
                if (Number.isNaN(score)) continue;
                if (i === 0) { next[state] = score; continue; }
                let top = -Infinity;
                for (let skip = 0; skip <= (free ? SPAN : MAX_SKIP); skip++) {
                    const before = d + moved - skip;
                    if (before < 0 || before >= SPAN) continue;
                    const cost = (skip === 1 ? 0 : pace.uneven) + (pace.apart && skip <= MAX_SKIP ? pace.apart * Math.abs(pace.a[i]! - pace.b[skip]![j]!) : 0);
                    if (free && totals[free[before]!]! - NEW_SHOT_COST - cost > top) { top = totals[free[before]!]! - NEW_SHOT_COST - cost; from[state] = free[before]!; }
                    if (skip > MAX_SKIP) continue;
                    for (const { slide, far } of near[s]!) {
                        const total = totals[before * SLIDES + slide]! - far * SLIDE_COST - cost;
                        if (total > top) { top = total; from[state] = before * SLIDES + slide; }
                    }
                }
                next[state] = top + score;
            }
        }
        totals = next;
        back.push(from);
    }
    let state = totals.reduce((top, total, at) => (total > totals[top]! ? at : top), 0);
    if (!Number.isFinite(totals[state])) return [];
    const path: Pose[] = [];
    for (let i = count - 1; i >= 0; i--) {
        path.unshift({ index: middle[i]! + Math.floor(state / SLIDES) - REACH, score: scores[i * SPAN * SLIDES + state]! });
        state = back[i]![state]!;
    }
    return path;
}

export const wholeFraming: Framing = { kind: 'whole', zoom: 1, dx: 0, dy: 0 };
