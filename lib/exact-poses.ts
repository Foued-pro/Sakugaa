/** Passe des passages trouvés par la recherche aux dessins exacts, image par image. */
import { FRAME, type Passage } from '@/lib/exact-edges';
import type { Framing, Gray } from '@/lib/framing';
import type { Piece } from '@/lib/pieces';
import { bestOf, cutsOf, followPoses, motionOf, REACH, resemblance, slidesOf, wholeFraming, type DescribeJob, type Pose, type ScoreJob } from '@/lib/poses';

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
/** Note moyenne d'un plan : au-dessous de la première, il n'a pas de dessin ; un plan voisin du passage doit dépasser la seconde. */
const ABSENT = 0.2;
const PRESENT = 0.3;
/** Images de chaque côté qui donnent le rythme du moment. */
const PACE = 12;
/** Écart toléré, en images : 24 et 30 images par seconde ne tombent pas juste. */
const EXACT = 0.9;
/** Part des images au rythme exact : au moins 0,6 quand les dessins suivent l'animation, au plus 0,35 quand chacun est tenu à peu près. */
const IN_STEP = 0.5;
/** Dessins tenus à peu près : durée qu'une pose peut garder en plus de celle de son dessin. */
const LONGER = 12;
const NEIGHBOURS = 6;
/** Une ou deux images floues au milieu d'une suite sûre en font partie. */
const SHORT = 3;
/** Trou plus long : ce n'est plus un simple doute. */
const MAX_GAP = 30;
/** Temps qui peut manquer aux dessins, en images, avant de dire que certains n'existent pas. */
const MISSING = 2.5;
/** Image tenue : presque identique à la précédente. */
const HELD = 0.97;

/** Plans plus courts : trop peu d'images pour les reconnaître. */
const MIN_SHOT = 4;
/** Plus court, un morceau mal noté ne prouve rien. */
const MIN_SPAN = 8;

interface Found {
    /** Dessin de chaque image de « a » ; -1 quand il n'existe pas. */
    drawings: number[];
    /** Note moyenne de tout le passage. */
    score: number;
}

async function drawingsOf({ first, middle, min, max, zoom }: Stretch, a: Film, b: Film, framings: Framing[], ratio: number, run: Run, floor = ABSENT): Promise<Found> {
    const [lowest, highest] = [Math.max(0, Math.min(min, ...middle) - REACH), Math.min(b.images.length - 1, Math.max(max, ...middle) + REACH)];
    const describe = async (images: Gray[], framing: Framing, drawn: boolean) =>
        (await Promise.all(chunks(images, CHUNK).map(part => run.describe({ kind: 'describe', images: part, framing, ratio, drawn })))).flat();
    const [wholeA, wholeB] = await Promise.all([
        describe(a.images.slice(first, first + middle.length), wholeFraming, false),
        describe(b.images.slice(lowest, highest + 1), framings[zoom]!, true),
    ]);
    const cutsA = cutsOf(wholeA);
    const cutsB = cutsOf(wholeB);
    const [movingA, movingB] = [motionOf(wholeA, cutsA), motionOf(wholeB, cutsB)];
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
    if (!path.length) return { drawings: middle.map(() => -1), score: 0 };

    const usual = path.map(pose => pose.score).sort((x, y) => x - y)[path.length >> 1]!;
    const averageOf = (poses: Pose[]) => poses.reduce((sum, pose) => sum + pose.score, 0) / Math.max(1, poses.length);
    const weak = (starts: number[], least: number) => starts.flatMap((start, at) => {
        const own = path.slice(start, starts[at + 1]);
        return own.map(() => own.length >= least && averageOf(own) < floor);
    });
    const cutOf = (index: number) => cutsB.some(cut => path[index - 1]!.index < cut && cut <= path[index]!.index);
    // Plans de l'animation, puis morceaux où les dessins changent de plan à leur tour.
    const [byShot, bySpan] = [weak(shots, MIN_SHOT), weak(every.filter(index => !index || fresh[index] || cutOf(index)), MIN_SPAN)];
    const absent = every.map(index => byShot[index]! || bySpan[index]!);
    const ahead = path.map((pose, index) => (a.starts[first + index]! - b.starts[lowest + pose.index]!) / FRAME);
    const inStep = ahead.filter((value, index) => {
        const around = ahead.slice(Math.max(0, index - PACE), index + PACE + 1).sort((x, y) => x - y);
        return Math.abs(value - around[around.length >> 1]!) < EXACT;
    }).length >= path.length * IN_STEP;
    /** Les dessins ne suivent pas le rythme exact : une pose intermédiaire n'est pas absente, le dessin est seulement tenu. */
    const same = (x: number, y: number) => resemblance(wholeB[x]!, wholeB[y]!) > SAME_DRAWING;
    const roomy = path.map((pose, index) => {
        if (inStep) return false;
        let [from, to, start, end] = [pose.index, pose.index, index, index];
        while (from > 0 && same(from - 1, pose.index)) from--;
        while (to + 1 < wholeB.length && same(to + 1, pose.index)) to++;
        while (start > 0 && path[start - 1]!.index >= from) start--;
        while (end + 1 < path.length && path[end + 1]!.index <= to) end++;
        const lasting = b.starts[lowest + to + 1]! - b.starts[lowest + from]!;
        return a.starts[first + end + 1]! - a.starts[first + start]! <= lasting + LONGER * FRAME;
    });
    const poor = (index: number) => !roomy[index] && path[index]!.score < usual * POOR;
    const taken = path.map((pose, index) => {
        if (roomy[index]) return false;
        for (let other = Math.max(0, index - NEIGHBOURS); other <= Math.min(path.length - 1, index + NEIGHBOURS); other++) {
            const rival = path[other]!;
            if (rival.score - pose.score <= CLEARLY) continue;
            // Deux poses pour un même dessin : il va à celle qui lui ressemble le plus.
            if (rival.index !== pose.index && resemblance(wholeB[rival.index]!, wholeB[pose.index]!) <= SAME_DRAWING) continue;
            if (resemblance(movingA[index]!, movingA[other]!) < SAME_POSE) return true;
        }
        return false;
    });
    const result = path.map((pose, index) => (absent[index] || taken[index] || poor(index) ? -1 : pose.index + lowest));
    for (let start = 1; start < result.length; start++) {
        if (result[start]! >= 0 || result[start - 1]! < 0) continue;
        let end = start;
        while (end < result.length && result[end]! < 0) end++;
        const run = every.slice(start, end);
        const sure = end < result.length && run.length <= SHORT && !run.some(index => absent[index] || taken[index])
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
    // Un doute au milieu d'une suite : si les dessins ont passé autant de temps que l'animation, rien ne manque.
    for (let start = 1; start < result.length; start++) {
        if (result[start]! >= 0 || result[start - 1]! < 0) continue;
        let end = start;
        while (end < result.length && result[end]! < 0) end++;
        if (end < result.length && end - start <= MAX_GAP && !absent.slice(start, end).some(Boolean)) {
            const [before, after] = [result[start - 1]!, result[end]!];
            const [from, to] = [middleOf(a, first + start - 1), middleOf(a, first + end)];
            const [fromB, toB] = [middleOf(b, before), middleOf(b, after)];
            const missing = (to - from - (toB - fromB)) / FRAME;
            if (missing <= MISSING) for (let index = start; index < end; index++) {
                const place = imageAt(b, fromB + ((middleOf(a, first + index) - from) / (to - from)) * (toB - fromB));
                // Au même rythme, l'image du même instant ; sinon la plus ressemblante.
                result[index] = missing >= -MISSING ? place : Math.min(after, Math.max(before, path[index]!.index + lowest));
            }
        }
        start = end;
    }
    // Quelques images seules entre deux trous ne feraient que clignoter.
    for (let start = 0; start < result.length; start++) {
        if (result[start]! < 0) continue;
        let end = start;
        while (end < result.length && result[end]! >= 0) end++;
        if (end - start < MIN_SHOT && result.length > MIN_SPAN && (start > 0 || end < result.length)) result.fill(-1, start, end);
        start = end;
    }
    return { drawings: result, score: averageOf(path) };
}

/** Un plan voisin doit avancer dans les dessins : le même dessin ne sert pas à tous les plans d'à côté. */
const MIN_ADVANCE = 0.3;
const advances = (drawings: number[], a: Film, b: Film) => {
    const own = drawings.filter(index => index >= 0);
    return own.length > 0 && (b.starts[Math.max(...own) + 1]! - b.starts[Math.min(...own)]!) / (own.length * (a.starts.at(-1)! - a.starts[0]!) / a.images.length) >= MIN_ADVANCE;
};
/** Deux plans voisins qui commencent ensemble et durent pareil vont ensemble, même presque vides. */
const TWIN = 0.12;
const MIN_TWIN = 16;
const TWIN_SLACK = 3;
/** Images regardées d'un coup à la recherche du prochain changement de plan. */
const LOOK = 240;

interface Limits { /** Images libres dans « a », puis dans « b », bornes comprises. */ a: [number, number]; b: [number, number] }

/** Plans voisins que la première recherche a ratés : tant que chacun a ses dessins juste à côté, on continue. */
async function neighboursOf(from: { image: number; drawing: number }, direction: 1 | -1, limits: Limits, zoom: number, cutsA: number[], cutsB: number[], a: Film, b: Film, framings: Framing[], ratio: number, run: Run): Promise<{ first: number; drawings: number[] }[]> {
    const found: { first: number; drawings: number[] }[] = [];
    let { image, drawing } = from;
    for (;;) {
        const room = direction > 0 ? limits.a[1] - image : image - limits.a[0];
        const left = direction > 0 ? limits.b[1] - drawing : drawing - limits.b[0];
        if (room < MIN_SHOT || left < MIN_SHOT) return found;
        const [low, high] = direction > 0
            ? [image + 1, Math.min(limits.a[1], image + LOOK, (cutsA.find(cut => cut > image + MIN_SHOT) ?? Infinity) - 1)]
            : [Math.max(limits.a[0], image - LOOK, cutsA.findLast(cut => cut <= image - MIN_SHOT) ?? 0), image - 1];
        // Plan suivant des dessins, s'il commence juste là.
        const edges = [0, ...cutsB, b.images.length];
        const twin = edges.slice(0, -1).map((start, at) => ({ start, end: edges[at + 1]! - 1 })).find(({ start, end }) =>
            start >= limits.b[0] && end <= limits.b[1] && Math.abs(direction > 0 ? start - drawing - 1 : drawing - 1 - end) <= TWIN_SLACK);
        const lasting = (film: Film, from: number, to: number) => (film.starts[to + 1]! - film.starts[from]!) / FRAME;
        const twins = twin && high - low + 1 >= MIN_TWIN && Math.abs(lasting(a, low, high) - lasting(b, twin.start, twin.end)) <= TWIN_SLACK;
        const offset = middleOf(b, drawing) - middleOf(a, image);
        const middle: number[] = [];
        let first = low;
        for (let index = low; index <= high; index++) {
            const place = imageAt(b, middleOf(a, index) + offset);
            // Au-delà, il n'y a plus de dessins libres.
            if (place < limits.b[0] - REACH || place > limits.b[1] + REACH) { if (!middle.length) first = index + 1; continue; }
            middle.push(Math.min(limits.b[1], Math.max(limits.b[0], place)));
        }
        if (middle.length < MIN_SHOT) return found;
        const [min, max] = direction > 0 ? [drawing, limits.b[1]] : [limits.b[0], drawing];
        const { drawings, score } = await drawingsOf({ first, middle, min, max, zoom }, a, b, framings, ratio, run, twins ? TWIN : ABSENT);
        const last = direction > 0 ? drawings.findLastIndex(index => index >= 0) : drawings.findIndex(index => index >= 0);
        if (score < (twins ? TWIN : PRESENT) || last < 0 || !advances(drawings, a, b)) return found;
        found.push({ first, drawings });
        [image, drawing] = [first + last, drawings[last]!];
        // Une fin de plan sans dessin : la suite n'est plus juste à côté.
        if (image !== (direction > 0 ? high : low)) return found;
    }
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

interface Part { first: number; drawings: number[]; zoom: number; score?: number }

/** Trou trop court pour être jugé : s'il dure pareil des deux côtés, les dessins continuent. */
const SHORT_GAP = 12;

function fillShortGaps(drawings: number[], a: Film, b: Film) {
    for (let start = 1; start < drawings.length; start++) {
        if (drawings[start]! >= 0 || drawings[start - 1]! < 0) continue;
        let end = start;
        while (end < drawings.length && drawings[end]! < 0) end++;
        if (end < drawings.length && end - start <= SHORT_GAP) {
            const [from, to] = [middleOf(a, start - 1), middleOf(a, end)];
            const [fromB, toB] = [middleOf(b, drawings[start - 1]!), middleOf(b, drawings[end]!)];
            if (Math.abs(to - from - (toB - fromB)) <= MISSING * FRAME) {
                for (let index = start; index < end; index++) drawings[index] = imageAt(b, fromB + ((middleOf(a, index) - from) / (to - from)) * (toB - fromB));
            }
        }
        start = end;
    }
}

/** Passage douteux : gardé seulement si presque aucun de ses dessins n'a servi ailleurs. */
const DOUBTFUL = 0.28;
const SHARED = 0.25;

/** Plan seul retrouvé loin des autres : il doit être plus long et plus ressemblant. */
const MIN_LONE = 12;
const LONE = 0.35;
/** Images de chaque plan comparées d'abord, puis nombre de paires de plans essayées. */
const GLANCES = [3, 9, 18];
const MAX_PAIRS = 160;

/** Plans encore libres des deux côtés, comparés deux à deux : les dessins s'attardent ou sautent parfois des plans entiers. */
async function loneShots(limits: Limits, cutsA: number[], cutsB: number[], zoom: number, a: Film, b: Film, framings: Framing[], ratio: number, run: Run, wholes: [Float32Array[], Float32Array[]], moving: [Float32Array[], Float32Array[]]): Promise<Part[]> {
    const shotsIn = ([from, to]: [number, number], cuts: number[]) => {
        const starts = [from, ...cuts.filter(cut => cut > from && cut <= to)];
        return starts.map((start, at) => ({ start, end: (starts[at + 1] ?? to + 1) - 1 })).filter(({ start, end }) => end - start + 1 >= MIN_LONE);
    };
    const [shotsA, shotsB] = [shotsIn(limits.a, cutsA), shotsIn(limits.b, cutsB)];
    const pairs = shotsA.flatMap((own, i) => shotsB.map((other, j) => ({ i, j, own, other, value: 0 })))
        .sort((x, y) => Math.abs(x.i - x.j) - Math.abs(y.i - y.j)).slice(0, MAX_PAIRS);
    await Promise.all(shotsB.map(async (other, j) => {
        const mine = pairs.filter(pair => pair.j === j);
        if (!mine.length) return;
        const [from, to] = [Math.max(0, other.start - REACH), Math.min(b.images.length, other.start + GLANCES.at(-1)! + REACH + 1)];
        const picks = mine.flatMap(({ own }) => GLANCES.map(step => Math.min(step, own.end - own.start, other.end - other.start)).map(step => ({ image: own.start + step, place: other.start + step - from })));
        const scores = await run.score({
            kind: 'score',
            a: [picks.map(({ image }) => wholes[0][image]!), picks.map(({ image }) => moving[0][image]!)],
            b: [wholes[1].slice(from, to), moving[1].slice(from, to)],
            middle: picks.map(({ place }) => place),
        });
        bestOf(scores, GLANCES.length).forEach((value, at) => { mine[at]!.value = value; });
    }));
    // Meilleure suite de paires, toujours dans l'ordre des deux vidéos.
    const worth = pairs.filter(pair => pair.value >= PRESENT).sort((x, y) => x.i - y.i || x.j - y.j);
    const chains: { total: number; list: typeof pairs }[] = [];
    for (const pair of worth) {
        const before = chains.filter(({ list }) => list.at(-1)!.i < pair.i && list.at(-1)!.j < pair.j).reduce<{ total: number; list: typeof pairs }>((top, chain) => (chain.total > top.total ? chain : top), { total: 0, list: [] });
        chains.push({ total: before.total + pair.value, list: [...before.list, pair] });
    }
    const best = chains.reduce<typeof chains[number] | null>((top, chain) => (top && top.total >= chain.total ? top : chain), null);
    const parts: Part[] = [];
    for (const { own, other } of best?.list ?? []) {
        const offset = middleOf(b, other.start) - middleOf(a, own.start);
        const middle: number[] = [];
        for (let index = own.start; index <= own.end; index++) {
            const place = imageAt(b, middleOf(a, index) + offset);
            if (place > other.end + REACH) break;
            middle.push(Math.min(other.end, place));
        }
        const { drawings, score } = await drawingsOf({ first: own.start, middle, min: other.start, max: other.end, zoom }, a, b, framings, ratio, run);
        const part = partOf(own.start, drawings, zoom);
        if (score >= LONE && part && advances(drawings, a, b)) parts.push(part);
    }
    return parts;
}

/** Passage sans les images du début et de la fin qui n'ont pas de dessin. */
function partOf(first: number, drawings: number[], zoom: number): Part | null {
    const [start, end] = [drawings.findIndex(index => index >= 0), drawings.findLastIndex(index => index >= 0)];
    return start < 0 ? null : { first: first + start, drawings: drawings.slice(start, end + 1), zoom };
}

export async function exactPoses(passages: Passage[], a: Film, b: Film, framings: Framing[], ratio: number, run: Run): Promise<Piece[]> {
    const all: Part[] = [];
    for (const stretch of stretchesOf(passages, a, b)) {
        const { drawings, score } = await drawingsOf(stretch, a, b, framings, ratio, run);
        const part = partOf(stretch.first, drawings, stretch.zoom);
        if (part) all.push({ ...part, score });
    }
    const found = all.filter(({ score }) => score! >= DOUBTFUL);
    const zoom = found[0]?.zoom ?? 0;
    const describe = async (images: Gray[], framing: Framing, drawn: boolean) =>
        (await Promise.all(chunks(images, CHUNK).map(part => run.describe({ kind: 'describe', images: part, framing, ratio, drawn })))).flat();
    const wholes: [Float32Array[], Float32Array[]] = await Promise.all([describe(a.images, wholeFraming, false), describe(b.images, framings[zoom]!, true)]);
    const [cutsA, cutsB] = [cutsOf(wholes[0]), cutsOf(wholes[1])];
    const moving: [Float32Array[], Float32Array[]] = [motionOf(wholes[0], cutsA), motionOf(wholes[1], cutsB)];
    const parts: Part[] = [];
    for (let at = 0; at <= found.length; at++) {
        const [before, after] = [found[at - 1], found[at]];
        const endB = before ? Math.max(...before.drawings) : -1;
        const nextB = after?.drawings.find(index => index >= 0) ?? b.images.length;
        // Les plans des dessins déjà entamés sont aux passages qui les montrent.
        const limits: Limits = {
            a: [before ? before.first + before.drawings.length : 0, (after?.first ?? a.images.length) - 1],
            b: [before ? cutsB.find(cut => cut > endB) ?? b.images.length : 0, (after ? cutsB.findLast(cut => cut <= nextB) ?? 0 : nextB) - 1],
        };
        if (limits.a[1] - limits.a[0] >= MIN_LONE && limits.b[1] - limits.b[0] >= MIN_LONE) parts.push(...await loneShots(limits, cutsA, cutsB, zoom, a, b, framings, ratio, run, wholes, moving));
        if (after) parts.push(after);
    }
    const result = a.images.map(() => -1);
    let [doneA, doneB] = [-1, -1];
    const shown = new Set<number>();
    const add = ({ first, drawings }: { first: number; drawings: number[] }) => {
        for (const index of drawings) shown.add(index);
        drawings.forEach((drawing, index) => { result[first + index] = drawing; });
        doneA = first + drawings.length - 1;
        doneB = drawings.findLast(index => index >= 0) ?? doneB;
    };
    for (const [at, part] of parts.entries()) {
        const before = { image: part.first, drawing: part.drawings[0]! };
        const earlier = await neighboursOf(before, -1, { a: [doneA + 1, part.first - 1], b: [doneB + 1, before.drawing] }, part.zoom, cutsA, cutsB, a, b, framings, ratio, run);
        earlier.reverse().forEach(add);
        add(part);
        const next = parts[at + 1];
        // Le plan des dessins où commence le passage suivant est à lui.
        const taken = next && next.drawings[0]! > doneB ? next.drawings[0]! : b.images.length;
        const shot = next ? cutsB.findLast(cut => cut <= taken) ?? 0 : taken;
        const limits: Limits = { a: [doneA + 1, next ? next.first - 1 : a.images.length - 1], b: [doneB, (shot > doneB ? shot : taken) - 1] };
        const later = await neighboursOf({ image: doneA, drawing: doneB }, 1, limits, part.zoom, cutsA, cutsB, a, b, framings, ratio, run);
        later.forEach(add);
    }
    for (const { first, drawings } of all.filter(({ score }) => score! < DOUBTFUL)) {
        const own = [...new Set(drawings.filter(index => index >= 0))];
        if (own.filter(index => shown.has(index)).length > own.length * SHARED || result.slice(first, first + drawings.length).some(index => index >= 0)) continue;
        add({ first, drawings });
    }
    fillShortGaps(result, a, b);
    return piecesOf(0, result, a, b);
}
