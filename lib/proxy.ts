const SAKUGABOORU_DATA = /^https?:\/\/(?:www\.)?sakugabooru\.com\/data\/(.+)$/;

/**
 * Images (miniatures) : servies par notre proxy, qui les garde 30 jours en cache.
 * https://www.sakugabooru.com/data/preview/xxx.jpg → /api/proxy/preview/xxx.jpg
 */
export function imageUrl(url: string | undefined | null): string {
    if (!url) return '';
    const match = url.match(SAKUGABOORU_DATA);
    return match ? `/api/proxy/${match[1]}` : url.replace(/^http:/, 'https:');
}

/**
 * Vidéos : toujours servies par le CDN de Sakugabooru, jamais par notre proxy.
 *
 * Le lecteur vidéo demande le fichier par petits morceaux (en-tête HTTP Range).
 * Derrière Cloudflare Pages, notre proxy perdait cet en-tête et renvoyait le
 * fichier entier (30 Mo en moyenne) à chaque demande. Le CDN source, lui,
 * répond correctement en 206 Partial Content.
 */
export function videoUrl(url: string | undefined | null): string {
    if (!url) return '';
    return url.replace(/^http:/, 'https:');
}

/** Première image nette d'une vidéo, ou '' si le format n'est pas pris en charge. */
export function frameUrl(url: string | undefined | null): string {
    const file = url?.match(SAKUGABOORU_DATA)?.[1];
    return file && /^[a-f0-9]{32}\.mp4$/i.test(file) ? `/api/frame/${file}` : '';
}
