/** Petites images en gris, et façons de cadrer un dessin pour le comparer à l'animation. */
export const W = 96;
export const H = 54;
/** Taille de la petite image préparée. */
export interface Grid { width: number; height: number }
const COARSE: Grid = { width: W, height: H };

/** Image entière, sans bandes noires. */
export interface Gray {
    /** De 0 à 1, ou de 0 à 255 pour les images fines, qui prennent ainsi quatre fois moins de place. */
    data: Float32Array | Uint8Array;
    width: number;
    height: number;
}

export interface Rect { x: number; y: number; width: number; height: number }

/**
 * « whole » : l'image entière, dont on coupe les bords. « crop » : une partie de la feuille au format
 * de l'animation, car les dessins sont souvent sur une feuille plus haute que l'écran.
 */
export interface Framing {
    kind: 'whole' | 'crop';
    /** Part gardée. */
    zoom: number;
    /** Décalage du centre, en part de l'image. */
    dx: number;
    dy: number;
}

/** Place d'une image de ce format au milieu de la grille. */
export function fitRect(ratio: number, { width: W, height: H } = COARSE): Rect {
    const width = Math.min(W, H * ratio);
    const height = width / ratio;
    return { x: (W - width) / 2, y: (H - height) / 2, width, height };
}

/** Dessine la partie « from » de l'image dans la partie « to » de la grille ; le reste est noir. */
function draw(image: Gray, from: Rect, to: Rect, { width: W, height: H } = COARSE): Float32Array {
    const { data, width, height } = image;
    const output = new Float32Array(W * H);
    const unit = data instanceof Uint8Array ? 1 / 255 : 1;
    const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value));
    for (let y = 0; y < H; y++) {
        const v = (y + 0.5 - to.y) / to.height;
        if (v < 0 || v > 1) continue;
        const sourceY = clamp(from.y + v * from.height - 0.5, height - 1);
        const top = Math.floor(sourceY);
        const bottom = Math.min(height - 1, top + 1);
        const partY = sourceY - top;
        for (let x = 0; x < W; x++) {
            const u = (x + 0.5 - to.x) / to.width;
            if (u < 0 || u > 1) continue;
            const sourceX = clamp(from.x + u * from.width - 0.5, width - 1);
            const left = Math.floor(sourceX);
            const right = Math.min(width - 1, left + 1);
            const partX = sourceX - left;
            const above = data[top * width + left]! * (1 - partX) + data[top * width + right]! * partX;
            const below = data[bottom * width + left]! * (1 - partX) + data[bottom * width + right]! * partX;
            output[y * W + x] = (above * (1 - partY) + below * partY) * unit;
        }
    }
    return output;
}

/** L'image entière, étirée à cette place. */
export const stretch = (image: Gray, to: Rect) => draw(image, { x: 0, y: 0, width: image.width, height: image.height }, to);

function zoomIn(image: Float32Array, zoom: number, { width: W, height: H } = COARSE): Float32Array {
    if (zoom === 1) return image;
    const output = new Float32Array(W * H);
    for (let y = 0; y < H; y++) {
        const fromY = Math.floor((H * (1 - zoom)) / 2 + (y + 0.5) * zoom);
        for (let x = 0; x < W; x++) output[y * W + x] = image[fromY * W + Math.floor((W * (1 - zoom)) / 2 + (x + 0.5) * zoom)]!;
    }
    return output;
}

export const ratioOf = (image: Gray) => image.width / image.height;

/** L'image cadrée, prête à comparer à une animation de format « ratio ». */
export function frameImage(image: Gray, { kind, zoom, dx, dy }: Framing, ratio: number, grid = COARSE): Float32Array {
    const { width, height } = image;
    if (kind === 'whole') return zoomIn(draw(image, { x: 0, y: 0, width, height }, fitRect(width / height, grid), grid), zoom, grid);
    const cropWidth = width * zoom;
    const cropHeight = cropWidth / ratio;
    return draw(image, { x: width * (0.5 + dx) - cropWidth / 2, y: height * (0.5 + dy) - cropHeight / 2, width: cropWidth, height: cropHeight }, fitRect(ratio, grid), grid);
}

const whole = (zoom: number): Framing => ({ kind: 'whole', zoom, dx: 0, dy: 0 });
const crop = (zoom: number): Framing => ({ kind: 'crop', zoom, dx: 0, dy: 0 });
const SAME_FORMAT = 0.05;

/** Cadrages à essayer, du plus probable au moins probable. */
export function likelyFramings(drawings: number, animation: number): Framing[] {
    if (Math.abs(drawings / animation - 1) < SAME_FORMAT) return [1, 0.92, 0.85, 0.78, 0.7, 0.63].map(whole);
    return [...[1, 0.92, 0.85, 0.78].map(crop), ...[1, 0.85, 0.7].map(whole)];
}

/** Cherche le cadrage exact, un réglage après l'autre. */
export async function bestFraming(score: (framing: Framing) => Promise<number>): Promise<{ framing: Framing; value: number }> {
    let best = { framing: crop(1), value: -Infinity };
    const tryAll = async (options: Framing[]) => {
        for (const framing of options) {
            const value = await score(framing);
            if (value > best.value) best = { framing, value };
        }
    };
    const around = (name: 'zoom' | 'dx' | 'dy', steps: number[]) => tryAll(steps.map(step => ({ ...best.framing, [name]: best.framing[name] + step })));
    await tryAll([0.6, 0.67, 0.74, 0.8, 0.86, 0.92, 1, 1.08].map(crop));
    await around('dy', [-0.12, -0.08, -0.04, 0.04, 0.08, 0.12]);
    await around('dx', [-0.08, -0.04, 0.04, 0.08]);
    await around('zoom', [-0.04, 0.04]);
    await around('dy', [-0.02, 0.02]);
    await around('dx', [-0.02, 0.02]);
    return best;
}
