/**
 * Suggestions des barres de recherche, côté navigateur. L'index (public/search-index.json,
 * écrit par scripts/fetch-tags.ts) donne pour chaque étiquette son genre et son nombre de
 * clips, triées du plus au moins de clips, plus les synonymes de Sakugabooru.
 */

export type TagKind = 'a' | 's' | 't';

export const KIND_LABEL: Record<TagKind, string> = { a: 'Animator', s: 'Anime', t: 'Tag' };

export interface Suggestion {
    name: string;
    kind: TagKind;
    count: number;
    /** Synonyme tapé, quand la suggestion vient de lui (« car » pour « vehicle »). */
    via?: string;
}

interface TagIndex {
    tags: [name: string, kind: TagKind, count: number][];
    aliases: Record<string, string>;
    byName: Map<string, [string, TagKind, number]>;
}

// L'index (200 Ko compressé) n'est téléchargé que si le visiteur utilise une recherche.
let indexPromise: Promise<TagIndex> | null = null;
export function loadTagIndex(): Promise<TagIndex> {
    indexPromise ??= fetch('/search-index.json')
        .then(res => res.ok ? res.json() as Promise<Omit<TagIndex, 'byName'>> : Promise.reject(new Error(String(res.status))))
        .then(index => ({ ...index, byName: new Map(index.tags.map(entry => [entry[0], entry])) }))
        .catch(() => { indexPromise = null; return { tags: [], aliases: {}, byName: new Map() }; });
    return indexPromise;
}

/** « Chainsaw Man » → « chainsaw_man », la forme des étiquettes. */
export function toTag(text: string): string {
    return text.trim().toLowerCase().replace(/\s+/g, '_');
}

/** Étiquettes qui commencent par la saisie, puis synonymes, puis celles qui la contiennent. */
export function suggest(index: TagIndex, text: string, allowed: (name: string, kind: TagKind) => boolean, limit = 8): Suggestion[] {
    const query = toTag(text);
    if (query.length < 2) return [];
    const ok = (entry: [string, TagKind, number] | undefined): entry is [string, TagKind, number] => !!entry && allowed(entry[0], entry[1]);

    const viaAlias = new Map<string, string>();
    for (const [alias, target] of Object.entries(index.aliases)) {
        if (alias.startsWith(query) && ok(index.byName.get(target)) && (!viaAlias.has(target) || alias === query)) viaAlias.set(target, alias);
    }

    // L'index est trié par nombre de clips : on peut s'arrêter aux premiers résultats.
    const starts: string[] = [];
    const contains: string[] = [];
    for (const entry of index.tags) {
        if (!ok(entry)) continue;
        if (entry[0].startsWith(query)) starts.push(entry[0]);
        else if (contains.length < limit && entry[0].includes(query)) contains.push(entry[0]);
        if (starts.length === limit) break;
    }
    const exactAlias = index.aliases[query];
    const names = [...new Set([
        ...(starts[0] === query ? [query] : []),
        ...(exactAlias && ok(index.byName.get(exactAlias)) ? [exactAlias] : []),
        ...starts,
        ...viaAlias.keys(),
        ...contains,
    ])].slice(0, limit);

    return names.map(name => {
        const [, kind, count] = index.byName.get(name)!;
        const via = viaAlias.get(name);
        return { name, kind, count, ...(via && !name.startsWith(query) ? { via } : {}) };
    });
}
