/**
 * Accès à l'API Sakugabooru, côté serveur uniquement.
 * Les pages appellent ces fonctions pendant le rendu : le navigateur reçoit
 * directement le HTML rempli, sans aller-retour supplémentaire.
 */
import { cache } from 'react';
import { cachedFetch } from '@/lib/edge-cache';
import { prettyTag } from '@/lib/pretty-tag';
import { frameUrl, imageUrl, videoUrl } from '@/lib/proxy';
import { drawingStage } from '@/lib/stage';
import type { ArtistTag, ClipCardData, ClipDetail, ClipVersion, SakugabooruPost, TagType } from '@/app/type/sakugabooru';

const API = 'https://www.sakugabooru.com';
const HEADERS = { 'User-Agent': 'Sakugaa/1.0 (https://sakugaa.com)' };
const VIDEO_EXTS = new Set(['mp4', 'webm', 'mov']);
const MAX_POSTER_BYTES = 1_500_000;

/** Image nette pour les clips fixes, sauf si elle est trop lourde pour une carte. */
function posterUrl(post: SakugabooruPost): string {
    const light = !VIDEO_EXTS.has(post.file_ext) && post.file_ext !== 'gif' && post.file_size <= MAX_POSTER_BYTES;
    return imageUrl((light ? post.file_url : undefined) ?? post.preview_url);
}

export { prettyTag };

export const PAGE_SIZE = 18;
/** Clips tout public, sans les documents de production. */
export const SAFE_TAGS = 'rating:s -production_materials';

type TagTypes = Record<string, TagType>;

async function api<T>(path: string, params: Record<string, string | number>, revalidate: number): Promise<T> {
    const query = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
    const res = await cachedFetch(`${API}/${path}?${query}`, revalidate, { headers: HEADERS });
    if (!res.ok) throw new Error(`Sakugabooru ${path}: HTTP ${res.status}`);
    return res.json() as Promise<T>;
}

async function getPosts(tags: string, limit: number, page: number, revalidate: number) {
    const data = await api<{ posts?: SakugabooruPost[]; tags?: TagTypes }>(
        'post.json',
        // include_tags renvoie le type de chaque tag : c'est ce qui permet de
        // distinguer l'animateur de la série, et de la personne qui a uploadé.
        { limit, page, tags, api_version: 2, include_tags: 1 },
        revalidate
    );
    return { posts: (data.posts ?? []).filter(p => p.file_url), types: data.tags ?? {} };
}

function describe(post: SakugabooruPost, types: TagTypes) {
    const tags = post.tags.split(' ').filter(Boolean);
    const animators = tags.filter(t => types[t] === 'artist' && t !== 'artist_unknown');
    const series = tags.filter(t => types[t] === 'copyright');
    // « kekkai_sensen » est plus précis que « kekkai_sensen_series »
    const seriesTag = series.find(t => !t.endsWith('_series')) ?? series[0];
    const mainSeries = seriesTag?.replace(/_series$/, '');
    const animatorNames = animators.map(prettyTag).join(', ');
    const title = mainSeries
        ? prettyTag(mainSeries)
        : animatorNames || tags.filter(t => t !== 'animated' && t !== 'artist_unknown').slice(0, 3).map(prettyTag).join(', ') || 'Animation clip';
    return { tags, title, animators: animatorNames, seriesTag };
}

function toCard(post: SakugabooruPost, types: TagTypes): ClipCardData {
    const { title, animators } = describe(post, types);
    const isVideo = VIDEO_EXTS.has(post.file_ext);
    return {
        id: post.id,
        title,
        animators,
        score: post.score,
        isVideo,
        videoSrc: isVideo ? videoUrl(post.file_url) : '',
        frame: isVideo ? frameUrl(post.file_url) : '',
        poster: posterUrl(post),
        explicit: post.rating === 'e',
    };
}

export async function getClips(tags = '', page = 1, limit = PAGE_SIZE, revalidate = 300) {
    const { posts, types } = await getPosts(tags, limit, page, revalidate);
    return posts.map(p => toCard(p, types));
}

export interface TrendingSeries {
    tag: string;
    name: string;
    clip: ClipCardData;
}

/** Animes les mieux notés parmi les clips récents : la liste suit donc les sorties. */
export async function getTrendingSeries(tags: string, limit: number): Promise<TrendingSeries[]> {
    const { posts, types } = await getPosts(`order:score ${tags}`, 100, 1, 21_600);
    const bySeries = new Map<string, TrendingSeries & { score: number }>();
    for (const post of posts) {
        const { seriesTag, title } = describe(post, types);
        if (!seriesTag || !VIDEO_EXTS.has(post.file_ext)) continue;
        const entry = bySeries.get(seriesTag);
        // Les clips arrivent triés par note : le premier est le meilleur de la série.
        if (entry) entry.score += post.score;
        else bySeries.set(seriesTag, { tag: seriesTag, name: title, clip: toCard(post, types), score: post.score });
    }
    return [...bySeries.values()].sort((a, b) => b.score - a.score).slice(0, limit)
        .map(({ tag, name, clip }) => ({ tag, name, clip }));
}

/**
 * Toutes les versions d'un même plan, clip demandé compris. Sakugabooru les relie par
 * « parent » et « enfants », mais le parent est tantôt l'animation terminée, tantôt les
 * dessins : on classe donc d'après les tags, jamais d'après ce lien.
 */
async function getVersions(post: SakugabooruPost): Promise<ClipVersion[]> {
    const roots = [post.parent_id, post.has_children && post.id].filter((id): id is number => Boolean(id));
    if (!roots.length) return [];
    const families = await Promise.all(roots.map(id => getPosts(`parent:${id}`, 40, 1, 3600).catch(() => null)));
    const versions = new Map<number, ClipVersion>();
    for (const family of families) {
        for (const member of family?.posts ?? []) {
            versions.set(member.id, {
                ...toCard(member, family!.types),
                stage: drawingStage(member.tags.split(' ')),
                imageSrc: imageUrl(member.sample_url ?? member.file_url),
            });
        }
    }
    return versions.size > 1 ? [...versions.values()].sort((a, b) => b.score - a.score) : [];
}

export const getClip = cache(async (id: string): Promise<ClipDetail | null> => {
    if (!/^\d{1,9}$/.test(id)) return null;
    const { posts, types } = await getPosts(`id:${id}`, 1, 1, 3600);
    const post = posts[0];
    if (!post) return null;
    const { tags } = describe(post, types);
    const versions = await getVersions(post);
    return {
        ...toCard(post, types),
        tags: tags.map(name => ({ name, type: types[name] ?? 'general' })),
        presumed: tags.includes('presumed'),
        uploader: post.author,
        source: post.source ?? '',
        createdAt: post.created_at,
        width: post.width,
        height: post.height,
        ext: post.file_ext,
        fileSize: post.file_size,
        fileUrl: post.file_url ?? '',
        imageSrc: imageUrl(post.sample_url ?? post.file_url),
        rating: post.rating,
        versions,
    };
});

export async function getTopArtists(page = 1, limit = 60): Promise<ArtistTag[]> {
    const tags = await api<ArtistTag[]>('tag.json', { type: 1, order: 'count', limit, page }, 86400);
    return tags.filter(t => t.name !== 'artist_unknown' && t.count > 0).map(({ name, count }) => ({ name, count }));
}

/** Nombre réel de clips d'un animateur, ou null si l'API ne répond pas. */
export const getTagCount = cache(async (tag: string): Promise<number | null> => {
    try {
        const tags = await api<ArtistTag[]>('tag.json', { name: tag, limit: 50 }, 86400);
        return tags.find(t => t.name === tag)?.count ?? null;
    } catch {
        return null;
    }
});

const KINDS = { artist: [1, 'artist'], anime: [3, 'copyright'] } as const;

/**
 * Résout un slug d'URL (/artists/[id], /anime/[id]) vers un vrai tag Sakugabooru du bon type.
 * Bloque les opérateurs de recherche (ex. `rating:e`, `-animated`) et gère les tags
 * nativement à tirets comme `ryo-timo` en plus des slugs `yutaka-nakamura`.
 */
async function resolveTag(rawSlug: string, kind: keyof typeof KINDS): Promise<{ tag: string; count: number } | null> {
    let decoded: string;
    try {
        decoded = decodeURIComponent(rawSlug).trim();
    } catch {
        return null;
    }
    // Deux-points et barres obliques sont permis (« re:_zero… », « fate/grand_order ») : seul un tag existant, au nom exact et du bon type, est accepté.
    if (!decoded || decoded.length > 100 || /[\s~*]/.test(decoded) || decoded.startsWith('-')) {
        return null;
    }

    const normalized = decoded.toLowerCase();
    const underscoreCandidate = normalized.replace(/-/g, '_');
    const candidates = underscoreCandidate !== normalized ? [underscoreCandidate, normalized] : [normalized];

    for (const candidate of candidates) {
        const tags = await api<ArtistTag[]>('tag.json', { name: candidate, limit: 50 }, 86400);
        const match = tags.find(
            t => t.name === candidate && (KINDS[kind] as readonly (number | string | undefined)[]).includes(t.type) && t.name !== 'artist_unknown' && t.count > 0
        );
        if (match) return { tag: match.name, count: match.count };
    }
    return null;
}

export const resolveArtist = cache((rawSlug: string) => resolveTag(rawSlug, 'artist'));
export const resolveAnime = cache((rawSlug: string) => resolveTag(rawSlug, 'anime'));

/** Anime dont Sakugabooru cache tous les clips : l'étiquette compte des clips, mais aucun n'est visible. */
const HIDDEN_SERIES = new Set(['mob_psycho_100_series', 'mob_psycho_100_ii', 'mob_psycho_100', 'mob_psycho_100_iii']);

/** Les anime qui ont le plus de clips sur Sakugabooru. */
export async function getTopSeries(limit: number): Promise<ArtistTag[]> {
    const tags = await api<ArtistTag[]>('tag.json', { type: 3, order: 'count', limit }, 86400);
    return tags.filter(t => t.count > 0 && !HIDDEN_SERIES.has(t.name)).map(({ name, count }) => ({ name, count }));
}

/** Meilleurs clips d'un anime, et les animateurs qui reviennent le plus parmi ses 100 meilleurs. */
export async function getAnime(tag: string, maxAnimators = 12) {
    const { posts, types } = await getPosts(`${tag} order:score`, 100, 1, 3600);
    const seen = new Map<string, number>();
    for (const post of posts) {
        for (const name of describe(post, types).tags) {
            if (types[name] === 'artist' && name !== 'artist_unknown') seen.set(name, (seen.get(name) ?? 0) + 1);
        }
    }
    const animators = [...seen.entries()].sort((a, b) => b[1] - a[1]).slice(0, maxAnimators).map(([name]) => name);
    return { clips: posts.slice(0, PAGE_SIZE).map(p => toCard(p, types)), animators };
}

export function daysAgo(days: number): string {
    return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}
