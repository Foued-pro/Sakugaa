/** « clevatess_ii » → Clevatess II. Sans « vi », qui est aussi un prénom. */
const ROMAN = /\b(ii|iii|iv|vii|viii|ix)\b/g;

/** yutaka_nakamura → Yutaka Nakamura, fate/grand_order → Fate/Grand Order */
export function prettyTag(tag: string): string {
    return tag.replace(/^season:/, 'season ').replace(/_/g, ' ').replace(ROMAN, number => number.toUpperCase()).replace(/(^|[\s(/\-])(\p{L})/gu, (_, sep: string, c: string) => sep + c.toUpperCase());
}
