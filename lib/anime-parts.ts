/**
 * Saisons, films et suites d'un anime (public/anime-parts.json, écrit par scripts/anime-parts.ts).
 * Une partie se cherche par son étiquette (« chainsaw_man_reze-hen »), ou par l'anime et une
 * saison lue dans la source des clips (« my_hero_academia season:2 »).
 */
import { animeHref } from '@/lib/featured-artists';
import { isSeasonTag } from '@/lib/season';

export type AnimePart = [query: string, label: string, count: number];
export type AnimeParts = Record<string, AnimePart[]>;
export interface Family { root: string; parts: AnimePart[] }

const animeOf = (query: string) => query.split(' ')[0]!;

const families = new WeakMap<AnimeParts, Map<string, Family>>();
/** Famille de chaque étiquette. Celle qu'elle résume d'abord, sinon la plus précise qui la contient. */
function familyMap(data: AnimeParts): Map<string, Family> {
    const known = families.get(data);
    if (known) return known;
    const map = new Map<string, Family>();
    const size = ({ parts }: Family) => parts.reduce((sum, [, , count]) => sum + count, 0);
    for (const [root, parts] of Object.entries(data)) {
        const family = { root, parts };
        for (const tag of new Set(parts.map(([query]) => animeOf(query)))) {
            const other = map.get(tag);
            if (!other || size(family) < size(other)) map.set(tag, family);
        }
    }
    for (const [root, parts] of Object.entries(data)) map.set(root, { root, parts });
    families.set(data, map);
    return map;
}

export const familyOf = (data: AnimeParts, tag: string): Family | undefined => familyMap(data).get(tag);

/** Numéro de saison d'une partie : « Season 4 (Final) » → 4. */
export const seasonNumber = ([, label]: AnimePart) => Number(/^Season (\d+)/.exec(label)?.[1] ?? 0);

/** Partie affichée par ces étiquettes. */
export const currentPart = (family: Family, tag: string, tags: string[]): string => [tag, ...tags.filter(isSeasonTag)].join(' ');

/** Page d'une partie : sa propre page d'anime, ou celle de l'anime limitée à une saison. */
export function partHref(query: string, keep: Record<string, string> = {}): string {
    const [anime, season] = query.split(' ');
    const params = new URLSearchParams({ ...keep, ...(season && { tags: [season, keep.tags].filter(Boolean).join(' ') }) }).toString();
    return animeHref(anime!) + (params ? `?${params}` : '');
}
