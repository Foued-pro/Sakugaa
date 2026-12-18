/**
 * Accès à l'API Sakugabooru, côté serveur uniquement.
 * Les pages appellent ces fonctions pendant le rendu : le navigateur reçoit
 * directement le HTML rempli, sans aller-retour supplémentaire.
 */
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { cache } from 'react';
import hiddenAnime from '@/data/hidden-anime.json';
import { cachedFetch } from '@/lib/edge-cache';
import { keepIncomplete } from '@/lib/incomplete';
import { prettyTag } from '@/lib/pretty-tag';
import { frameUrl, imageUrl, videoUrl } from '@/lib/proxy';
import { isFirstSeason, isSeasonTag, seasonOf } from '@/lib/season';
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

/** Pages de 100 clips lues, au plus, pour trouver la première saison. */
const FIRST_SEASON_PAGES = 12;

/** Sakugabooru n'a pas répondu : la page en cours ne sera pas gardée longtemps. */
function markIncomplete() {
    try {
        keepIncomplete(getCloudflareContext().ctx);
    } catch {
        // Hors de Cloudflare : aucune page n'est gardée.
    }
}

async function api<T>(path: string, params: Record<string, string | number>, revalidate: number): Promise<T> {
    const query = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
    const res = await cachedFetch(`${API}/${path}?${query}`, revalidate, { headers: HEADERS }).catch((error: unknown) => { markIncomplete(); throw error; });
    if (!res.ok) {
        markIncomplete();
        throw new Error(`Sakugabooru ${path}: HTTP ${res.status}`);
    }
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
        comparable: Boolean(post.parent_id || post.has_children),
    };
}

/** « my_hero_academia season:2 » → les clips dont la source dit « (S2 ». Sakugabooru n'accepte qu'un seul filtre de source. */
function splitSeason(tags: string): { season: number | null; others: string } {
    const list = tags.split(' ').filter(Boolean);
    const season = list.find(isSeasonTag);
    return { season: season ? seasonOf(season) : null, others: list.filter(tag => !isSeasonTag(tag.replace(/^-/, ''))).join(' ') };
}

const withSource = (others: string, season: number) => `${others} source:*(S${season}*`;

const withoutOrder = (tags: string) => tags.split(' ').filter(tag => !tag.startsWith('order:')).join(' ');

/** Première saison, les mieux notés d'abord : rien ne la marque, on garde donc les épisodes où aucune autre saison n'est écrite. Null si l'anime n'en marque aucune : il n'a alors qu'une saison. */
const getFirstSeason = cache(async (others: string) => {
    const marked = await getClipCount(withSource(others, 2));
    if (!marked) return null;
    const total = await getClipCount(`${others} source:#*`) ?? 0;
    const pages = Math.min(FIRST_SEASON_PAGES, Math.ceil(total / 100));
    const results = await Promise.all(Array.from({ length: pages }, (_, i) => getPosts(`${others} source:#* order:score`, 100, i + 1, 21_600)));
    return {
        posts: results.flatMap(result => result.posts).filter(post => isFirstSeason(post.source ?? '')),
        types: Object.assign({}, ...results.map(result => result.types)) as TagTypes,
    };
});

export async function getClips(tags = '', page = 1, limit = PAGE_SIZE, revalidate = 300): Promise<ClipCardData[]> {
    const { season, others } = splitSeason(tags);
    if (season === 1) {
        // Le même appel que pour compter les clips : les pages de Sakugabooru ne sont lues qu'une fois.
        const first = await getFirstSeason(withoutOrder(others));
        const posts = others.includes('order:score') ? first?.posts : first?.posts.toSorted((a, b) => b.id - a.id);
        if (first && posts) return posts.slice((page - 1) * limit, page * limit).map(p => toCard(p, first.types));
        return getClips(others, page, limit, revalidate);
    }
    if (season) return getClips(withSource(others, season), page, limit, revalidate);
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

export const PERIODS = { week: 7, month: 30 } as const;
export type Period = keyof typeof PERIODS;

export interface Popular {
    tag: string;
    /** Somme des notes de ses clips sur la période. */
    score: number;
    clips: number;
    clip: ClipCardData;
}

const POPULAR_PAGES = { week: 3, month: 6 } as const;

function rank(map: Map<string, Popular>): Popular[] {
    return [...map.values()].sort((a, b) => b.score - a.score);
}

/**
 * Anime et animateurs les plus populaires de la semaine ou du mois : la somme des notes de leurs
 * clips publiés sur la période. Sakugabooru ne compte pas les vues, la note est ce qui s'en approche.
 */
export const getPopular = cache(async (period: Period): Promise<{ series: Popular[]; artists: Popular[] }> => {
    const tags = `order:score date:>=${daysAgo(PERIODS[period])} ${SAFE_TAGS}`;
    const pages = await Promise.all(Array.from({ length: POPULAR_PAGES[period] }, (_, i) => getPosts(tags, 100, i + 1, 21_600).catch(() => null)));
    const series = new Map<string, Popular>();
    const artists = new Map<string, Popular>();
    const add = (map: Map<string, Popular>, tag: string, post: SakugabooruPost, types: TagTypes) => {
        const entry = map.get(tag);
        // Les clips arrivent triés par note : le premier en vidéo sert de vignette.
        if (!entry) map.set(tag, { tag, score: post.score, clips: 1, clip: toCard(post, types) });
        else {
            entry.score += post.score;
            entry.clips += 1;
            if (!entry.clip.isVideo && VIDEO_EXTS.has(post.file_ext)) entry.clip = toCard(post, types);
        }
    };
    for (const page of pages) {
        for (const post of page?.posts ?? []) {
            const { seriesTag, tags: postTags } = describe(post, page!.types);
            if (seriesTag) add(series, seriesTag, post, page!.types);
            for (const name of postTags) {
                if (page!.types[name] === 'artist' && name !== 'artist_unknown') add(artists, name, post, page!.types);
            }
        }
    }
    return { series: rank(series), artists: rank(artists) };
});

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
            const card = toCard(member, family!.types);
            versions.set(member.id, {
                ...card,
                stage: drawingStage(member.tags.split(' ')),
                imageSrc: imageUrl(member.sample_url ?? member.file_url),
                movingSrc: card.videoSrc || (member.file_ext === 'gif' ? videoUrl(member.file_url) : ''),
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
export const HIDDEN_SERIES = new Set<string>(hiddenAnime);

/** Les anime qui ont le plus de clips sur Sakugabooru. */
export async function getTopSeries(limit: number): Promise<ArtistTag[]> {
    const tags = await api<ArtistTag[]>('tag.json', { type: 3, order: 'count', limit }, 86400);
    return tags.filter(t => t.count > 0 && !HIDDEN_SERIES.has(t.name)).map(({ name, count }) => ({ name, count }));
}

/** Nombre exact de clips d'une recherche (l'API JSON ne le donne pas, la version XML oui). */
export async function getClipCount(tags: string): Promise<number | null> {
    const { season, others } = splitSeason(tags);
    if (season && season > 1) return getClipCount(withSource(others, season));
    if (season) return (await getFirstSeason(withoutOrder(others)).catch(() => null))?.posts.length ?? getClipCount(others);
    try {
        const query = new URLSearchParams({ tags, limit: '1' });
        const res = await cachedFetch(`${API}/post.xml?${query}`, 3600, { headers: HEADERS });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const match = /<posts count="(\d+)"/.exec(await res.text());
        return match ? Number(match[1]) : null;
    } catch {
        markIncomplete();
        return null;
    }
}

export function daysAgo(days: number): string {
    return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}
