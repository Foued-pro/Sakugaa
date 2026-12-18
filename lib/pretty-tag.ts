import SHORT from '@/data/short-titles.json';

/** « clevatess_ii » → Clevatess II. Sans « vi », qui est aussi un prénom. */
const ROMAN = /\b(ii|iii|iv|vii|viii|ix)\b/g;

/** yutaka_nakamura → Yutaka Nakamura, fate/grand_order → Fate/Grand Order */
function capitals(tag: string): string {
    return tag.replace(/^season:/, 'season ').replace(/_/g, ' ').replace(ROMAN, number => number.toUpperCase()).replace(/(^|[\s(/\-])(\p{L})/gu, (_, sep: string, c: string) => sep + c.toUpperCase());
}

/** Jusqu'à cette longueur, un titre complet se lit bien ; seules ses saisons et ses films sont raccourcis. */
const READABLE = 25;
// Le début le plus précis d'abord : « mushoku_tensei_ii… » avant « mushoku_tensei… ».
const STARTS = Object.entries(SHORT as Record<string, string>).sort(([a], [b]) => b.length - a.length);

/**
 * Nom court d'un anime au titre trop long (data/short-titles.json), saison ou film compris :
 * « seishun_buta_yarou_wa_bunny_girl_senpai… » → Bunny Girl Senpai, « re:_zero_kara…_season_3 » → Re:Zero Season 3.
 */
export function shortTitle(tag: string): string | null {
    const name = tag.replace(/_series$/, '');
    const start = STARTS.find(([key]) => name.startsWith(key) && !/^[\p{L}\p{N}]/u.test(name.slice(key.length)));
    if (!start) return null;
    const rest = name.slice(start[0].length);
    // « Series » reste : la franchise et sa première saison ont chacune leur étiquette.
    const series = name === tag ? '' : ' Series';
    if (!rest) return name.length > READABLE ? start[1] + series : null;
    return start[1] + (rest.startsWith(':') && !start[1].includes(':') ? ': ' : ' ') + capitals(rest.replace(/^[:_\s]+/, '')) + series;
}

/** Nom affiché d'une étiquette. */
export const prettyTag = (tag: string): string => shortTitle(tag) ?? capitals(tag);

/** Titre complet, quand le nom affiché est raccourci. */
export const fullTitle = (tag: string): string | null => shortTitle(tag) && capitals(tag.replace(/_series$/, ''));
