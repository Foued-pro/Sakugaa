import { prettyTag } from '@/lib/pretty-tag';

export interface FeaturedArtist {
    slug: string;
    tag: string;
    name: string;
    style: string;
}

export const FEATURED_ARTISTS: FeaturedArtist[] = [
    { slug: "yutaka-nakamura", tag: "yutaka_nakamura", name: "Yutaka Nakamura", style: "Impact Frames, Cubes" },
    { slug: "hiroyuki-imaishi", tag: "hiroyuki_imaishi", name: "Hiroyuki Imaishi", style: "Dynamic, Drill" },
    { slug: "megumi-ishitani", tag: "megumi_ishitani", name: "Megumi Ishitani", style: "Composition, Lighting" },
    { slug: "arifumi-imai", tag: "arifumi_imai", name: "Arifumi Imai", style: "3D Camera, Acrobatic" },
];

/** yutaka_nakamura → yutaka-nakamura ; un tag spécial est gardé tel quel. */
function tagSlug(tag: string): string {
    const simple = /^[a-z0-9]+(_[a-z0-9]+)*$/.test(tag) && !tag.includes('-');
    return encodeURIComponent(simple ? tag.replace(/_/g, '-') : tag);
}

export function artistHref(tag: string): string {
    return `/artists/${tagSlug(tag)}`;
}

/** black_clover → /anime/black-clover */
export function animeHref(tag: string): string {
    return `/anime/${tagSlug(tag)}`;
}

/** black_clover → Black Clover. « _series » (toute la franchise) reste affiché : la série seule a souvent sa propre étiquette. */
export function animeName(tag: string): string {
    return prettyTag(tag);
}
