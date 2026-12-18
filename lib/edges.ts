/**
 * Contours des images et comparaison de toutes celles d'une vidéo avec toutes celles de l'autre.
 * C'est le gros du calcul : il se fait à côté de la page, sur plusieurs cœurs (voir lib/edges-pool.ts).
 */
import type { Table } from '@/lib/align-shots';
import { frameImage, H, W, type Framing, type Gray } from '@/lib/framing';

const SIZE = W * H;
const CELL = 4;
const COLS = Math.ceil((W - 1) / CELL);
const ROWS = Math.ceil((H - 1) / CELL);
const ANGLES = 4;
const LENGTH = ANGLES * ROWS * COLS;

export const MIN_OVERLAP = 8;
/** Seuils mesurés sur de vrais clips : au-dessous, deux clips sans rapport peuvent se ressembler. */
const MIN_SCORE = 6;
const MIN_LEAD = 2.5;

/** Moyenne autour de chaque point d'une ligne, sur 2 × radius + 1 points ; les bords sont prolongés. */
function blurLines(input: Float32Array, output: Float32Array, radius: number, lines: number, count: number, line: number, next: number) {
    const span = 2 * radius + 1;
    for (let l = 0; l < lines; l++) {
        const start = l * line;
        const end = start + (count - 1) * next;
        let sum = 0;
        for (let i = -radius; i <= radius; i++) sum += input[i <= 0 ? start : Math.min(end, start + i * next)]!;
        for (let i = 0; i < count; i++) {
            const at = start + i * next;
            output[at] = sum / span;
            const entering = at + (radius + 1) * next;
            const leaving = at - radius * next;
            sum += input[entering > end ? end : entering]! - input[leaving < start ? start : leaving]!;
        }
    }
}

// Réutilisés d'une image à l'autre : en recréer à chaque fois coûte cher.
const strength = new Float32Array(SIZE);
const angle = new Float32Array(SIZE);
const around = new Float32Array(SIZE);
const channel = new Float32Array(SIZE);
const soft = new Float32Array(SIZE);
const halfway = new Float32Array(SIZE);

function blur(source: Float32Array, output: Float32Array, radius: number) {
    blurLines(source, halfway, radius, H, W, W, 1);
    blurLines(halfway, output, radius, W, H, 1, W);
}

/** Contours de l'image, rangés par zone et par direction. */
export function describe(image: Float32Array): Float32Array {
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const i = y * W + x;
            const dx = x > 0 && x < W - 1 ? image[i + 1]! - image[i - 1]! : 0;
            const dy = y > 0 && y < H - 1 ? image[i + W]! - image[i - W]! : 0;
            strength[i] = Math.sqrt(dx * dx + dy * dy);
            let turn = Math.atan2(dy, dx) + Math.PI;
            while (turn >= Math.PI) turn -= Math.PI;
            angle[i] = (turn / Math.PI) * ANGLES;
        }
    }
    blur(strength, around, 6);
    const result = new Float32Array(LENGTH);
    let index = 0;
    let mean = 0;
    for (let direction = 0; direction < ANGLES; direction++) {
        for (let i = 0; i < SIZE; i++) {
            const gap = Math.abs(angle[i]! - direction);
            const near = 1 - (gap < ANGLES - gap ? gap : ANGLES - gap);
            channel[i] = near > 0 ? (strength[i]! / (around[i]! + 0.03)) * near : 0;
        }
        blur(channel, soft, 2);
        for (let y = 1; y < H; y += CELL) {
            for (let x = 1; x < W; x += CELL) {
                // Les arrondis du calcul glissant peuvent passer juste sous zéro.
                const value = Math.sqrt(Math.max(0, soft[y * W + x]!));
                result[index++] = value;
                mean += value / LENGTH;
            }
        }
    }
    let norm = 0;
    for (let i = 0; i < LENGTH; i++) {
        result[i] = result[i]! - mean;
        norm += result[i]! ** 2;
    }
    norm = Math.sqrt(norm) + 1e-6;
    for (let i = 0; i < LENGTH; i++) result[i] = result[i]! / norm;
    return result;
}

/** Quatre sommes à la fois : le processeur les avance ensemble. */
export function similarity(a: Float32Array, b: Float32Array): number {
    let [s0, s1, s2, s3] = [0, 0, 0, 0];
    for (let i = 0; i < LENGTH; i += 4) {
        s0 += a[i]! * b[i]!;
        s1 += a[i + 1]! * b[i + 1]!;
        s2 += a[i + 2]! * b[i + 2]!;
        s3 += a[i + 3]! * b[i + 3]!;
    }
    return s0 + s1 + s2 + s3;
}

export const describeAll = (images: Gray[], framing: Framing, ratio: number) => images.map(image => describe(frameImage(image, framing, ratio)));

export interface Found {
    /** Meilleur décalage de « b » par rapport à « a », en nombre d'échantillons. */
    shift: number;
    sure: boolean;
    table: Table;
}

export function search(a: Float32Array[], b: Float32Array[]): Found {
    const [n, m] = [a.length, b.length];
    const scores = new Float32Array(n * m);
    const rows = new Float64Array(n);
    const columns = new Float64Array(m);
    let mean = 0;
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < m; j++) {
            const value = similarity(a[i]!, b[j]!);
            scores[i * m + j] = value;
            rows[i] = rows[i]! + value / m;
            columns[j] = columns[j]! + value / n;
            mean += value / (n * m);
        }
    }
    // Certaines images ressemblent un peu à tout : on ne garde que ce qui dépasse l'habitude.
    let variance = 0;
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < m; j++) {
            const value = scores[i * m + j]! - rows[i]! - columns[j]! + mean;
            scores[i * m + j] = value;
            variance += value ** 2 / (n * m);
        }
    }
    const overlap = Math.min(MIN_OVERLAP, n, m);
    const totals: { shift: number; score: number }[] = [];
    for (let shift = overlap - n; shift <= m - overlap; shift++) {
        const first = Math.max(0, -shift);
        const last = Math.min(n, m - shift);
        let sum = 0;
        for (let i = first; i < last; i++) sum += scores[i * m + i + shift]!;
        totals.push({ shift, score: sum / Math.sqrt((last - first) * variance) });
    }
    const best = totals.reduce((top, item) => (item.score > top.score ? item : top));
    const second = Math.max(0.1, ...totals.filter(item => Math.abs(item.shift - best.shift) > 6).map(item => item.score));
    return { shift: best.shift, sure: best.score >= MIN_SCORE && best.score / second >= MIN_LEAD, table: { excess: scores, deviation: Math.sqrt(variance) || 1 } };
}
