/**
 * Dernier réglage, image par image. Dans un même passage, les dessins n'ont pas toujours exactement
 * le rythme de l'animation : une pose y reste une ou deux images de plus, ou de moins. Pour chaque image
 * de « a », on suit donc la plus ressemblante de « b », tout près du décalage déjà trouvé.
 */
import { similarity } from '@/lib/edges';
import type { Passage } from '@/lib/exact-edges';

/** Écart le plus grand avec le décalage du passage, en images. */
const REACH = 6;
/** Changer de décalage doit rapporter plus que ça : sinon, ce n'est que du bruit. */
const CHANGE_COST = 0.8;
const STEP_COST = 0.03;
/** Part du mouvement dans la ressemblance : le décor et les notes, immobiles, n'aident pas à départager deux images voisines. */
const MOTION = 1;
/** Images autour, de chaque côté, qui donnent ce qui ne bouge pas. */
const AROUND = 8;
/** Au-dessous, presque rien ne bouge : ce qui reste est du bruit, il ne doit pas compter autant. */
const STILL = 0.15;

/** Ce qui change dans chaque image par rapport à ses voisines, ramené à une longueur de 1. */
function motionOf(features: Float32Array[]): Float32Array[] {
    const length = features[0]?.length ?? 0;
    const sum = new Float64Array(length);
    let [from, to] = [0, 0];
    return features.map((feature, index) => {
        for (; to < Math.min(features.length, index + AROUND + 1); to++) for (let i = 0; i < length; i++) sum[i]! += features[to]![i]!;
        for (; from < index - AROUND; from++) for (let i = 0; i < length; i++) sum[i]! -= features[from]![i]!;
        const result = new Float32Array(length);
        let norm = 0;
        for (let i = 0; i < length; i++) {
            result[i] = feature[i]! - sum[i]! / (to - from);
            norm += result[i]! ** 2;
        }
        norm = Math.sqrt(norm) + STILL;
        for (let i = 0; i < length; i++) result[i] = result[i]! / norm;
        return result;
    });
}

export function followPace(passages: Passage[], a: Float32Array[], byZoom: Map<number, Float32Array[]>): Passage[] {
    const result: Passage[] = [];
    const movingA = motionOf(a);
    const movingByZoom = new Map([...byZoom].map(([zoom, features]) => [zoom, motionOf(features)]));
    passages.forEach((passage, index) => {
        const { first, last, shift, strayStart, strayEnd, zoom = 0 } = passage;
        const b = byZoom.get(zoom) ?? [];
        const movingB = movingByZoom.get(zoom) ?? [];
        // Le dessin voisin appartient au passage d'à côté.
        const low = first + shift;
        const high = last + shift;
        const before = passages[index - 1];
        const after = passages[index + 1];
        const min = before && before.last + before.shift < low ? Math.max(before.last + before.shift + 1, low - REACH) : Math.max(0, low - REACH);
        const max = after && after.first + after.shift > high ? Math.min(after.first + after.shift - 1, high + REACH) : Math.min(b.length - 1, high + REACH);
        const width = 2 * REACH + 1;
        const count = last - first + 1;
        const from = new Int8Array(count * width);
        let scores = new Float64Array(width);
        for (let k = 0; k < count; k++) {
            const next = new Float64Array(width).fill(-Infinity);
            for (let d = 0; d < width; d++) {
                const j = first + k + shift + d - REACH;
                if (j < min || j > max) continue;
                const value = a[first + k] && b[j] ? similarity(a[first + k]!, b[j]!) + MOTION * similarity(movingA[first + k]!, movingB[j]!) : 0;
                if (k === 0) { next[d] = value - STEP_COST * Math.abs(d - REACH); continue; }
                let best = -Infinity;
                // Les dessins ne reculent jamais : au pire, ils attendent une image.
                for (let p = 0; p <= Math.min(width - 1, d + 1); p++) {
                    const total = scores[p]! - (p === d ? 0 : CHANGE_COST + STEP_COST * Math.abs(p - d));
                    if (total > best) { best = total; from[k * width + d] = p; }
                }
                next[d] = best + value;
            }
            scores = next;
        }
        let d = scores.reduce((top, score, at) => (score > scores[top]! ? at : top), REACH);
        if (!Number.isFinite(scores[d]!)) { result.push(passage); return; }
        const parts: Passage[] = [];
        for (let k = count - 1, end = last; k >= 0; k--) {
            const p = k > 0 ? from[k * width + d]! : -1;
            if (p === d) continue;
            parts.unshift({ first: first + k, last: end, shift: shift + d - REACH, zoom });
            end = first + k - 1;
            d = p;
        }
        if (strayStart) parts[0]!.strayStart = true;
        if (strayEnd) parts.at(-1)!.strayEnd = true;
        result.push(...parts);
    });
    return result;
}
