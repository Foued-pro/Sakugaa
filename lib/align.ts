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
import { receive, type Incoming } from '@/lib/incoming';
import { describe, MIN_OVERLAP, similarity } from '@/lib/edges';
import { createPool } from '@/lib/edges-pool';
import { exactEdges, FRAME, type Alike, type Frames, type Passage } from '@/lib/exact-edges';
import { exactPoses, type Film } from '@/lib/exact-poses';
import { joinPieces, type Piece } from '@/lib/pieces';
import type { Rates } from '@/lib/match-record';
import { FINE } from '@/lib/poses';

/** Une image sur deux suffit pour la recherche ; le réglage final se fait à l'image près. */
const STEP = 2 * FRAME;
const MAX_SAMPLES = 1800;
export const MAX_BYTES = 120_000_000;
const SEEK_TIMEOUT_MS = 4000;

/** Plus serré, un seul décalage pour toute la vidéo n'est plus assez sûr. */
const MIN_SINGLE_ZOOM = 0.7;
/** Image à montrer pendant la recherche. */
export type Picture = HTMLVideoElement | VideoFrame | HTMLImageElement;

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
    /** Une seule vidéo, comparée à un dessin fixe. */
    single?: boolean;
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
    blob: Blob;
    images: Gray[];
    /** Images intermédiaires (« between[i] » suit « images[i] »), quand la vidéo a été décodée d'une traite. */
    between?: Gray[];
    /** Toutes ses images, plus fines et à sa vraie cadence : pour trouver le dessin exact. */
    film?: Film;
    /** Lecteur de secours, quand elle ne peut pas l'être. */
    video?: HTMLVideoElement;
}

/** Derniers clips lus : changer de version d'un seul côté ne relit pas l'autre. */
const recent = new Map<string, Samples>();
const MAX_RECENT = 3;

/** Contenu d'une vidéo déjà téléchargée, d'après l'adresse donnée au lecteur ; null sinon. */
export async function downloaded(url: string): Promise<Uint8Array<ArrayBuffer> | null> {
    const samples = [...recent.values()].find(known => known.url === url);
    return samples ? new Uint8Array(await samples.blob.arrayBuffer()) : null;
}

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
function createShrinker(videoWidth: number, videoHeight: number, scale = 1) {
    const canvas = document.createElement('canvas');
    const width = canvas.width = W * scale;
    const height = canvas.height = scale * Math.max(8, Math.min(2 * W, Math.round((W * videoHeight) / videoWidth)));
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

const toBytes = ({ data, width, height }: Gray): Gray => ({ data: Uint8Array.from(data, value => Math.round(value * 255)), width, height });

/** Version deux fois plus petite, pour la première recherche. */
function halve({ data, width, height }: Gray): Gray {
    const half = new Float32Array((width * height) / 4);
    for (let y = 0, at = 0; y < height; y += 2) {
        for (let x = 0; x < width; x += 2, at++) {
            const i = y * width + x;
            half[at] = (data[i]! + data[i + 1]! + data[i + width]! + data[i + width + 1]!) / 4;
        }
    }
    return { data: half, width: width / 2, height: height / 2 };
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
/** Images gardées à la vraie cadence : deux minutes à 60 images par seconde. */
const MAX_FILM = 7200;
/** Une image montrée sur ce nombre : les dessiner toutes ralentirait la lecture. */
const SHOWN_EVERY = 6;

/** Toutes les images d'un coup ; null si le navigateur ne sait pas décoder cette vidéo. */
async function decodeSamples(source: Pick<Incoming, 'file' | 'ready' | 'index'>, signal: AbortSignal, report: Report): Promise<Pick<Samples, 'images' | 'between' | 'film'> | null> {
    const all: Gray[] = [];
    let shrink: ((picture: Picture) => Gray) | undefined;
    let film: Film = { images: [], starts: [] };
    const complete = await decodeFrames(source, (duration, starts) => {
        film = { images: [], starts: [...starts, Math.max(duration, starts.at(-1)! + FRAME / 2)] };
        const total = countOf(duration);
        report({ total });
        return Array.from({ length: total * 2 }, (_, i) => FRAME / 2 + i * FRAME);
    }, signal, (frame, indexes, order) => {
        shrink ??= createShrinker(frame.displayWidth, frame.displayHeight, FINE.width / W);
        const picture = shrink(frame);
        if (order < MAX_FILM) film.images[order] = toBytes(picture);
        const small = indexes.length ? halve(picture) : undefined;
        for (const index of indexes) all[index] = small!;
        const last = indexes.at(-1);
        if (last !== undefined) report({ read: (last + 1) >> 1 }, order % SHOWN_EVERY ? undefined : frame);
    });
    film.starts.length = Math.min(film.starts.length, film.images.length + 1);
    return complete ? { film, images: all.filter((_, i) => i % 2 === 0), between: all.filter((_, i) => i % 2 === 1) } : null;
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
    const incoming = await receive(src, MAX_BYTES, signal, (received, size) => report({ loaded: received / size, received, size }));
    let source: Pick<Incoming, 'file' | 'ready' | 'index'> = incoming;
    if (src.endsWith('.gif')) {
        await incoming.complete;
        const file = await gifToVideo(incoming.file, signal);
        source = { file, ready: async () => undefined, index: async () => undefined };
    }
    const decoded = await decodeSamples(source, signal, report);
    await incoming.complete;
    const blob = new Blob([source.file], { type: 'video/mp4' });
    const url = URL.createObjectURL(blob);
    let video: HTMLVideoElement | undefined;
    try {
        let samples: Samples;
        if (decoded) {
            samples = { url, blob, ...decoded };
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
            samples = { url, blob, images, video };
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

export interface Match {
    /** Calage, passage par passage ; null s'il n'est pas sûr. */
    pieces: Piece[] | null;
    /** Images par seconde des deux vidéos, si on les a toutes lues. */
    fps?: Rates | undefined;
    /** Les deux vidéos déjà téléchargées, à lire directement. */
    sources: [string, string];
}

export async function matchClips(srcA: string, srcB: string, signal: AbortSignal, onProgress: (progress: MatchProgress) => void): Promise<Match> {
    const { a, b } = await readBoth(srcA, srcB, signal, onProgress);
    const pieces = await findPieces(a, b, signal, onProgress).catch(() => null);
    return { pieces, sources: [a.url, b.url], ...(a.film && b.film && { fps: [fpsOf(a.film), fpsOf(b.film)] }) };
}

/** Cadence la plus courante : une image tenue plus longtemps ne doit pas la fausser. */
function fpsOf({ starts }: Film): number {
    const gaps = starts.slice(1).map((start, index) => start - starts[index]!).sort((x, y) => x - y);
    return 1 / (gaps[gaps.length >> 1] || FRAME);
}

export interface FoundStill {
    /** Milieu de l'image la plus ressemblante, en secondes ; null si aucune ne convient. */
    time: number | null;
    /** Assez ressemblante pour l'affirmer. */
    sure: boolean;
    /** Partie du dessin visible à l'écran ; null quand elle n'est pas assez claire. */
    framing: Framing | null;
    /** Format de la vidéo et du dessin : largeur sur hauteur. */
    ratio: number;
    sheet: number;
    /** La vidéo déjà téléchargée. */
    source: string;
}

/** Mesurés sur 33 dessins : au-dessus du premier, presque toujours la bonne image ; au-dessous du second, rarement. */
const SURE_STILL = 0.33;
const LIKELY_STILL = 0.25;

async function openImage(src: string): Promise<HTMLImageElement> {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
}

/** Cherche l'image de la vidéo qui va avec un dessin fixe. */
export async function matchStill(src: string, stillSrc: string, signal: AbortSignal, onProgress: (progress: MatchProgress) => void): Promise<FoundStill> {
    const side: SideProgress = { ...NOT_STARTED };
    const [samples, image] = await Promise.all([
        readSamples(src, signal, (change, picture) => {
            Object.assign(side, change);
            onProgress({
                percent: Math.min(1, side.loaded) * LOADING + (side.total ? side.read / side.total : 0) * READING,
                received: side.received, size: side.size, read: side.read, total: side.total,
                side: 0, single: true, ...(picture && { picture }), blocked: Boolean(side.blocked),
            });
        }),
        openImage(stillSrc),
    ]);
    const images = allFrames(samples);
    const ratio = ratioOf(images[0]!);
    const still = createShrinker(image.naturalWidth, image.naturalHeight)(image);
    const pool = createPool(signal);
    try {
        const { located } = await pool.run({ images, framing: { kind: 'whole', zoom: 1, dx: 0, dy: 0 }, ratio, still });
        const likely = located && located.gain >= LIKELY_STILL;
        return {
            time: located ? FRAME / 2 + located.index * (samples.between ? FRAME : STEP) : null,
            sure: Boolean(located && located.gain >= SURE_STILL),
            framing: likely ? located.framing : null,
            ratio, sheet: image.naturalWidth / image.naturalHeight, source: samples.url,
        };
    } finally {
        pool.close();
    }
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
    const pool = createPool(signal);
    try {
        return await findWith(pool.run, a, b, signal, onProgress);
    } finally {
        pool.close();
    }
}

async function findWith(run: ReturnType<typeof createPool>['run'], a: Samples, b: Samples, signal: AbortSignal, onProgress: (progress: MatchProgress) => void): Promise<Piece[] | null> {
    if (Math.min(a.images.length, b.images.length) < MIN_OVERLAP) return null;

    const ratio = ratioOf(a.images[0]!);
    const { features: featuresA } = await run({ images: a.images, framing: { kind: 'whole', zoom: 1, dx: 0, dy: 0 }, ratio });
    const total = a.images.length + b.images.length;
    const advance = (percent: number) => onProgress({ percent, received: 0, size: 0, read: total, total, side: 0 });
    const framings = likelyFramings(ratioOf(b.images[0]!), ratio);
    const tables: Table[] = [];
    let plain: Float32Array[] = [];
    /** Décalage unique, s'il y en a un qui convient à toute la vidéo. */
    let single: Shot | null = null;
    let compared = 0;
    const answers = await Promise.all(framings.map(async framing => {
        const answer = await run({ images: b.images, framing, ratio, against: featuresA });
        advance(LOADING + READING + (++compared / framings.length) * COMPARING);
        return answer;
    }));
    for (const [index, framing] of framings.entries()) {
        const { features: featuresB, found } = answers[index]!;
        const { shift, sure, table } = found!;
        if (index === 0) plain = featuresB;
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
            const { features: featuresB, found } = await run({ images: b.images, framing: exact, ratio, against: featuresA });
            const { table } = found!;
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
            passages.push({ first: shot.first * 2, last: shot.last * 2 + 1, shift: Math.round(offset / FRAME), zoom: shot.zoom });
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
        if (a.film && b.film) {
            const pieces = await exactPoses(exact, a.film, b.film, framings, ratio, { describe: run, score: run });
            if (pieces.length) return pieces;
        }
        return joinPieces(exact.map(({ first, last, shift, strayStart, strayEnd }) => {
            const piece: Piece = { from: first * FRAME, to: (last + 1) * FRAME, offset: shift * FRAME };
            if (strayStart) piece.earliest = (first + shift + 1.5) * FRAME;
            if (strayEnd) piece.latest = (last + shift - 0.5) * FRAME;
            return piece;
        }));
    }
    if (!single) {
        // Rien de sûr sur la durée : on cherche encore plan par plan.
        const pieces = a.film && b.film ? await exactPoses([], a.film, b.film, framings, ratio, { describe: run, score: run }) : [];
        return pieces.length ? pieces : null;
    }
    const offset = await refine(featuresA, b, single, framings[single.zoom]!, ratio, signal);
    if (a.film && b.film) {
        const whole: Passage = { first: single.first * 2, last: single.last * 2 + 1, shift: Math.round(offset / FRAME), zoom: single.zoom };
        const pieces = await exactPoses([whole], a.film, b.film, framings, ratio, { describe: run, score: run });
        if (pieces.length) return pieces;
    }
    return [{ from: 0, to: Infinity, offset }];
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
