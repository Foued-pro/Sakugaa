/**
 * Une saison d'un anime. Sakugabooru a parfois une étiquette par saison (« jujutsu_kaisen_season_2 »),
 * sinon tout est mélangé et la saison n'est écrite que dans la source du clip : « #014 (S2 #01) ».
 * On cherche alors dans la source, avec notre propre étiquette « season:2 » (voir lib/sakuga.ts).
 */
const PREFIX = 'season:';
const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
const ROMANS = ['i', 'ii', 'iii', 'iv', 'v', 'vi'];
const ASKED = /\b(?:(?:season|saison|s) ?(\d{1,2})|(\d{1,2})(?:st|nd|rd|th) season|(first|second|third|fourth|fifth|sixth|final) season)\b/;

export type Season = number | 'final';

export const seasonTag = (season: number) => `${PREFIX}${season}`;
export const isSeasonTag = (tag: string) => /^season:[1-9]\d?$/.test(tag);
export const seasonOf = (tag: string) => Number(tag.slice(PREFIX.length));

/** « my hero academia s2 » → saison 2, et le reste du texte. */
export function askedSeason(text: string): { season: Season; rest: string } | null {
    const match = ASKED.exec(text);
    if (!match) return null;
    const season = match[3] === 'final' ? 'final' : match[3] ? ORDINALS.indexOf(match[3]) + 1 : Number(match[1] ?? match[2]);
    if (season === 0) return null;
    return { season, rest: text.replace(match[0], ' ').replace(/\s+/g, ' ').trim() };
}

/** Noms possibles de l'étiquette d'une saison chez Sakugabooru. */
export function seasonNames(base: string, season: Season): string[] {
    if (season === 'final') return [`${base}_the_final_season`, `${base}_final_season`, `${base}_final`];
    const suffix = ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[season] ?? 'th';
    const word = ORDINALS[season - 1];
    const roman = ROMANS[season - 1];
    return [
        `${base}_season_${season}`, `${base}_${season}${suffix}_season`,
        ...(word ? [`${base}_${word}_season`, `${base}:_${word}_season`] : []),
        ...(season > 1 ? [`${base}_${season}`, ...(roman ? [`${base}_${roman}`] : [])] : []),
    ];
}

/** Épisode sans saison écrite : « #005 (BD) » oui, « #014 (S2 #01) » et « NCOP14 » non. */
export const isFirstSeason = (source: string) => /^#\d/.test(source) && !/\(S(?!1\b)\d/.test(source);
