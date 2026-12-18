/** Retrouve le nom voulu malgré une faute : « one peice » → « one piece », « rezero » → « re zero ». */

export interface Candidate<T> { key: string; count: number; value: T }
/** Candidats rangés par longueur : on ne compare que ceux de taille proche. */
export type TypoIndex<T> = Map<number, { compact: string; digits: string; candidate: Candidate<T> }[]>;

/** En dessous, une lettre de différence donne un autre mot. */
const MIN_LENGTH = 5;
/** Un nom presque jamais utilisé est plus souvent un hasard que le mot cherché. */
const MIN_COUNT = 5;
/** Mot court : une lettre change vite le sens (« sasuke » n'est pas « yasuke »), donc même début et nom connu. */
const SHORT = 8;
const SHORT_MIN_COUNT = 100;

// Les espaces ne comptent pas : « dragonball » et « dragon ball » sont le même nom.
const compactOf = (key: string) => key.replace(/ /g, '');
const digitsOf = (key: string) => key.replace(/[^\p{N}]+/gu, ' ').trim();
const allowed = (length: number) => length < MIN_LENGTH ? 0 : length < SHORT ? 1 : 2;

export function buildTypoIndex<T>(candidates: Iterable<Candidate<T>>): TypoIndex<T> {
    const index: TypoIndex<T> = new Map();
    for (const candidate of candidates) {
        const compact = compactOf(candidate.key);
        if (compact.length < 4 || candidate.count < MIN_COUNT) continue;
        const list = index.get(compact.length) ?? [];
        list.push({ compact, digits: digitsOf(candidate.key), candidate });
        index.set(compact.length, list);
    }
    return index;
}

/** Nombre de fautes entre deux mots (lettre en trop, oubliée, changée, ou deux lettres inversées) ; s'arrête après « max ». */
export function distance(a: string, b: string, max: number): number {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let before: number[] = [];
    let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const row = [i];
        let best = i;
        for (let j = 1; j <= b.length; j++) {
            let value = Math.min(previous[j]! + 1, row[j - 1]! + 1, previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) value = Math.min(value, before[j - 2]! + 1);
            row.push(value);
            if (value < best) best = value;
        }
        if (best > max) return max + 1;
        before = previous;
        previous = row;
    }
    return previous[b.length]!;
}

/** Noms les plus proches : d'abord le moins de fautes, puis la même première lettre, puis le plus de clips. */
export function closest<T>(index: TypoIndex<T>, key: string, limit = 1, ok: (value: T) => boolean = () => true, most = 2): T[] {
    const compact = compactOf(key);
    if (compact.length < 4) return [];
    const max = Math.min(most, allowed(compact.length));
    const digits = digitsOf(key);
    const found = new Map<T, { errors: number; start: number; count: number }>();
    for (let length = compact.length - max; length <= compact.length + max; length++) {
        for (const item of index.get(length) ?? []) {
            // « saison 2 » n'est pas une faute pour « saison 3 ».
            if (item.digits !== digits || !ok(item.candidate.value)) continue;
            const errors = distance(compact, item.compact, max);
            if (errors > max) continue;
            if (errors && compact.length < SHORT && (item.compact[0] !== compact[0] || item.candidate.count < SHORT_MIN_COUNT)) continue;
            const score = { errors, start: item.compact[0] === compact[0] ? 0 : 1, count: item.candidate.count };
            const known = found.get(item.candidate.value);
            if (!known || score.errors < known.errors) found.set(item.candidate.value, score);
        }
    }
    return [...found].sort(([, a], [, b]) => a.errors - b.errors || a.start - b.start || b.count - a.count).slice(0, limit).map(([value]) => value);
}
