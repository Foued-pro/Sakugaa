/**
 * Trouve l'écart de temps entre une animation et ses dessins. On compare les contours
 * des images, car ni les couleurs ni les ombres ne se ressemblent, puis on cherche le
 * décalage pour lequel toute la suite d'images correspond. On cale plan par plan quand
 * c'est assez sûr, sinon avec un seul décalage. Tout se passe dans le navigateur.
 */
import { decodeFrames } from '@/lib/decode-frames';
import { alignShots, type Shot, type Table } from '@/lib/align-shots';
import { bestFraming, fitRect, frameImage, H, likelyFramings, ratioOf, stretch, W, type Framing, type Gray } from '@/lib/framing';
import { gifToVideo } from '@/lib/gif-video';
import { exactEdges, type Alike, type Frames, type Passage } from '@/lib/exact-edges';
import { joinPieces, type Piece } from '@/lib/pieces';

const FRAME = 1001 / 24000;
/** Une image sur deux suffit pour la recherche ; le réglage final se fait à l'image près. */
const STEP = 2 * FRAME;
const MAX_SAMPLES = 1800;
const MAX_BYTES = 120_000_000;
const SEEK_TIMEOUT_MS = 4000;

const SIZE = W * H;
const CELL = 4;
const COLS = Math.ceil((W - 1) / CELL);
const ROWS = Math.ceil((H - 1) / CELL);
const ANGLES = 4;
const LENGTH = ANGLES * ROWS * COLS;

/** Plus serré, un seul décalage pour toute la vidéo n'est plus assez sûr. */
const MIN_SINGLE_ZOOM = 0.7;
const MIN_OVERLAP = 8;
/** Seuils mesurés sur de vrais clips : au-dessous, deux clips sans rapport peuvent se ressembler. */
const MIN_SCORE = 6;
const MIN_LEAD = 2.5;

/** Image à montrer pendant la recherche. */
export type Picture = HTMLVideoElement | VideoFrame;

export interface MatchProgress {
    percent: number;
    /** Octets reçus et à recevoir ; size vaut 0 tant que les deux tailles ne sont pas connues. */
    received: number;
    size: number;
    /** Images lues et à lire, des deux côtés. */
    read: number;
    total: number;
    /** Vidéo qui vient d'avancer : 0 à gauche, 1 à droite. */
    side: 0 | 1;
    picture?: Picture;
    /** L'iPhone (mode économie d'énergie) attend un toucher pour lire les vidéos. */
    blocked?: boolean;
}

/** Part de chaque étape dans la barre de progression. */
const LOADING = 60;
const READING = 20;
const COMPARING = 10;
const ALIGNING = 10;

interface SideProgress { loaded: number; received: number; size: number; read: number; total: number; blocked?: boolean }
type Report = (change: Partial<SideProgress>, picture?: Picture) => void;

interface Samples {
    /** Adresse de la vidéo téléchargée. */
    url: string;
    images: Gray[];
    /** Images intermédiaires (« between[i] » suit « images[i] »), quand la vidéo a été décodée d'une traite. */
    between?: Gray[];
    /** Lecteur de secours, quand elle ne peut pas l'être. */
    video?: HTMLVideoElement;
}

/** Derniers clips lus : changer de version d'un seul côté ne relit pas l'autre. */
const recent = new Map<string, Samples>();
const MAX_RECENT = 3;

/** Lancements refusés, à refaire au prochain toucher de l'utilisateur. */
const waiting = new Set<() => void>();

/** À appeler directement dans un clic : l'iPhone n'accepte le lancement que pendant le toucher. */
export function unlockVideos() {
    const runs = [...waiting];
    waiting.clear();
    for (const run of runs) run();
}

/** Lance la vidéo une fois ; si l'appareil refuse, attend un toucher. */
async function start(video: HTMLVideoElement, signal: AbortSignal, onBlocked: () => void): Promise<void> {
    const refused = await Promise.race([
        video.play().then(() => false, (error: unknown) => error instanceof DOMException && error.name === 'NotAllowedError'),
        new Promise<false>(resolve => setTimeout(() => resolve(false), 1000)),
    ]);
    if (!refused) return;
    onBlocked();
    await new Promise<void>((resolve, reject) => {
        const run = () => { signal.removeEventListener('abort', abort); void video.play().catch(() => undefined).finally(resolve); };
        const abort = () => { waiting.delete(run); reject(new Error('Annulé')); };
        waiting.add(run);
        signal.addEventListener('abort', abort, { once: true });
    });
}

const PAUSE_EVERY_MS = 12;
let lastPause = 0;
/** Laisse la page respirer pendant les calculs, mais seulement quand il le faut. */
async function breathe() {
    if (performance.now() - lastPause < PAUSE_EVERY_MS) return;
    await new Promise(resolve => setTimeout(resolve));
    lastPause = performance.now();
}

function once(video: HTMLVideoElement, event: 'loadedmetadata' | 'seeked', signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
        const finish = (error?: Error) => {
            clearTimeout(timer);
            video.removeEventListener(event, done);
            video.removeEventListener('error', failed);
            signal.removeEventListener('abort', failed);
            if (error) reject(error); else resolve();
        };
        const done = () => finish();
        const failed = () => finish(new Error('Vidéo illisible'));
        const timer = setTimeout(failed, SEEK_TIMEOUT_MS);
        video.addEventListener(event, done);
        video.addEventListener('error', failed);
        signal.addEventListener('abort', failed);
    });
}

/** Passe par notre serveur : le navigateur interdit de lire les images d'un autre site. */
async function download(src: string, signal: AbortSignal, report: Report): Promise<Uint8Array<ArrayBuffer>> {
    const response = await fetch(`/api/download?${new URLSearchParams({ url: src })}`, { signal });
    const size = Number(response.headers.get('x-file-size') ?? response.headers.get('content-length'));
    if (!response.ok || !response.body || size > MAX_BYTES) {
        await response.body?.cancel();
        throw new Error('Vidéo indisponible');
    }
    report({ size });
    const parts: Uint8Array<ArrayBuffer>[] = [];
    const reader = response.body.getReader();
    for (let received = 0; ;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        received += value.byteLength;
        report({ loaded: size ? Math.min(1, received / size) : 0, received, size });
    }
    return new Uint8Array(await new Blob(parts).arrayBuffer());
}

async function openVideo(url: string, signal: AbortSignal, report: Report): Promise<HTMLVideoElement> {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    const loaded = once(video, 'loadedmetadata', signal);
    video.src = url;
    video.load();
    await loaded.catch(error => { close(video); throw error; });
    // Safari sur iPhone ne prépare les images qu'après un premier lancement.
    await start(video, signal, () => report({ blocked: true })).catch(error => { close(video); throw error; });
    video.pause();
    report({ blocked: false });
    return video;
}

function close(video: HTMLVideoElement) {
    video.removeAttribute('src');
    video.load();
}

/** Réduit une image à une petite version en gris, dans son propre format. */
function createShrinker(videoWidth: number, videoHeight: number) {
    const canvas = document.createElement('canvas');
    const width = canvas.width = W;
    const height = canvas.height = Math.max(8, Math.min(2 * W, Math.round((W * videoHeight) / videoWidth)));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Canvas indisponible');
    context.imageSmoothingQuality = 'high';

    return (picture: Picture): Gray => {
        context.drawImage(picture, 0, 0, width, height);
        const { data } = context.getImageData(0, 0, width, height);
        const gray = new Float32Array(width * height);
        for (let i = 0; i < gray.length; i++) gray[i] = (data[4 * i]! * 0.3 + data[4 * i + 1]! * 0.59 + data[4 * i + 2]! * 0.11) / 255;
        return { data: gray, width, height };
    };
}

function createReader(video: HTMLVideoElement, signal: AbortSignal) {
    const shrink = createShrinker(video.videoWidth, video.videoHeight);
    return async (time: number): Promise<Gray> => {
        signal.throwIfAborted();
        const seeked = once(video, 'seeked', signal);
        video.currentTime = time;
        await seeked;
        return shrink(video);
    };
}

const countOf = (duration: number) => Math.min(MAX_SAMPLES, Math.ceil((duration - FRAME / 2) / STEP));
/** Une image montrée sur ce nombre : les dessiner toutes ralentirait la lecture. */
const SHOWN_EVERY = 6;

/** Toutes les images d'un coup ; null si le navigateur ne sait pas décoder cette vidéo. */
async function decodeSamples(file: Uint8Array<ArrayBuffer>, signal: AbortSignal, report: Report): Promise<Pick<Samples, 'images' | 'between'> | null> {
    const all: Gray[] = [];
    let shrink: ((picture: Picture) => Gray) | undefined;
    const complete = await decodeFrames(file, duration => {
        const total = countOf(duration);
        report({ loaded: 1, total });
        return Array.from({ length: total * 2 }, (_, i) => FRAME / 2 + i * FRAME);
    }, signal, (frame, index) => {
        shrink ??= createShrinker(frame.displayWidth, frame.displayHeight);
        all[index] = shrink(frame);
        report({ read: (index + 1) >> 1 }, index % SHOWN_EVERY ? undefined : frame);
    });
    return complete ? { images: all.filter((_, i) => i % 2 === 0), between: all.filter((_, i) => i % 2 === 1) } : null;
}

async function readSamples(src: string, signal: AbortSignal, report: Report): Promise<Samples> {
    const known = recent.get(src);
    if (known) {
        // Remis en dernier : une vidéo affichée ne doit pas être effacée.
        recent.delete(src);
        recent.set(src, known);
        report({ loaded: 1, read: known.images.length, total: known.images.length });
        return known;
    }
    const original = await download(src, signal, report);
    const file = src.endsWith('.gif') ? await gifToVideo(original, signal) : original;
    const url = URL.createObjectURL(new Blob([file], { type: 'video/mp4' }));
    let video: HTMLVideoElement | undefined;
    try {
        let samples: Samples;
        const decoded = await decodeSamples(file, signal, report);
        if (decoded) {
            samples = { url, ...decoded };
        } else {
            video = await openVideo(url, signal, report);
            const read = createReader(video, signal);
            const images: Gray[] = [];
            const total = countOf(video.duration);
            report({ loaded: 1, total, read: 0 });
            while (images.length < total) {
                images.push(await read(FRAME / 2 + images.length * STEP));
                report({ read: images.length }, video);
            }
            samples = { url, images, video };
        }
        recent.set(src, samples);
        for (const [key, old] of recent) {
            if (recent.size <= MAX_RECENT) break;
            recent.delete(key);
            if (old.video) close(old.video);
            URL.revokeObjectURL(old.url);
        }
        return samples;
    } catch (error) {
        if (video) close(video);
        URL.revokeObjectURL(url);
        throw error;
    }
}

/** Moyenne autour de chaque point, sur un carré de 2 × radius + 1. */
function blur(source: Float32Array, radius: number): Float32Array {
    const span = 2 * radius + 1;
    const pass = (input: Float32Array, lines: number, count: number, line: number, next: number) => {
        const output = new Float32Array(SIZE);
        for (let l = 0; l < lines; l++) {
            const start = l * line;
            const at = (i: number) => input[start + Math.min(count - 1, Math.max(0, i)) * next]!;
            let sum = 0;
            for (let i = -radius; i <= radius; i++) sum += at(i);
            for (let i = 0; i < count; i++) {
                output[start + i * next] = sum / span;
                sum += at(i + radius + 1) - at(i - radius);
            }
        }
        return output;
    };
    return pass(pass(source, W, H, 1, W), H, W, W, 1);
}

/** Contours de l'image, rangés par zone et par direction. */
function describe(image: Float32Array): Float32Array {
    const strength = new Float32Array(SIZE);
    const angle = new Float32Array(SIZE);
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const i = y * W + x;
            const dx = x > 0 && x < W - 1 ? image[i + 1]! - image[i - 1]! : 0;
            const dy = y > 0 && y < H - 1 ? image[i + W]! - image[i - W]! : 0;
            strength[i] = Math.hypot(dx, dy);
            angle[i] = (((Math.atan2(dy, dx) + Math.PI) % Math.PI) / Math.PI) * ANGLES;
        }
    }
    const around = blur(strength, 6);
    const result = new Float32Array(LENGTH);
    let index = 0;
    let mean = 0;
    for (let direction = 0; direction < ANGLES; direction++) {
        const channel = new Float32Array(SIZE);
        for (let i = 0; i < SIZE; i++) {
            const gap = Math.abs(angle[i]! - direction);
            channel[i] = (strength[i]! / (around[i]! + 0.03)) * Math.max(0, 1 - Math.min(gap, ANGLES - gap));
        }
        const soft = blur(channel, 2);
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

function similarity(a: Float32Array, b: Float32Array): number {
    let sum = 0;
    for (let i = 0; i < LENGTH; i++) sum += a[i]! * b[i]!;
    return sum;
}

async function describeAll(images: Gray[], framing: Framing, ratio: number, signal: AbortSignal): Promise<Float32Array[]> {
    const result: Float32Array[] = [];
    for (const image of images) {
        if (result.length % 4 === 0) { await breathe(); signal.throwIfAborted(); }
        result.push(describe(frameImage(image, framing, ratio)));
    }
    return result;
}

/** Meilleur décalage de « b » par rapport à « a », en nombre d'échantillons. */
async function search(a: Float32Array[], b: Float32Array[], signal: AbortSignal) {
    const [n, m] = [a.length, b.length];
    const scores = new Float32Array(n * m);
    const rows = new Float64Array(n);
    const columns = new Float64Array(m);
    let mean = 0;
    for (let i = 0; i < n; i++) {
        if (i % 8 === 0) { await breathe(); signal.throwIfAborted(); }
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
    const table: Table = { excess: scores, deviation: Math.sqrt(variance) || 1 };
    return { ...best, sure: best.score >= MIN_SCORE && best.score / second >= MIN_LEAD, table };
}

export interface Match {
    /** Calage, passage par passage ; null s'il n'est pas sûr. */
    pieces: Piece[] | null;
    /** Les deux vidéos déjà téléchargées, à lire directement. */
    sources: [string, string];
}

export async function matchClips(srcA: string, srcB: string, signal: AbortSignal, onProgress: (progress: MatchProgress) => void): Promise<Match> {
    const { a, b } = await readBoth(srcA, srcB, signal, onProgress);
    const pieces = await findPieces(a, b, signal, onProgress).catch(() => null);
    return { pieces, sources: [a.url, b.url] };
}

const NOT_STARTED: SideProgress = { loaded: 0, received: 0, size: 0, read: 0, total: 0, blocked: false };

async function readBoth(srcA: string, srcB: string, signal: AbortSignal, onProgress: (progress: MatchProgress) => void) {
    const sides: [SideProgress, SideProgress] = [{ ...NOT_STARTED }, { ...NOT_STARTED }];
    const reportFor = (side: 0 | 1): Report => (change, picture) => {
        Object.assign(sides[side], change);
        const [left, right] = sides;
        // Le total n'est connu qu'une fois les deux vidéos ouvertes.
        const total = left.total && right.total ? left.total + right.total : 0;
        const read = left.read + right.read;
        const reading = sides.reduce((sum, item) => sum + (item.total ? item.read / item.total : 0), 0) / 2;
        const received = left.received + right.received;
        const size = left.size && right.size ? left.size + right.size : 0;
        // Une petite vidéo déjà arrivée ne compte pas autant qu'une grosse en route.
        const loaded = left.loaded + right.loaded === 2 ? 1 : size ? received / size : Math.min(left.loaded, right.loaded);
        onProgress({
            percent: Math.min(1, loaded) * LOADING + reading * READING,
            received, size,
            read, total, side, ...(picture && { picture }), blocked: Boolean(left.blocked || right.blocked),
        });
    };
    const [a, b] = await Promise.all([readSamples(srcA, signal, reportFor(0)), readSamples(srcB, signal, reportFor(1))]);
    return { a, b };
}

async function findPieces(a: Samples, b: Samples, signal: AbortSignal, onProgress: (progress: MatchProgress) => void): Promise<Piece[] | null> {
    if (Math.min(a.images.length, b.images.length) < MIN_OVERLAP) return null;

    const ratio = ratioOf(a.images[0]!);
    const featuresA = await describeAll(a.images, { kind: 'whole', zoom: 1, dx: 0, dy: 0 }, ratio, signal);
    const total = a.images.length + b.images.length;
    const advance = (percent: number) => onProgress({ percent, received: 0, size: 0, read: total, total, side: 0 });
    const framings = likelyFramings(ratioOf(b.images[0]!), ratio);
    const tables: Table[] = [];
    let plain: Float32Array[] = [];
    /** Décalage unique, s'il y en a un qui convient à toute la vidéo. */
    let single: Shot | null = null;
    for (const [index, framing] of framings.entries()) {
        advance(LOADING + READING + (index / framings.length) * COMPARING);
        const featuresB = await describeAll(b.images, framing, ratio, signal);
        if (index === 0) plain = featuresB;
        const { shift, sure, table } = await search(featuresA, featuresB, signal);
        tables.push(table);
        if (!sure || framing.zoom < MIN_SINGLE_ZOOM) continue;
        const first = Math.max(0, -shift);
        const last = Math.min(featuresA.length, featuresB.length - shift) - 1;
        single = { first, last, shift, zoom: index };
        break;
    }

    // Plan par plan : les dessins n'ont pas toujours tous les plans, ni le même rythme.
    const pauseFrom = (start: number) => async (done: number) => {
        advance(LOADING + READING + COMPARING + (start + done / 2) * ALIGNING);
        await breathe();
        signal.throwIfAborted();
    };
    // Avec toutes les images, les bords se règlent à la fin, à l'image près.
    const snap = !a.between || !b.between;
    let finest = tables[0]!;
    let shots = await alignShots(featuresA, plain, tables, pauseFrom(0), snap);
    if (shots.length) {
        const exact = await findFraming(featuresA, b, shots, framings, ratio, signal);
        if (exact) {
            const featuresB = await describeAll(b.images, exact, ratio, signal);
            const { table } = await search(featuresA, featuresB, signal);
            const better = await alignShots(featuresA, featuresB, [table], pauseFrom(0.5), snap, true);
            if (length(better) >= length(shots) * MIN_KEPT) {
                framings.splice(0, framings.length, exact);
                shots = better;
                finest = table;
            }
        }
    }
    if (shots.length) {
        const passages: Passage[] = [];
        for (const shot of shots) {
            const offset = await refine(featuresA, b, shot, framings[shot.zoom]!, ratio, signal);
            passages.push({ first: shot.first * 2, last: shot.last * 2 + 1, shift: Math.round(offset / FRAME) });
        }
        /** Ressemblance moyenne au-dessus de l'habitude, d'après la meilleure recherche. */
        const alike: Alike = (first, last, shift) => {
            let [sum, count] = [0, 0];
            for (let i = first >> 1; i <= last >> 1; i++) {
                const j = Math.round(i + shift / 2);
                if (i >= featuresA.length || j < 0 || j >= b.images.length) continue;
                sum += finest.excess[i * b.images.length + j]! / finest.deviation;
                count++;
            }
            return count > 0 && sum / count > MIN_ALIKE;
        };
        const exact = snap ? passages : exactEdges(passages, framesOf(allFrames(a)), framesOf(allFrames(b)), alike);
        return joinPieces(exact.map(({ first, last, shift, strayStart, strayEnd }) => {
            const piece: Piece = { from: first * FRAME, to: (last + 1) * FRAME, offset: shift * FRAME };
            if (strayStart) piece.earliest = (first + shift + 1.5) * FRAME;
            if (strayEnd) piece.latest = (last + shift - 0.5) * FRAME;
            return piece;
        }));
    }
    return single && [{ from: 0, to: Infinity, offset: await refine(featuresA, b, single, framings[single.zoom]!, ratio, signal) }];
}

/** Toutes les images dans l'ordre. */
const allFrames = ({ images, between }: Samples): Gray[] => images.flatMap((image, index) => {
    const next = between?.[index];
    return next ? [image, next] : [image];
});

/** Changement d'une image à la suivante, calculé seulement là où il sert. */
function framesOf(images: Gray[]): Frames {
    const whole = fitRect(W / H);
    const features = new Map<number, Float32Array>();
    const featureAt = (index: number) => {
        const known = features.get(index);
        if (known) return known;
        const feature = describe(stretch(images[index]!, whole));
        features.set(index, feature);
        return feature;
    };
    return { count: images.length, change: index => (index > 0 && index < images.length ? 1 - similarity(featureAt(index - 1), featureAt(index)) : 0) };
}

const length = (shots: Shot[]) => shots.reduce((sum, { first, last }) => sum + last - first + 1, 0);
/** Le deuxième passage peut écarter des erreurs du premier, mais pas en perdre la moitié. */
const MIN_KEPT = 0.6;
const MIN_ALIKE = 0.5;
const MIN_GAIN = 1.1;
const FRAMING_SHOTS = 4;
const FRAMING_IMAGES = 6;

/** Cadrage exact des dessins, d'après les plans déjà reconnus ; null si on ne gagne presque rien. */
async function findFraming(featuresA: Float32Array[], b: Samples, shots: Shot[], framings: Framing[], ratio: number, signal: AbortSignal): Promise<Framing | null> {
    const longest = [...shots].sort((x, y) => y.last - y.first - (x.last - x.first)).slice(0, FRAMING_SHOTS);
    const pairs = longest.flatMap(shot => Array.from({ length: FRAMING_IMAGES }, (_, k) => {
        const i = shot.first + Math.round(((shot.last - shot.first) * k) / (FRAMING_IMAGES - 1));
        return { feature: featuresA[i]!, image: b.images[i + shot.shift]!, framing: framings[shot.zoom]! };
    }));
    const score = async (framing?: Framing) => {
        await breathe();
        signal.throwIfAborted();
        return pairs.reduce((sum, pair) => sum + similarity(pair.feature, describe(frameImage(pair.image, framing ?? pair.framing, ratio))), 0);
    };
    const now = await score();
    const { framing, value } = await bestFraming(score);
    return value > now * MIN_GAIN ? framing : null;
}

const REFINE_IMAGES = 24;
/** On a comparé une image sur deux : l'image juste avant ou juste après est peut-être meilleure. */
async function refine(featuresA: Float32Array[], b: Samples, { first, last, shift }: Shot, framing: Framing, ratio: number, signal: AbortSignal): Promise<number> {
    const picks = Math.min(REFINE_IMAGES, last - first + 1);
    const read = b.video && createReader(b.video, signal);
    const neighbours = async (index: number): Promise<[Gray, Gray] | null> => {
        const [before, after] = [b.between?.[index - 1], b.between?.[index]];
        if (before && after) return [before, after];
        const time = FRAME / 2 + index * STEP;
        if (!read || time - FRAME < 0 || time + FRAME >= b.video!.duration) return null;
        return [await read(time - FRAME), await read(time + FRAME)];
    };
    const totals = [0, 0, 0];
    for (let k = 0; k < picks; k++) {
        const i = first + Math.round(((last - first) * k) / Math.max(1, picks - 1));
        const sides = await neighbours(i + shift);
        if (!sides) continue;
        [sides[0], b.images[i + shift]!, sides[1]].forEach((image, position) => { totals[position]! += similarity(featuresA[i]!, describe(frameImage(image, framing, ratio))); });
    }
    return shift * STEP + (totals.indexOf(Math.max(...totals)) - 1) * (totals.some(Boolean) ? FRAME : 0);
}
