/** yutaka_nakamura → Yutaka Nakamura */
export function prettyTag(tag: string): string {
    return tag.replace(/^season:/, 'season ').replace(/_/g, ' ').replace(/(^|[\s(\-])(\p{L})/gu, (_, sep: string, c: string) => sep + c.toUpperCase());
}
