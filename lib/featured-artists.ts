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

/** yutaka_nakamura → /artists/yutaka-nakamura ; un tag spécial est gardé tel quel. */
export function artistHref(tag: string): string {
    const simple = /^[a-z0-9]+(_[a-z0-9]+)+$/.test(tag);
    return `/artists/${encodeURIComponent(simple ? tag.replace(/_/g, '-') : tag)}`;
}

export function slugToTag(slug: string): string {
    const simple = /^[a-z0-9]+(-[a-z0-9]+)+$/i.test(slug);
    return simple ? slug.toLowerCase().replace(/-/g, '_') : slug;
}
