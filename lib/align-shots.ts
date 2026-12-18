/**
 * Calage plan par plan. On suit, image après image, le meilleur chemin dans les tableaux de
 * ressemblance : avancer ensemble ne coûte rien, sauter ailleurs coûte cher. Les vidéos
 * peuvent ainsi avoir des plans en plus, en moins ou un peu plus longs.
 */

/** Ressemblance de chaque image de « a » (lignes) avec chaque image de « b » (colonnes), au-delà de l'habitude. */
export interface Table {
    excess: Float32Array;
    /** Écart habituel. */
    deviation: number;
}

/** Images « first » à « last » de « a » ; « shift » les mène à celles de « b ». */
export interface Shot {
    first: number;
    last: number;
    shift: number;
    /** Numéro du tableau qui a servi. */
    zoom: number;
}

const FLOOR = -1.5;
const CAP = 3;
const EXPECTED = 0.8;
const JUMP_COST = 10;
/** Les plans sont presque toujours dans le même ordre. */
const BACK_COST = 4;
const MIN_SHOT = 8;
/** Mesuré sur de vrais clips : sans rapport, ils restent au-dessous. Une longue vidéo a plus de chances de tomber juste par hasard. */
const minTotal = (images: number) => Math.min(75, 50 + images * 0.06);
const GOOD_EXCESS = 0.15;

/** Part de nouveauté de chaque image : un dessin qui reste à l'écran ne prouve rien de plus. */
function novelty(features: Float32Array[]): Float32Array {
    const result = new Float32Array(features.length);
    let last: Float32Array | undefined;
    features.forEach((feature, index) => {
        let change = 1;
        if (last) for (let i = 0; i < feature.length; i++) change -= feature[i]! * last[i]!;
        result[index] = last ? Math.min(1, Math.max(0, change / 0.35)) : 1;
        if (!last || change > 0.06) last = feature;
    });
    return result;
}

export async function alignShots(a: Float32Array[], b: Float32Array[], tables: Table[], pause: () => Promise<void>): Promise<Shot[]> {
    const [n, m, zooms] = [a.length, b.length, tables.length];
    const size = zooms * n;
    const points = (zoom: number, i: number, j: number) => {
        const { excess, deviation } = tables[zoom]!;
        return Math.min(CAP, Math.max(FLOOR, excess[i * m + j]! / deviation)) - EXPECTED;
    };

    // État : une image de « a » à un zoom donné, ou -1 quand rien ne correspond.
    let scores = new Float32Array(size).fill(-Infinity);
    let next = new Float32Array(size);
    let none = 0;
    const continues = new Uint8Array(m * size);
    const origins = new Int32Array(m * n);
    const beforeNone = new Int32Array(m);
    const top = new Float32Array(n);
    const topState = new Int32Array(n);
    for (let j = 0; j < m; j++) {
        if (j % 8 === 0) await pause();
        let best = 0;
        for (let i = 0; i < n; i++) {
            topState[i] = i;
            for (let zoom = 1; zoom < zooms; zoom++) if (scores[zoom * n + i]! > scores[topState[i]!]!) topState[i] = zoom * n + i;
            top[i] = scores[topState[i]!]!;
            if (top[i]! > top[best]!) best = i;
        }
        let earlier = -1;
        for (let i = 0; i < n; i++) {
            let enter = none - JUMP_COST;
            let origin = -1;
            if (earlier >= 0 && top[earlier]! - JUMP_COST > enter) { enter = top[earlier]! - JUMP_COST; origin = topState[earlier]!; }
            if (top[best]! - JUMP_COST - BACK_COST > enter) { enter = top[best]! - JUMP_COST - BACK_COST; origin = topState[best]!; }
            origins[j * n + i] = origin;
            for (let zoom = 0; zoom < zooms; zoom++) {
                const state = zoom * n + i;
                const along = i > 0 ? scores[state - 1]! : -Infinity;
                if (along >= enter) continues[j * size + state] = 1;
                next[state] = Math.max(along, enter) + points(zoom, i, j);
            }
            if (earlier < 0 || top[i]! > top[earlier]!) earlier = i;
        }
        beforeNone[j] = none >= top[best]! ? -1 : topState[best]!;
        none = Math.max(none, top[best]!);
        [scores, next] = [next, scores];
    }

    const shots: Shot[] = [];
    let state = scores.reduce((best, score, index) => (score > scores[best]! ? index : best), 0);
    if (scores[state]! <= none) state = -1;
    for (let j = m - 1, end = -1; j >= 0; j--) {
        if (state < 0) { state = beforeNone[j]!; continue; }
        if (end < 0) end = j;
        if (continues[j * size + state]) { state--; continue; }
        const i = state % n;
        shots.unshift({ first: i, last: i + end - j, shift: j - i, zoom: Math.floor(state / n) });
        end = -1;
        state = origins[j * n + i]!;
    }
    return keepSure(shots, novelty(a), novelty(b), tables, points, m);
}

/** Garde la meilleure suite de plans dans l'ordre, si elle est assez solide ; sinon rien. */
function keepSure(shots: Shot[], newA: Float32Array, newB: Float32Array, tables: Table[], points: (zoom: number, i: number, j: number) => number, m: number): Shot[] {
    const chains: { shot: Shot; total: number; previous: number }[] = [];
    for (const shot of shots) {
        let score = 0;
        let excess = 0;
        let weights = 0;
        for (let i = shot.first; i <= shot.last; i++) {
            const j = i + shot.shift;
            const weight = i === shot.first ? 1 : Math.max(newA[i]!, newB[j]!);
            score += weight * points(shot.zoom, i, j);
            excess += weight * tables[shot.zoom]!.excess[i * m + j]!;
            weights += weight;
        }
        if (score < MIN_SHOT) continue;
        let previous = -1;
        chains.forEach((chain, index) => {
            if (chain.shot.last < shot.first + 3 && chain.total > (chains[previous]?.total ?? 0)) previous = index;
        });
        chains.push({ shot, previous, total: (chains[previous]?.total ?? 0) + score * Math.min(1, excess / weights / GOOD_EXCESS) });
    }
    let index = chains.reduce((best, chain, at) => (chain.total > (chains[best]?.total ?? 0) ? at : best), -1);
    if ((chains[index]?.total ?? 0) < minTotal(m)) return [];
    const result: Shot[] = [];
    for (; index >= 0; index = chains[index]!.previous) result.unshift(chains[index]!.shot);
    return result;
}
