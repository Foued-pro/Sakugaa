/**
 * Retrouve l'image de l'animation qui correspond à un dessin fixe. On essaie beaucoup de cadrages,
 * car la feuille dépasse presque toujours de l'écran, et on garde l'image qui ressort le plus.
 */
import { describe, similarity } from '@/lib/edges';
import { frameImage, type Framing, type Gray } from '@/lib/framing';

export interface StillMatch {
    /** Numéro de l'image dans la liste reçue. */
    index: number;
    framing: Framing;
    /** Ressemblance, en plus de celle que ce cadrage a avec toutes les images. */
    gain: number;
    score: number;
}

/** Feuille d'animateur habituelle : l'écran en occupe une grande partie, presque au milieu. */
const USUAL = { zooms: [0.76, 0.8, 0.84, 0.88, 0.92, 0.96, 1], dx: [-0.04, 0, 0.04], dy: [-0.08, -0.04, 0, 0.04, 0.08] };
/** Au-delà, l'écran sortirait trop de la feuille. */
const MAX_OUTSIDE = 0.12;
const KEPT = 8;
const REFINING = [0.03, 0.015, 0.007];
/** Écart habituel des gris sur une image ; au-dessous, elle est presque vide. */
const MIN_CONTRAST = 0.04;

function contrast({ data }: Gray): number {
    let [sum, squares] = [0, 0];
    for (const value of data) { sum += value; squares += value * value; }
    const mean = sum / data.length;
    return Math.sqrt(Math.max(0, squares / data.length - mean * mean));
}

export function locateStill(images: Gray[], features: Float32Array[], still: Gray, ratio: number): StillMatch | null {
    const usable = images.flatMap((image, index) => (contrast(image) >= MIN_CONTRAST ? [index] : []));
    if (!usable.length) return null;
    const average = new Float32Array(features[0]!.length);
    for (const index of usable) for (let i = 0; i < average.length; i++) average[i] = average[i]! + features[index]![i]! / usable.length;

    /** Image la plus ressemblante pour ce cadrage, parmi une sur « every ». */
    const measure = (framing: Framing, every: number): StillMatch => {
        const drawing = describe(frameImage(still, framing, ratio));
        // Un cadrage peut ressembler un peu à tout le clip : seul ce qui dépasse compte vraiment.
        const usual = similarity(drawing, average);
        let best = { index: 0, score: -1 };
        for (let at = 0; at < usable.length; at += every) {
            const score = similarity(drawing, features[usable[at]!]!);
            if (score > best.score) best = { index: usable[at]!, score };
        }
        return { ...best, framing, gain: best.score - usual };
    };
    const sheet = still.width / still.height;
    const inside = ({ zoom, dx, dy }: Framing) => {
        const height = (zoom * sheet) / ratio;
        return zoom > 0.6 && zoom < 1.15 && Math.abs(dx) + zoom / 2 <= 0.5 + MAX_OUTSIDE && Math.abs(dy) + height / 2 <= 0.5 + MAX_OUTSIDE * 1.5;
    };
    const value = ({ score, gain }: StillMatch) => score + gain;
    const tries: StillMatch[] = [];
    for (const zoom of USUAL.zooms) for (const dx of USUAL.dx) for (const dy of USUAL.dy) {
        const framing: Framing = { kind: 'crop', zoom, dx, dy };
        if ((dx === 0 && dy === 0) || inside(framing)) tries.push(measure(framing, 2));
    }
    const finalists = tries.sort((x, y) => value(y) - value(x)).slice(0, KEPT).map(start => {
        let best = measure(start.framing, 1);
        for (const step of REFINING) {
            for (let moved = true; moved;) {
                moved = false;
                for (const name of ['zoom', 'dx', 'dy'] as const) for (const move of [-step, step]) {
                    const framing = { ...best.framing, [name]: best.framing[name] + move };
                    if (!inside(framing)) continue;
                    const next = measure(framing, 1);
                    if (value(next) > value(best) + 1e-4) { best = next; moved = true; }
                }
            }
        }
        return best;
    });
    return finalists.reduce((best, item) => (value(item) > value(best) ? item : best));
}
