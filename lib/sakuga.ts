/**
 * Accès à l'API Sakugabooru, côté serveur uniquement.
 * Les pages appellent ces fonctions pendant le rendu : le navigateur reçoit
 * directement le HTML rempli, sans aller-retour supplémentaire.
 */
import { cache } from 'react';
import { cachedFetch } from '@/lib/edge-cache';
import { imageUrl, videoUrl } from '@/lib/proxy';
import type { ArtistTag, ClipCardData, ClipDetail, SakugabooruPost, TagType } from '@/app/type/sakugabooru';

const API = 'https://www.sakugabooru.com';
const HEADERS = { 'User-Agent': 'Sakugaa/1.0 (https://sakugaa.com)' };
const VIDEO_EXTS = new Set(['mp4', 'webm', 'mov']);

export const PAGE_SIZE = 18;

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

export function prettyTag(tag: string): string {
    return tag.replace(/_/g, ' ').replace(/(^|[\s(\-])(\p{L})/gu, (_, sep: string, c: string) => sep + c.toUpperCase());
}

function describe(post: SakugabooruPost, types: TagTypes) {
    const tags = post.tags.split(' ').filter(Boolean);
    const animators = tags.filter(t => types[t] === 'artist' && t !== 'artist_unknown');
    const series = tags.filter(t => types[t] === 'copyright');
    // « kekkai_sensen » est plus précis que « kekkai_sensen_series »
    const mainSeries = series.find(t => !t.endsWith('_series')) ?? series[0]?.replace(/_series$/, '');
    const animatorNames = animators.map(prettyTag).join(', ');
    const title = mainSeries
        ? prettyTag(mainSeries)
        : animatorNames || tags.filter(t => t !== 'animated' && t !== 'artist_unknown').slice(0, 3).map(prettyTag).join(', ') || 'Animation clip';
    return { tags, title, animators: animatorNames };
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
        poster: imageUrl(post.preview_url ?? post.sample_url),
    };
}

export async function getClips(tags = '', page = 1, limit = PAGE_SIZE, revalidate = 300) {
    const { posts, types } = await getPosts(tags, limit, page, revalidate);
    return posts.map(p => toCard(p, types));
}

export const getClip = cache(async (id: string): Promise<ClipDetail | null> => {
    if (!/^\d{1,9}$/.test(id)) return null;
    const { posts, types } = await getPosts(`id:${id}`, 1, 1, 3600);
    const post = posts[0];
    if (!post) return null;
    const { tags } = describe(post, types);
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
    };
});

export async function getTopArtists(page = 1, limit = 60): Promise<ArtistTag[]> {
    const tags = await api<ArtistTag[]>('tag.json', { type: 1, order: 'count', limit, page }, 86400);
    return tags.filter(t => t.name !== 'artist_unknown' && t.count > 0).map(({ name, count }) => ({ name, count }));
}

/** Nombre réel de clips d'un animateur, ou null si l'API ne répond pas. */
export async function getTagCount(tag: string): Promise<number | null> {
    try {
        const tags = await api<ArtistTag[]>('tag.json', { name: tag, limit: 50 }, 86400);
        return tags.find(t => t.name === tag)?.count ?? null;
    } catch {
        return null;
    }
}

export function daysAgo(days: number): string {
    return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}
